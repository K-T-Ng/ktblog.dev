package dev.ktblog.api.service

import dev.ktblog.api.exception.PostNotFoundException
import dev.ktblog.api.repository.PostRepository

/** The content item of a published post; a hidden post does not exist for readers. */
internal fun PostRepository.visibleItemId(slug: String): Long =
    findBySlugAndVisibleTrue(slug)?.itemId ?: throw PostNotFoundException(slug)
