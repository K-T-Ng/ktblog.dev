package dev.ktblog.api.service

import dev.ktblog.api.domain.ContentKind
import dev.ktblog.api.dto.FieldError
import dev.ktblog.api.entity.AboutDraft
import dev.ktblog.api.entity.AboutPage
import dev.ktblog.api.exception.ActionNotAllowedException
import dev.ktblog.api.repository.AboutDraftRepository
import dev.ktblog.api.repository.AboutPageRepository
import org.springframework.stereotype.Component
import java.time.Instant

@Component
class AboutKindHandler(
    private val aboutDraftRepository: AboutDraftRepository,
    private val aboutPageRepository: AboutPageRepository,
) : ContentKindHandler {
    override val kind = ContentKind.ABOUT

    // Also what keeps it from being deleted.
    override fun isPublic(itemId: Long): Boolean = true

    override fun validateForPublish(itemId: Long): List<FieldError> {
        val draft = draft(itemId)
        val introduction = FieldError("introduction", BLANK).takeIf { draft.body.isBlank() }
        val groups =
            draft.stack.withIndex().flatMap { (index, group) ->
                val field = "stack[$index]"
                listOfNotNull(
                    FieldError("$field.name", BLANK).takeIf { group.name.isBlank() },
                    FieldError("$field.items", "Must not be empty").takeIf { group.items.isEmpty() },
                ) +
                    group.items.withIndex().filter { it.value.isBlank() }.map {
                        FieldError("$field.items[${it.index}]", BLANK)
                    }
            }
        return listOfNotNull(introduction) + groups
    }

    override fun copyToPublished(
        itemId: Long,
        time: Instant,
    ): PublicationDates {
        val draft = draft(itemId)
        page(itemId).publish(draft.body, draft.stack)
        return NO_DATES
    }

    override fun copyToWorking(itemId: Long) {
        val page = page(itemId)
        draft(itemId).write(page.body, page.stack)
    }

    override fun hide(itemId: Long): PublicationDates =
        throw ActionNotAllowedException("The About page is always public")

    private fun draft(itemId: Long): AboutDraft = aboutDraftRepository.getReferenceById(itemId)

    private fun page(itemId: Long): AboutPage = aboutPageRepository.getReferenceById(itemId)

    private companion object {
        const val BLANK = "Must not be blank"
        val NO_DATES = PublicationDates(publishedAt = null, updatedAt = null)
    }
}
