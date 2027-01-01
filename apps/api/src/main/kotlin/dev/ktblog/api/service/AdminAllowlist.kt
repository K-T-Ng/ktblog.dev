package dev.ktblog.api.service

import dev.ktblog.api.domain.Provider
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Service

/** Which provider identities are the admin. */
@Service
class AdminAllowlist(
    @Value("\${ktblog.auth.admin-github-user-ids}") private val adminGithubUserIds: Set<String>,
) {
    fun isAdmin(
        provider: Provider,
        providerUserId: String,
    ): Boolean = provider == Provider.GITHUB && providerUserId in adminGithubUserIds
}
