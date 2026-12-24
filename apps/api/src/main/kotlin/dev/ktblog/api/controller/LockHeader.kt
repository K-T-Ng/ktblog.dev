package dev.ktblog.api.controller

/** Carries the edit lock token. A header keeps the token out of URLs, and so out of traces. */
internal const val LOCK_HEADER = "X-Edit-Lock"
