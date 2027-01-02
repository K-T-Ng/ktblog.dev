package dev.ktblog.api.repository

import dev.ktblog.api.domain.Provider
import java.time.Instant

/** A ban as the admin's list shows it. */
interface BanState {
    val id: Long
    val createdAt: Instant
    val provider: Provider

    /** Null once the user is deleted. */
    val displayName: String?
}
