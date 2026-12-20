package dev.ktblog.api.service

/** A same-site path a reader is sent back to after signing in. Always safe to redirect to. */
@JvmInline
value class ReturnPath private constructor(
    val value: String,
) {
    companion object {
        private const val ROOT = "/"
        private const val MAX_LENGTH = 2048

        /** Returns [raw] if it is a safe same-site path, otherwise `/`. */
        fun of(raw: String?): ReturnPath = ReturnPath(if (raw != null && isSafe(raw)) raw else ROOT)

        private fun isSafe(raw: String): Boolean =
            raw.length in 1..MAX_LENGTH &&
                raw.startsWith('/') &&
                raw.getOrNull(1) !in listOf('/', '\\') &&
                raw.none { it.isISOControl() } &&
                !raw.startsWith("/api/") &&
                raw != "/api" &&
                !isLoginPage(raw)

        private fun isLoginPage(raw: String): Boolean =
            raw.startsWith("/login") && raw.getOrNull("/login".length) in listOf(null, '?', '#', '/')
    }
}
