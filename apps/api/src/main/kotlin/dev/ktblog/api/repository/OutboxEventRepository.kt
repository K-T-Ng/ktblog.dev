package dev.ktblog.api.repository

import dev.ktblog.api.entity.OutboxEvent
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Modifying
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param

interface OutboxEventRepository : JpaRepository<OutboxEvent, Long> {
    /**
     * Takes up to 10 due events, longest due first, and makes them due again in one minute, which is when another
     * attempt follows if this one never reports back. Events another consumer is claiming are passed over.
     * The ids are collected into an array first: a subquery after `IN` can be run once per row, past its limit.
     */
    @Query(
        """
        UPDATE outbox_events SET next_attempt_at = now() + INTERVAL '1 minute'
        WHERE id = ANY(ARRAY(
            SELECT id FROM outbox_events
            WHERE failed_at IS NULL AND next_attempt_at <= now()
            ORDER BY next_attempt_at, id LIMIT 10
            FOR UPDATE SKIP LOCKED
        ))
        RETURNING *
        """,
        nativeQuery = true,
    )
    fun claimDue(): List<OutboxEvent>

    /** Marks event [id] as given up if it is 24 hours old; it then stays and is never due again. */
    @Modifying
    @Query(
        """
        UPDATE outbox_events SET attempts = attempts + 1, failed_at = now()
        WHERE id = :id AND created_at <= now() - INTERVAL '24 hours'
        """,
        nativeQuery = true,
    )
    fun giveUpIfExpired(
        @Param("id") id: Long,
    ): Int

    /**
     * Makes event [id] due again after 1, 2, 4 … at most 60 minutes, but no later than 24 hours after its creation,
     * and never sooner than [waitSeconds] from now.
     */
    @Modifying
    @Query(
        """
        UPDATE outbox_events SET attempts = attempts + 1, next_attempt_at = greatest(
            least(
                now() + least(power(2, least(attempts, 6)), 60) * INTERVAL '1 minute',
                created_at + INTERVAL '24 hours'
            ),
            now() + :waitSeconds * INTERVAL '1 second'
        )
        WHERE id = :id
        """,
        nativeQuery = true,
    )
    fun postpone(
        @Param("id") id: Long,
        @Param("waitSeconds") waitSeconds: Long,
    )
}
