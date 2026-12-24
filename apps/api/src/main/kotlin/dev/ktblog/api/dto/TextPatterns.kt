package dev.ktblog.api.dto

/** PostgreSQL cannot store the NUL character in text. */
internal const val WITHOUT_NUL = "[^\\x00]*"
