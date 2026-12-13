package dev.ktblog.api.controller

import io.swagger.v3.oas.annotations.media.Schema
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min

private const val MAX_PAGE_SIZE = 50L
private const val MAX_PAGE_NUMBER = 100_000L

/** Validated `page`/`size` query parameters; every list endpoint takes it as `@Valid @ParameterObject`. */
data class PageQuery(
    @field:Schema(defaultValue = "0") @field:Min(0) @field:Max(MAX_PAGE_NUMBER) val page: Int = 0,
    @field:Schema(defaultValue = "10") @field:Min(1) @field:Max(MAX_PAGE_SIZE) val size: Int = 10,
)
