package dev.ktblog.api.domain

/** One group of the Stack on the About page. */
data class StackGroup(
    val name: String,
    val items: List<String>,
)
