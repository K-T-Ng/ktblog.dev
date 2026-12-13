package dev.ktblog.api.dto

data class ProjectPage(
    val items: List<ProjectResponse>,
    val page: Int,
    val size: Int,
    val totalItems: Long,
    val totalPages: Int,
)
