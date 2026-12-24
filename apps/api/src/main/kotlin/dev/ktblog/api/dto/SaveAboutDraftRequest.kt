package dev.ktblog.api.dto

import jakarta.validation.Valid
import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size

private const val MAX_INTRODUCTION = 200_000
private const val MAX_GROUPS = 10

/** All fields of the About page's working copy. They may be blank until it is published. */
data class SaveAboutDraftRequest(
    /** The revision that these fields are a change of. */
    val revision: Long,
    @field:Size(max = MAX_INTRODUCTION) @field:Pattern(regexp = WITHOUT_NUL) val introduction: String,
    @field:Size(max = MAX_GROUPS)
    val stack: List<
        @NotNull
        @Valid
        AboutStackGroup,
    >,
)
