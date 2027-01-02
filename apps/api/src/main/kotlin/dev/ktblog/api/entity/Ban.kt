package dev.ktblog.api.entity

import dev.ktblog.api.domain.Provider
import jakarta.persistence.Column
import jakarta.persistence.Convert
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.Instant

/** A provider identity that may not like, comment or edit, whether or not it has a user. */
@Entity
@Table(name = "bans")
class Ban(
    @Convert(converter = ProviderConverter::class)
    @Column(nullable = false)
    val provider: Provider,
    @Column(name = "provider_user_id", nullable = false)
    val providerUserId: String,
) {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null

    /** The database sets it on insert. */
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    val createdAt: Instant? = null
}
