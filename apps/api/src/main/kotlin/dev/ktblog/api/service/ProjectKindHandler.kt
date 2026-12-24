package dev.ktblog.api.service

import dev.ktblog.api.domain.ContentKind
import dev.ktblog.api.dto.FieldError
import dev.ktblog.api.entity.Project
import dev.ktblog.api.entity.ProjectDraft
import dev.ktblog.api.exception.ContentItemNotFoundException
import dev.ktblog.api.repository.ProjectDraftRepository
import dev.ktblog.api.repository.ProjectRepository
import org.springframework.data.repository.findByIdOrNull
import org.springframework.stereotype.Component
import java.net.URI
import java.net.URISyntaxException
import java.time.Instant

private val WEB_SCHEMES = setOf("http", "https")

@Component
class ProjectKindHandler(
    private val projectRepository: ProjectRepository,
    private val projectDraftRepository: ProjectDraftRepository,
) : ContentKindHandler {
    override val kind = ContentKind.PROJECT

    override fun isPublic(itemId: Long): Boolean = projectRepository.findByItemId(itemId)?.visible == true

    override fun validateForPublish(itemId: Long): List<FieldError> {
        val draft = draft(itemId)
        val blank =
            listOf("name" to draft.name, "summary" to draft.summary, "description" to draft.description)
                .filter { (_, value) -> value.isBlank() }
                .map { (field, _) -> FieldError(field, "Must not be blank") }
        val badLinks =
            draft.links.withIndex().filterNot { isWebUrl(it.value) }.map {
                FieldError("links[${it.index}]", "Must be an absolute http or https URL")
            }
        return blank + badLinks
    }

    override fun copyToPublished(
        itemId: Long,
        time: Instant,
    ): PublicationDates {
        val draft = draft(itemId)
        with(draft) {
            val project = projectRepository.findByItemId(itemId)
            if (project == null) {
                projectRepository.save(
                    Project(itemId, name, summary, description, techTags, links, visible = true),
                )
            } else {
                project.publish(name, summary, description, techTags, links)
            }
        }
        return NO_DATES
    }

    override fun copyToWorking(itemId: Long) {
        val project = published(itemId)
        with(project) { draft(itemId).write(name, summary, description, techTags, links) }
    }

    override fun hide(itemId: Long): PublicationDates {
        published(itemId).hide()
        return NO_DATES
    }

    // The raw authority, because `URI.host` is null for host names beyond ASCII.
    private fun isWebUrl(link: String): Boolean =
        try {
            val uri = URI(link)
            val authority = uri.rawAuthority.orEmpty()
            uri.scheme?.lowercase() in WEB_SCHEMES && authority.isNotEmpty() && !authority.startsWith(":")
        } catch (_: URISyntaxException) {
            false
        }

    private fun draft(itemId: Long): ProjectDraft =
        projectDraftRepository.findByIdOrNull(itemId) ?: throw ContentItemNotFoundException(itemId)

    private fun published(itemId: Long): Project = checkNotNull(projectRepository.findByItemId(itemId))

    private companion object {
        val NO_DATES = PublicationDates(publishedAt = null, updatedAt = null)
    }
}
