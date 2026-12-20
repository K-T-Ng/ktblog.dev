package dev.ktblog.api.security

import com.jayway.jsonpath.JsonPath
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.HttpHeaders
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.test.web.servlet.assertj.MockMvcTester

/**
 * Walks the real browser flow (no `csrf()` post-processor): fetch a token from `GET /api/auth/csrf`, send it back
 * as a header. Kept in its own class so the shared test context is not touched by `csrf()`, which replaces the
 * token repository.
 */
@SpringBootTest
@AutoConfigureMockMvc
class CsrfLogoutFlowTest(
    @Autowired private val mvc: MockMvcTester,
) {
    private fun csrfCookie(response: MockHttpServletResponse): Cookie {
        val header = response.getHeaders(HttpHeaders.SET_COOKIE).single { it.startsWith("XSRF-TOKEN=") }
        return Cookie("XSRF-TOKEN", header.substringAfter("=").substringBefore(";"))
    }

    private fun tokenOf(response: MockHttpServletResponse): String = JsonPath.read(response.contentAsString, "$.token")

    @Test
    fun `GET csrf returns the raw token that equals the XSRF-TOKEN cookie`() {
        val response =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .exchange()
                .response

        assertThat(tokenOf(response)).isEqualTo(csrfCookie(response).value)
    }

    @Test
    fun `POST logout accepts the token returned by GET csrf`() {
        val csrf =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .exchange()
                .response

        val response =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(csrfCookie(csrf))
                .header("X-XSRF-TOKEN", tokenOf(csrf))
                .exchange()

        assertThat(response).hasStatus(204)
    }

    @Test
    fun `GET csrf with an existing XSRF-TOKEN cookie returns that cookie value`() {
        val existing =
            csrfCookie(
                mvc
                    .get()
                    .uri("/api/auth/csrf")
                    .exchange()
                    .response,
            )

        val response =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .cookie(existing)
                .exchange()
                .response

        assertThat(tokenOf(response)).isEqualTo(existing.value)
    }

    @Test
    fun `POST logout without the CSRF header is 403 Problem Details`() {
        val csrf =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .exchange()
                .response

        val response =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(csrfCookie(csrf))
                .exchange()

        assertThat(response).hasStatus(403)
        assertThat(response).bodyJson().extractingPath("$.detail").isEqualTo("Invalid CSRF token")
    }

    @Test
    fun `POST logout with a wrong CSRF header is 403 Problem Details`() {
        val csrf =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .exchange()
                .response

        val response =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(csrfCookie(csrf))
                .header("X-XSRF-TOKEN", "wrong")
                .exchange()

        assertThat(response).hasStatus(403)
        assertThat(response).bodyJson().extractingPath("$.detail").isEqualTo("Invalid CSRF token")
    }
}
