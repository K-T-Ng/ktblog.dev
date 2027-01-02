package dev.ktblog.api.domain

import com.fasterxml.jackson.annotation.JsonValue

/** What the caller may do about comments, so that clients repeat no rule; [value] is its published name. */
enum class Commenting(
    @get:JsonValue val value: String,
) {
    ALLOWED("allowed"),
    SIGN_IN_REQUIRED("sign_in_required"),
    PAUSED("paused"),
    BANNED("banned"),
}
