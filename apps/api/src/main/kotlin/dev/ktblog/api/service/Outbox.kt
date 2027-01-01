package dev.ktblog.api.service

import dev.ktblog.api.entity.OutboxEvent
import dev.ktblog.api.repository.OutboxEventRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionSynchronizationManager
import tools.jackson.databind.json.JsonMapper

/** Records events to be delivered later (ADR 0012). */
@Service
class Outbox(
    private val outboxEventRepository: OutboxEventRepository,
    private val jsonMapper: JsonMapper,
) {
    /** Must run inside the transaction of the change it describes, so that both commit or neither does. */
    fun append(
        type: String,
        payload: Any,
    ) {
        check(TransactionSynchronizationManager.isActualTransactionActive()) {
            "Without a transaction, the event would commit apart from its change"
        }
        outboxEventRepository.save(OutboxEvent(type, jsonMapper.writeValueAsString(payload)))
    }
}
