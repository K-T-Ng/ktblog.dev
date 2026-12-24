package dev.ktblog.api.dto

data class PublishContentRequest(
    /** The revision of the working copy to publish. */
    val revision: Long,
)
