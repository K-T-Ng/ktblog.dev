package dev.ktblog.api.controller

import dev.ktblog.api.service.PostService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.mockito.Mockito.doThrow
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.assertj.MockMvcTester

@SpringBootTest
@AutoConfigureMockMvc
class ProblemDetailsAdviceTest(
    @Autowired private val mvc: MockMvcTester,
) {
    @MockitoBean
    private lateinit var postService: PostService

    @Test
    fun `an unexpected exception returns 500 problem details without leaking its message`() {
        doThrow(IllegalStateException("secret internal detail")).`when`(postService).getPublishedBySlug("boom")

        val response = mvc.get().uri("/api/posts/boom")

        assertThat(response).hasStatus(500).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.detail").isEqualTo("An unexpected error occurred")
    }
}
