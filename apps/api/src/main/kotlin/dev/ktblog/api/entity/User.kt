package dev.ktblog.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table

@Entity
@Table(name = "users")
class User(
    @Column(nullable = false)
    val provider: String,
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
