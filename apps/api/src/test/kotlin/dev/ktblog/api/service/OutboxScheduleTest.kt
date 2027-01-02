package dev.ktblog.api.service

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.test.annotation.DirtiesContext
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.databind.JsonNode
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

private const val TYPE = "test.scheduled"

// Closed afterwards: a context left running would take the events of other tests.
@SpringBootTest(properties = ["ktblog.outbox.delivery-cron=* * * * * *"])
@Import(OutboxScheduleTest.Fixtures::class)
@DirtiesContext
class OutboxScheduleTest(
    @Autowired private val outbox: Outbox,
    @Autowired private val handler: LatchHandler,
    @Autowired private val transactions: TransactionTemplate,
) {
    @TestConfiguration(proxyBeanMethods = false)
    class Fixtures {
        @Bean
        fun latchHandler() = LatchHandler()
    }

    class LatchHandler : OutboxHandler {
        override val types = setOf(TYPE)
        val delivered = CountDownLatch(1)

        override fun deliver(
            type: String,
            payload: JsonNode,
        ): Delivery {
            delivered.countDown()
            return Delivery.Delivered
        }
    }

    @Test
    fun `due events are delivered on the schedule`() {
        transactions.executeWithoutResult { outbox.append(TYPE, mapOf("commentId" to 41)) }

        assertThat(handler.delivered.await(10, TimeUnit.SECONDS)).isTrue()
    }
}
