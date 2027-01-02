package dev.ktblog.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.Table

/** The one row of comment settings, which the changelog creates. */
@Entity
@Table(name = "comment_settings")
class CommentSettings(
    @Id
    val id: Boolean,
    @Column(nullable = false)
    val paused: Boolean,
)
