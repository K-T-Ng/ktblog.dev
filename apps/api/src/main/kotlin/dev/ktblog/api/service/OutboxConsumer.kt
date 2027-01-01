package dev.ktblog.api.service

import dev.ktblog.api.entity.OutboxEvent
import dev.ktblog.api.repository.OutboxEventRepository
import io.micrometer.observation.ObservationRegistry
import org.slf4j.LoggerFactory
import org.slf4j.event.Level
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.databind.json.JsonMapper

/** Hands the events of the outbox to their handlers. */
@Service
class OutboxConsumer(
    private val outboxEventRepository: OutboxEventRepository,
    private val transactions: TransactionTemplate,
    private val jsonMapper: JsonMapper,
    private val observationRegistry: ObservationRegistry,
    handlers: List<OutboxHandler>,
) {
    private val log = LoggerFactory.getLogger(OutboxConsumer::class.java)
    private val handlers = handlers.flatMap { handler -> handler.types.map { it to handler } }.toMap()

    /** Delivers what is due now. The claim is committed before the first handler is called. */
    @Scheduled(cron = "\${ktblog.outbox.delivery-cron}")
    fun deliverDue() {
        val events = checkNotNull(transactions.execute { outboxEventRepository.claimDue() })
        // The database returns the claimed rows in no particular order.
        events.sortedBy { it.id }.forEach(::deliver)
    }

    private fun deliver(event: OutboxEvent) {
        observationRegistry.observeOperation("outbox.deliver") { observation ->
            observation.lowCardinalityKeyValue("type", event.type)
            val outcome = record(event, attempt(event))
            observation.lowCardinalityKeyValue("outcome", outcome)
        }
    }

    private fun attempt(event: OutboxEvent): Delivery {
        val handler = handlers[event.type] ?: return Delivery.Failed("no handler")
        return runCatching { handler.deliver(event.type, jsonMapper.readTree(event.payload)) }
            .getOrElse {
                // An Error is no answer of the receiver: leave the claim to run out.
                if (it !is Exception) throw it
                // Only the class: the message may hold a URL that is a credential.
                Delivery.Failed(it.javaClass.name)
            }
    }

    /** Stores what became of [event] and returns the outcome to report. */
    private fun record(
        event: OutboxEvent,
        delivery: Delivery,
    ): String {
        val id = checkNotNull(event.id)
        return when (delivery) {
            Delivery.Delivered -> {
                outboxEventRepository.deleteById(id)
                "delivered"
            }

            Delivery.Skipped -> {
                outboxEventRepository.deleteById(id)
                "skipped"
            }

            is Delivery.Failed -> {
                recordFailure(event, delivery)
            }
        }
    }

    private fun recordFailure(
        event: OutboxEvent,
        failure: Delivery.Failed,
    ): String {
        val id = checkNotNull(event.id)
        val givenUp =
            checkNotNull(
                transactions.execute {
                    val expired = outboxEventRepository.giveUpIfExpired(id) > 0
                    if (!expired) outboxEventRepository.postpone(id, failure.retryAfter?.toSeconds() ?: 0)
                    expired
                },
            )
        val outcome = if (givenUp) "failed" else "retried"
        log
            .atLevel(if (givenUp) Level.ERROR else Level.WARN)
            .addKeyValue("outbox.event_id", id)
            .addKeyValue("type", event.type)
            .addKeyValue("reason", failure.reason)
            .log("outbox.deliver $outcome")
        return outcome
    }
}
