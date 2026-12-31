package dev.ktblog.api.testsupport

import org.springframework.jdbc.core.simple.JdbcClient
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit

/** Polls until [blockedSessions] reports at least [count] sessions waiting for a lock. */
fun awaitBlocked(
    count: Int,
    blockedSessions: () -> Int,
) {
    val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
    while (blockedSessions() < count) {
        check(System.nanoTime() < deadline) { "Never saw $count sessions waiting for a lock" }
        Thread.sleep(10)
    }
}

/** Runs a count outside the caller's transaction, which holds the lock, on a connection of its own. */
fun JdbcClient.countOnNewConnection(query: String): Int =
    CompletableFuture.supplyAsync { sql(query).query(Int::class.java).single() }.join()
