package dev.ktblog.api.security

import com.jayway.jsonpath.JsonPath
import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignedInUser
import io.micrometer.observation.tck.TestObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistryAssert.assertThat
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.context.annotation.Primary
import org.springframework.http.HttpHeaders
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication
import org.springframework.session.Session
import org.springframework.session.SessionRepository
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.util.Base64

@SpringBootTest
@AutoConfigureMockMvc
@Import(AuthControllerTest.TestObservations::class)
class AuthControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val observations: TestObservationRegistry,
    @Autowired sessionRepository: SessionRepository<*>,
) {
    @Suppress("UNCHECKED_CAST")
    private val sessions = sessionRepository as SessionRepository<Session>

    @TestConfiguration(proxyBeanMethods = false)
    class TestObservations {
        @Bean
        @Primary
        fun testObservationRegistry(): TestObservationRegistry = TestObservationRegistry.create()
    }

    /** The real browser flow: token from `GET /api/auth/csrf`, sent back as cookie and `X-XSRF-TOKEN` header. */
    private fun csrfCookieAndToken(): Pair<Cookie, String> {
        val response =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .exchange()
                .response
        val cookieHeader = response.getHeaders(HttpHeaders.SET_COOKIE).single { it.startsWith("XSRF-TOKEN=") }
        val cookie = Cookie("XSRF-TOKEN", cookieHeader.substringAfter("=").substringBefore(";"))
        return cookie to JsonPath.read<String>(response.contentAsString, "$.token")
    }

    @BeforeEach
    fun resetObservations() = observations.clear()

    @Test
    fun `GET me without a session is 401 Problem Details`() {
        val response = mvc.get().uri("/api/auth/me").exchange()

        assertThat(response).hasStatus(401)
        assertThat(response).bodyJson().extractingPath("$.status").isEqualTo(401)
    }

    @Test
    fun `GET me for a user that no longer exists is 401 with a code and is observed as failed`() {
        val principal = SignedInUser(userId = -1, provider = Provider.GITHUB, admin = false)

        val response =
            mvc
                .get()
                .uri("/api/auth/me")
                .with(authentication(UsernamePasswordAuthenticationToken(principal, null, emptyList())))
                .exchange()

        assertThat(response).hasStatus(401)
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("user_not_found")
        assertThat(observations)
            .hasObservationWithNameEqualTo("auth.user.get")
            .that()
            .hasError()
    }

    @Test
    fun `GET csrf returns the header name and token and sets the XSRF-TOKEN cookie`() {
        val response = mvc.get().uri("/api/auth/csrf").exchange()

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.headerName").isEqualTo("X-XSRF-TOKEN")
        assertThat(response)
            .bodyJson()
            .extractingPath("$.token")
            .asString()
            .isNotBlank()
        assertThat(response).cookies().containsCookie("XSRF-TOKEN")
        assertThat(response.response.getCookie("XSRF-TOKEN")?.isHttpOnly).isFalse()
    }

    @Test
    fun `POST logout without a session is 204 and records outcome no_session`() {
        val (csrfCookie, token) = csrfCookieAndToken()

        val response =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(csrfCookie)
                .header("X-XSRF-TOKEN", token)
                .exchange()

        assertThat(response).hasStatus(204)
        assertThat(observations)
            .hasObservationWithNameEqualTo("auth.logout")
            .that()
            .hasLowCardinalityKeyValue("outcome", "no_session")
    }

    @Test
    fun `POST logout with a session ends it, expires the SESSION cookie and records success`() {
        val stored = sessions.createSession().also { sessions.save(it) }
        val cookie = Cookie("SESSION", Base64.getEncoder().encodeToString(stored.id.toByteArray()))
        val (csrfCookie, token) = csrfCookieAndToken()

        val response =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(cookie, csrfCookie)
                .header("X-XSRF-TOKEN", token)
                .exchange()

        assertThat(response).hasStatus(204)
        assertThat(sessions.findById(stored.id)).isNull()
        assertThat(response.response.getHeaders(HttpHeaders.SET_COOKIE).joinToString())
            .contains("SESSION=")
            .contains("Max-Age=0")
        assertThat(observations)
            .hasObservationWithNameEqualTo("auth.logout")
            .that()
            .hasLowCardinalityKeyValue("outcome", "success")
    }
}
