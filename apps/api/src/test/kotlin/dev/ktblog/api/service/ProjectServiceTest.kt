package dev.ktblog.api.service

import dev.ktblog.api.entity.Project
import dev.ktblog.api.repository.ProjectRepository
import io.micrometer.observation.tck.TestObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistryAssert.assertThat
import org.junit.jupiter.api.Test
import org.mockito.ArgumentMatchers.any
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.data.domain.PageImpl
import org.springframework.data.domain.Pageable
import kotlin.test.assertEquals

class ProjectServiceTest {
    private val projectRepository = mock(ProjectRepository::class.java)
    private val observationRegistry = TestObservationRegistry.create()
    private val projectService = observingReads(ProjectService(projectRepository), observationRegistry)

    // Mockito matchers return null, which Kotlin rejects for non-null parameters.
    private fun anyPageable(): Pageable {
        any(Pageable::class.java)
        return Pageable.unpaged()
    }

    @Test
    fun `list maps entities to a page of projects inside a projects list observation`() {
        val project =
            Project(1, "Name", "Summary", "Description", listOf("Kotlin"), listOf("https://repo"), visible = true)
        `when`(projectRepository.findVisible(anyPageable()))
            .thenAnswer { PageImpl(listOf(project), it.getArgument<Pageable>(0), 1) }

        val page = projectService.list(0, 10)

        assertEquals(listOf("Name"), page.items.map { it.name })
        assertEquals(listOf("Kotlin"), page.items.single().techTags)
        assertEquals(1, page.totalItems)
        assertThat(observationRegistry).hasSingleObservationThat().hasNameEqualTo("projects.list").hasBeenStopped()
    }
}
