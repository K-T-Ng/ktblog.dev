package dev.ktblog.api.domain

import com.fasterxml.jackson.annotation.JsonValue

/** The `code` of a domain error's Problem Details, which clients decide by; [value] is its published name. */
enum class ProblemCode(
    @get:JsonValue val value: String,
) {
    ACTION_NOT_ALLOWED("action_not_allowed"),
    ADMIN_PROTECTED("admin_protected"),
    BAN_NOT_FOUND("ban_not_found"),
    BAN_TARGET_NOT_FOUND("ban_target_not_found"),
    COMMENT_NOT_FOUND("comment_not_found"),
    COMMENTS_PAUSED("comments_paused"),
    EDIT_LOCK_HELD("edit_lock_held"),
    EDIT_LOCK_LOST("edit_lock_lost"),
    ITEM_NOT_FOUND("item_not_found"),
    NOT_COMMENTER("not_commenter"),
    POST_NOT_FOUND("post_not_found"),
    PROVIDER_NOT_FOUND("provider_not_found"),
    PUBLISH_INVALID("publish_invalid"),
    RATE_LIMITED("rate_limited"),
    REVISION_CONFLICT("revision_conflict"),
    SLUG_TAKEN("slug_taken"),
    USER_BANNED("user_banned"),
    USER_NOT_FOUND("user_not_found"),
}
