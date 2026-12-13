package dev.ktblog.api.dto

data class ProjectResponse(
    val name: String,
    val summary: String,
    val description: String,
    val techTags: List<String>,
    val links: List<String>,
)
