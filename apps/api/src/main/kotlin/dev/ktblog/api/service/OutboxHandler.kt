package dev.ktblog.api.service

import tools.jackson.databind.JsonNode
import java.time.Duration

/** Delivers the events of its [types]. Delivery is at least once, so a handler must tolerate a repeat (ADR 0012). */
interface OutboxHandler {
    val types: Set<String>

    /** Called outside any transaction. */
    fun deliver(
        type: String,
        payload: JsonNode,
    ): Delivery
}

/** What became of one attempt to deliver an event. */
sealed interface Delivery {
    data object Delivered : Delivery

    /** There is nothing to send any more; the event is done. */
    data object Skipped : Delivery

    /**
     * To be tried again, no sooner than [retryAfter] if the receiver named one. [reason] is logged, so it holds a
     * status or an exception class and never a URL or a message.
     */
    data class Failed(
        val reason: String,
        val retryAfter: Duration? = null,
    ) : Delivery
}
