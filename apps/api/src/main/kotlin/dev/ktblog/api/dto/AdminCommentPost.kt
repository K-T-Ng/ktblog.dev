package dev.ktblog.api.dto

data class AdminCommentPost(
    val slug: String,
    val title: String,
    /** False while the post is unpublished, which hides the comment from readers. */
    val visible: Boolean,
)
