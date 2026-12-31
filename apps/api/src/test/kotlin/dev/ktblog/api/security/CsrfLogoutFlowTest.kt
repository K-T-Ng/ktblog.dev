package dev.ktblog.api.security

import dev.ktblog.api.testsupport.csrfCookie
import dev.ktblog.api.testsupport.csrfToken
import dev.ktblog.api.testsupport.fetchCsrf
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester

/**
 * Walks the real browser flow: fetch a token from `GET /api/auth/csrf`, send it back
 * as a header.
 */
@SpringBootTest
@AutoConfigureMockMvc
class CsrfLogoutFlowTest(
    @Autowired private val mvc: MockMvcTester,
) {
    @Test
    fun `GET csrf returns the raw token that equals the XSRF-TOKEN cookie`() {
        val response = mvc.fetchCsrf()

        assertThat(response.csrfToken()).isEqualTo(response.csrfCookie().value)
    }

    @Test
    fun `POST logout accepts the token returned by GET csrf`() {
        val csrf = mvc.fetchCsrf()

        val response =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(csrf.csrfCookie())
                .header("X-XSRF-TOKEN", csrf.csrfToken())
                .exchange()

        assertThat(response).hasStatus(204)
    }

    @Test
    fun `GET csrf with an existing XSRF-TOKEN cookie returns that cookie value`() {
        val existing = mvc.fetchCsrf().csrfCookie()

        val response = mvc.fetchCsrf(existing)

        assertThat(response.csrfToken()).isEqualTo(existing.value)
    }

    @Test
    fun `POST logout without the CSRF header is 403 Problem Details`() {
        val csrf = mvc.fetchCsrf()

        val response =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(csrf.csrfCookie())
                .exchange()

        assertThat(response).hasStatus(403)
        assertThat(response).bodyJson().extractingPath("$.detail").isEqualTo("Invalid CSRF token")
    }

    @Test
    fun `POST logout with a wrong CSRF header is 403 Problem Details`() {
        val csrf = mvc.fetchCsrf()

        val response =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(csrf.csrfCookie())
                .header("X-XSRF-TOKEN", "wrong")
                .exchange()

        assertThat(response).hasStatus(403)
        assertThat(response).bodyJson().extractingPath("$.detail").isEqualTo("Invalid CSRF token")
    }
}
