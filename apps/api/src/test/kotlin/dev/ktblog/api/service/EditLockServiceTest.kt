package dev.ktblog.api.service

import dev.ktblog.api.exception.EditLockHeldException
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.transaction.support.TransactionTemplate
import java.util.UUID
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Real transactions on real connections: what two tabs do at the same moment. */
@SpringBootTest
class EditLockServiceTest(
    @Autowired private val locks: EditLockService,
    @Autowired private val jdbc: JdbcClient,
    @Autowired private val transactions: TransactionTemplate,
) {
    private var itemId = 0L

    @BeforeEach
    fun createItem() {
        jdbc.sql("DELETE FROM content_items").update()
        itemId =
            jdbc
                .sql("INSERT INTO content_items (kind) VALUES ('post') RETURNING id")
                .query(Long::class.java)
                .single()
    }

    @Test
    fun `of two concurrent acquires exactly one wins`() {
        val results = whileTheItemRowIsLocked(acquirers = 2)

        assertThat(results.filter { it.isSuccess }).hasSize(1)
        assertThat(results.mapNotNull { it.exceptionOrNull() })
            .singleElement()
            .isInstanceOf(EditLockHeldException::class.java)
    }

    @Test
    fun `expiry is judged when the row lock is granted, not when the transaction began`() {
        locks.acquire(itemId, takeOver = false, userId = 1)

        val results =
            whileTheItemRowIsLocked(acquirers = 1) {
                // Expires after the waiting transaction has started.
                jdbc.sql("UPDATE content_items SET lock_expires_at = clock_timestamp()").update()
            }

        assertThat(results.single().isSuccess).isTrue()
    }

    @Test
    fun `requireHeld refuses to run outside a transaction, where its row lock would not last`() {
        val token = locks.acquire(itemId, takeOver = false, userId = 1).token

        assertThatThrownBy { locks.requireHeld(itemId, token) }.isInstanceOf(IllegalStateException::class.java)
        assertThat(transactions.execute { locks.requireHeld(itemId, token).id }).isEqualTo(itemId)
    }

    /**
     * Holds the item row, starts the acquires, and lets go only once all of them wait for it, so that they really
     * run at the same time.
     */
    private fun whileTheItemRowIsLocked(
        acquirers: Int,
        beforeRelease: () -> Unit = {},
    ): List<Result<UUID>> {
        val executor = Executors.newFixedThreadPool(acquirers)
        try {
            val running =
                transactions.execute {
                    jdbc
                        .sql("SELECT id FROM content_items WHERE id = ? FOR UPDATE")
                        .param(itemId)
                        .query(Long::class.java)
                        .single()
                    val started =
                        List(acquirers) {
                            CompletableFuture.supplyAsync(
                                { runCatching { locks.acquire(itemId, takeOver = false, userId = 1).token } },
                                executor,
                            )
                        }
                    awaitBlocked(acquirers)
                    beforeRelease()
                    started
                }
            return running.map { it.get(TIMEOUT_SECONDS, TimeUnit.SECONDS) }
        } finally {
            executor.shutdownNow()
        }
    }

    private fun awaitBlocked(sessions: Int) {
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(TIMEOUT_SECONDS)
        while (blockedSessions() < sessions) {
            check(System.nanoTime() < deadline) { "The acquires never waited for the row lock" }
            Thread.sleep(10)
        }
    }

    // A function of the current statement: pg_stat_activity would keep its first snapshot within this transaction.
    private fun blockedSessions() =
        jdbc
            .sql(
                "SELECT count(*) FROM pg_locks l WHERE NOT l.granted " +
                    "AND l.pid IN (SELECT pid FROM pg_locks WHERE relation = 'content_items'::regclass)",
            ).query(Int::class.java)
            .single()

    private companion object {
        const val TIMEOUT_SECONDS = 10L
    }
}
