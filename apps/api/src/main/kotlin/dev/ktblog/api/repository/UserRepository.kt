package dev.ktblog.api.repository

import dev.ktblog.api.domain.Provider
import dev.ktblog.api.entity.User
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param

interface UserRepository : JpaRepository<User, Long> {
    /** Inserts the user or refreshes name, avatar and last sign-in time; returns the internal id. */
    @Query(
        value = """
            INSERT INTO users (provider, provider_user_id, display_name, avatar_url)
            VALUES (:provider, :providerUserId, :displayName, :avatarUrl)
            ON CONFLICT (provider, provider_user_id) DO UPDATE
            SET display_name = EXCLUDED.display_name,
                avatar_url = EXCLUDED.avatar_url,
                last_login_at = now()
            RETURNING id
        """,
        nativeQuery = true,
    )
    fun upsertByRegistrationId(
        @Param("provider") provider: String,
        @Param("providerUserId") providerUserId: String,
        @Param("displayName") displayName: String,
        @Param("avatarUrl") avatarUrl: String?,
    ): Long

    /** Same as [upsertByRegistrationId], taking the typed [provider]. */
    fun upsert(
        provider: Provider,
        providerUserId: String,
        displayName: String,
        avatarUrl: String?,
    ): Long = upsertByRegistrationId(provider.registrationId, providerUserId, displayName, avatarUrl)
}
