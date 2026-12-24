package dev.ktblog.api.dto

/** The About page as readers see it. */
data class AboutResponse(
    /** Markdown. */
    val introduction: String,
    val stack: List<AboutStackGroup>,
)
