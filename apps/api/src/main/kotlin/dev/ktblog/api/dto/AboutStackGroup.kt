package dev.ktblog.api.dto

import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size

private const val MAX_NAME = 50
private const val MAX_ITEMS = 20

/** One group of the Stack, such as "backend" and what it is built with. */
data class AboutStackGroup(
    @field:Size(max = MAX_NAME) @field:Pattern(regexp = WITHOUT_NUL) val name: String,
    @field:Size(max = MAX_ITEMS)
    val items: List<
        @NotNull
        @Size(max = MAX_NAME)
        @Pattern(regexp = WITHOUT_NUL)
        String,
    >,
)
