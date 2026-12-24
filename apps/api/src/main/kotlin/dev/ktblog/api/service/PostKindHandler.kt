package dev.ktblog.api.service

import dev.ktblog.api.domain.ContentKind
import dev.ktblog.api.dto.FieldError
import dev.ktblog.api.entity.Post
import dev.ktblog.api.entity.PostDraft
import dev.ktblog.api.exception.ContentItemNotFoundException
import dev.ktblog.api.exception.SlugTakenException
import dev.ktblog.api.repository.PostDraftRepository
import dev.ktblog.api.repository.PostRepository
import org.hibernate.exception.ConstraintViolationException
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Component
import java.time.Instant

private val SLUG = Regex("^[a-z0-9]+(-[a-z0-9]+)*$")
private const val SLUG_CONSTRAINT = "posts_slug_key"

@Component
class PostKindHandler(
    private val postRepository: PostRepository,
    private val postDraftRepository: PostDraftRepository,
) : ContentKindHandler {
    override val kind = ContentKind.POST

    override fun isPublic(itemId: Long): Boolean = postRepository.findByItemId(itemId)?.visible == true

    override fun validateForPublish(itemId: Long): List<FieldError> {
        val draft = draft(itemId)
        val blank =
            listOf("title" to draft.title, "slug" to draft.slug, "summary" to draft.summary, "body" to draft.body)
                .filter { (_, value) -> value.isBlank() }
                .map { (field, _) -> FieldError(field, "Must not be blank") }
        val malformed =
            FieldError("slug", "Use lowercase letters and digits, separated by single hyphens")
                .takeIf { draft.slug.isNotBlank() && !SLUG.matches(draft.slug) }
        return blank + listOfNotNull(malformed)
    }

    override fun copyToPublished(
        itemId: Long,
        time: Instant,
    ): PublicationDates {
        val draft = draft(itemId)
        val post = postRepository.findByItemId(itemId)
        if (post == null) return insert(draft, time).dates()
        post.publish(draft.title, draft.summary, draft.body, time)
        return post.dates()
    }

    override fun copyToWorking(itemId: Long) {
        val post = published(itemId)
        draft(itemId).write(post.title, post.slug, post.summary, post.body)
    }

    override fun hide(itemId: Long): PublicationDates = published(itemId).also { it.hide() }.dates()

    /** The unique constraint decides who gets a slug, also between two publishes at once. */
    private fun insert(
        draft: PostDraft,
        time: Instant,
    ): Post =
        try {
            postRepository.saveAndFlush(
                with(draft) { Post(itemId, title, slug, summary, body, time, visible = true, updatedAt = null) },
            )
        } catch (e: DataIntegrityViolationException) {
            if ((e.cause as? ConstraintViolationException)?.constraintName == SLUG_CONSTRAINT) {
                throw SlugTakenException()
            }
            throw e
        }

    private fun draft(itemId: Long): PostDraft =
        postDraftRepository.findByIdOrNull(itemId) ?: throw ContentItemNotFoundException(itemId)

    private fun published(itemId: Long): Post = checkNotNull(postRepository.findByItemId(itemId))

    private fun Post.dates() = PublicationDates(publishedAt, updatedAt)
}
