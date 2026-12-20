package dev.ktblog.api.service

/** Why a sign-in did not complete; [outcome] is the `auth.login` tag and the `/login?error=` value. */
enum class SignInFailure(
    val outcome: String,
) {
    CANCELLED("cancelled"),
    FAILED("failed"),
}
