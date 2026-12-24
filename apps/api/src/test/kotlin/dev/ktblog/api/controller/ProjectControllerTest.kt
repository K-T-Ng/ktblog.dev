package dev.ktblog.api.controller

import dev.ktblog.api.entity.Project
import dev.ktblog.api.repository.ProjectRepository
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.assertj.MockMvcTester

@SpringBootTest
@AutoConfigureMockMvc
class ProjectControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val projectRepository: ProjectRepository,
    @Autowired private val jdbc: JdbcClient,
) {
    @BeforeEach
    fun seed() {
        jdbc.sql("DELETE FROM content_items").update()
        project("third", position = 3, visible = false)
        project("second", position = 2)
        project("first", position = 1)
    }

    @Test
    fun `GET api projects lists projects in sort order with their fields`() {
        val response = mvc.get().uri("/api/projects")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.items[*].name").isEqualTo(listOf("first", "second"))
        assertThat(response).bodyJson().extractingPath("$.items[0].techTags").isEqualTo(listOf("Kotlin", "Spring"))
        assertThat(
            response,
        ).bodyJson().extractingPath("$.items[0].links").isEqualTo(listOf("https://example.com/first"))
        assertThat(response).bodyJson().extractingPath("$.totalItems").isEqualTo(2)
    }

    @Test
    fun `GET api projects paginates`() {
        val response = mvc.get().uri("/api/projects?page=1&size=1")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.items[*].name").isEqualTo(listOf("second"))
        assertThat(response).bodyJson().extractingPath("$.totalPages").isEqualTo(2)
    }

    @Test
    fun `GET api projects returns an empty page past the last page`() {
        val response = mvc.get().uri("/api/projects?page=100000")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.items").isEqualTo(emptyList<Any>())
        assertThat(response).bodyJson().extractingPath("$.page").isEqualTo(100000)
    }

    @Test
    fun `GET api projects treats blank page and size as missing`() {
        val response = mvc.get().uri("/api/projects?page=&size=")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.page").isEqualTo(0)
        assertThat(response).bodyJson().extractingPath("$.size").isEqualTo(10)
    }

    @Test
    fun `GET api projects rejects a negative, too large or overflowing int as problem details`() {
        listOf("-1", "100001", "3000000000").forEach { page ->
            val response = mvc.get().uri("/api/projects?page=$page")

            assertThat(response).hasStatus(400).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        }
    }

    @Test
    fun `GET api projects rejects an invalid page size as problem details`() {
        listOf("0", "51").forEach { size ->
            val response = mvc.get().uri("/api/projects?size=$size")

            assertThat(response).hasStatus(400).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        }
    }

    private fun project(
        name: String,
        position: Int,
        visible: Boolean = true,
    ) {
        val itemId =
            jdbc
                .sql("INSERT INTO content_items (kind, position) VALUES ('project', ?) RETURNING id")
                .param(position)
                .query(Long::class.java)
                .single()
        projectRepository.save(
            Project(
                itemId,
                name,
                "Summary of $name",
                "Description of $name",
                listOf("Kotlin", "Spring"),
                listOf("https://example.com/$name"),
                visible,
            ),
        )
    }
}
