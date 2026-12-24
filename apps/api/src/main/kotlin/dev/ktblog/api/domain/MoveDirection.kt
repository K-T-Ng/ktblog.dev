package dev.ktblog.api.domain

import com.fasterxml.jackson.annotation.JsonProperty

/** Which way a project moves in the order readers see. */
enum class MoveDirection {
    @JsonProperty("up")
    UP,

    @JsonProperty("down")
    DOWN,
}
