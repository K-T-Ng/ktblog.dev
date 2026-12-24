package dev.ktblog.api.service

import dev.ktblog.api.domain.StackGroup
import dev.ktblog.api.dto.AboutStackGroup

internal fun List<StackGroup>.toDtos() = map { AboutStackGroup(it.name, it.items) }

internal fun List<AboutStackGroup>.toStack() = map { StackGroup(it.name, it.items) }
