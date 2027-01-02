package dev.ktblog.api.repository

import dev.ktblog.api.domain.Provider
import java.time.Instant

/** A comment that is not deleted, as the admin's list shows it. */
interface AdminCommentState {
    val id: Long
    val body: String
    val createdAt: Instant
    val editedAt: Instant?
    val postSlug: String
    val postTitle: String
    val postVisible: Boolean
    val userId: Long
    val displayName: String
    val avatarUrl: String?
    val provider: Provider
    val providerUserId: String
    val banned: Boolean
}
