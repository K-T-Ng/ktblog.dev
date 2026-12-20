package dev.ktblog.api.entity

import dev.ktblog.api.domain.Provider
import jakarta.persistence.Column
import jakarta.persistence.Convert
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table

@Entity
@Table(name = "users")
class User(
    @Convert(converter = ProviderConverter::class)
    @Column(nullable = false)
    val provider: Provider,
    @Column(name = "provider_user_id", nullable = false)
    val providerUserId: String,
    @Column(name = "display_name", nullable = false)
    val displayName: String,
    @Column(name = "avatar_url")
    val avatarUrl: String?,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null
}
