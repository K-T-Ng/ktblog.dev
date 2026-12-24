package dev.ktblog.api.domain

import com.fasterxml.jackson.annotation.JsonProperty

/** Whether readers see an item, and whether they see its working copy. */
enum class ContentStatus {
    @JsonProperty("draft")
    DRAFT,

    @JsonProperty("published")
    PUBLISHED,

    @JsonProperty("published_with_changes")
    PUBLISHED_WITH_CHANGES,
}
