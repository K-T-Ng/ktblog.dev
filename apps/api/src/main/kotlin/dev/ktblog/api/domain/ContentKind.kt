package dev.ktblog.api.domain

/** What a content item is. */
enum class ContentKind(
    val value: String,
) {
    POST("post"),
    PROJECT("project"),
    ABOUT("about"),
}
