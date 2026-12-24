package dev.ktblog.api.dto

import dev.ktblog.api.domain.MoveDirection

data class UpdateProjectPositionRequest(
    val direction: MoveDirection,
)
