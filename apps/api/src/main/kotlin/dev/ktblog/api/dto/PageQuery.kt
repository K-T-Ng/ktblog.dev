package dev.ktblog.api.dto

import io.swagger.v3.oas.annotations.media.Schema
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min

private const val DEFAULT_PAGE = 0
private const val DEFAULT_SIZE = 10
private const val MAX_PAGE_SIZE = 50L
private const val MAX_PAGE_NUMBER = 100_000L

/**
 * Validated `page`/`size` query parameters; every list endpoint takes it as `@Valid @ParameterObject`, except
 * `listPostComments`, which has a `through` window instead (Reader interaction spec §4.2).
 * A missing or blank value is null here and resolves to its default in [pageNumber] / [pageSize].
 * The `@Schema` defaults only document the contract and must match the constants above.
 */
data class PageQuery(
    @field:Schema(defaultValue = "0") @field:Min(0) @field:Max(MAX_PAGE_NUMBER) val page: Int? = null,
    @field:Schema(defaultValue = "10") @field:Min(1) @field:Max(MAX_PAGE_SIZE) val size: Int? = null,
) {
    fun pageNumber(): Int = page ?: DEFAULT_PAGE

    fun pageSize(): Int = size ?: DEFAULT_SIZE
}
