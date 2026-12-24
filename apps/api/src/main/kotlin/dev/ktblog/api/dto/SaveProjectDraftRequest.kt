package dev.ktblog.api.dto

import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size

private const val MAX_NAME = 200
private const val MAX_SUMMARY = 500
private const val MAX_DESCRIPTION = 2_000
private const val MAX_TAGS = 20
private const val MAX_TAG = 50
private const val MAX_LINKS = 10
private const val MAX_LINK = 2_048

/** All fields of a project's working copy. They may be blank until the project is published. */
data class SaveProjectDraftRequest(
    /** The revision that these fields are a change of. */
    val revision: Long,
    @field:Size(max = MAX_NAME) @field:Pattern(regexp = WITHOUT_NUL) val name: String,
    @field:Size(max = MAX_SUMMARY) @field:Pattern(regexp = WITHOUT_NUL) val summary: String,
    @field:Size(max = MAX_DESCRIPTION) @field:Pattern(regexp = WITHOUT_NUL) val description: String,
    @field:Size(max = MAX_TAGS)
    val techTags: List<
        @NotNull
        @Size(max = MAX_TAG)
        @Pattern(regexp = WITHOUT_NUL)
        String,
    >,
    @field:Size(max = MAX_LINKS)
    val links: List<
        @NotNull
        @Size(max = MAX_LINK)
        @Pattern(regexp = WITHOUT_NUL)
        String,
    >,
)
