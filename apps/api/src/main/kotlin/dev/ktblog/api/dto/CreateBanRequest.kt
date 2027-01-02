package dev.ktblog.api.dto

class CreateBanRequest(
    val userId: Long,
    /** Also removes all comments and likes of the user; lifting the ban does not bring them back. */
    val deleteContent: Boolean = false,
)
