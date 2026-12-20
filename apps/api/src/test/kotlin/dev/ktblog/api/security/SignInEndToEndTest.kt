package dev.ktblog.api.security

import com.jayway.jsonpath.JsonPath
import com.sun.net.httpserver.HttpServer
import dev.ktblog.api.repository.UserRepository
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.web.util.UriComponentsBuilder
import java.net.InetSocketAddress

@SpringBootTest
@AutoConfigureMockMvc
class SignInEndToEndTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val users: UserRepository,
) {
    companion object {
        private val provider: HttpServer =
            HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0).apply {
                createContext("/token") {
                    val body = """{"access_token":"stub-token","token_type":"bearer","scope":"read:user"}"""
                    it.responseHeaders.add("Content-Type", "application/json")
                    it.sendResponseHeaders(200, body.length.toLong())
                    it.responseBody.use { out -> out.write(body.toByteArray()) }
                }
                createContext("/user") {
                    val body =
                        """{"id":1001,"login":"octocat","name":"The Octocat","avatar_url":"https://a.example/1001"}"""
                    it.responseHeaders.add("Content-Type", "application/json")
                    it.sendResponseHeaders(200, body.length.toLong())
                    it.responseBody.use { out -> out.write(body.toByteArray()) }
                }
                start()
            }

        @JvmStatic
        @DynamicPropertySource
        fun stubProvider(registry: DynamicPropertyRegistry) {
            val base = "http://127.0.0.1:${provider.address.port}"
            registry.add("spring.security.oauth2.client.provider.github.token-uri") { "$base/token" }
            registry.add("spring.security.oauth2.client.provider.github.user-info-uri") { "$base/user" }
        }

        @JvmStatic
        @AfterAll
        fun stopProvider() = provider.stop(0)
    }

    private fun startSignIn(next: String): Pair<Cookie, String> {
        val response = mvc.get().uri("/api/auth/login/github?next=$next").exchange()
        assertThat(response).hasStatus(302)
        val location = response.response.getHeader("Location").orEmpty()
        val query = UriComponentsBuilder.fromUriString(location).build().queryParams
        assertThat(location).startsWith("https://github.com/login/oauth/authorize")
        assertThat(query["code_challenge_method"]).containsExactly("S256")
        assertThat(query["scope"]).containsExactly("read:user")
        return requireNotNull(response.response.getCookie("SESSION")) to
            java.net.URLDecoder.decode(query.getFirst("state").orEmpty(), Charsets.UTF_8)
    }

    @Test
    fun `callback writes the user, starts a rotated session and redirects to the return path`() {
        val (session, state) = startSignIn("/posts?page=2")
        val originalId = session.value

        val callback =
            mvc
                .get()
                .uri("/api/auth/callback/github?code=abc&state=$state")
                .cookie(session)
                .exchange()

        assertThat(callback).hasStatus(302)
        assertThat(callback.response.getHeader("Location")).isEqualTo("/posts?page=2")
        val signedIn = requireNotNull(callback.response.getCookie("SESSION"))
        assertThat(signedIn.value).isNotEqualTo(originalId)
        assertThat(users.findAll().map { it.displayName }).contains("The Octocat")

        val me =
            mvc
                .get()
                .uri("/api/auth/me")
                .cookie(signedIn)
                .exchange()
        assertThat(me).hasStatusOk()
        assertThat(me).bodyJson().extractingPath("$.displayName").isEqualTo("The Octocat")
        assertThat(me).bodyJson().extractingPath("$.provider").isEqualTo("github")
        assertThat(me).bodyJson().extractingPath("$.admin").isEqualTo(true)
        assertThat(me).bodyJson().doesNotHavePath("$.providerUserId")
    }

    @Test
    fun `a signed-in user can sign out with the token from GET csrf`() {
        val (session, state) = startSignIn("/")
        val callback =
            mvc
                .get()
                .uri("/api/auth/callback/github?code=abc&state=$state")
                .cookie(session)
                .exchange()
        val signedIn = requireNotNull(callback.response.getCookie("SESSION"))
        assertThat(
            mvc
                .get()
                .uri("/api/auth/me")
                .cookie(signedIn)
                .exchange(),
        ).hasStatusOk()

        val csrf =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .cookie(signedIn)
                .exchange()
                .response
        val token = JsonPath.read<String>(csrf.contentAsString, "$.token")
        val csrfCookie = requireNotNull(csrf.getCookie("XSRF-TOKEN"))
        val logout =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(signedIn, csrfCookie)
                .header("X-XSRF-TOKEN", token)
                .exchange()

        assertThat(logout).hasStatus(204)
        assertThat(
            mvc
                .get()
                .uri("/api/auth/me")
                .cookie(signedIn)
                .exchange(),
        ).hasStatus(401)
    }

    @Test
    fun `an unsafe next is replaced by the root`() {
        val (session, state) = startSignIn("//evil.example")

        val callback =
            mvc
                .get()
                .uri("/api/auth/callback/github?code=abc&state=$state")
                .cookie(session)
                .exchange()

        assertThat(callback.response.getHeader("Location")).isEqualTo("/")
    }

    @Test
    fun `cancelling on the provider redirects to the login page with error cancelled`() {
        val (session, state) = startSignIn("/posts")

        val callback =
            mvc
                .get()
                .uri("/api/auth/callback/github?error=access_denied&state=$state")
                .cookie(session)
                .exchange()

        assertThat(callback).hasStatus(302)
        assertThat(callback.response.getHeader("Location")).isEqualTo("/login?error=cancelled&next=/posts")
    }

    @Test
    fun `a state mismatch redirects to the login page with error failed`() {
        val (session, _) = startSignIn("/posts")

        val callback =
            mvc
                .get()
                .uri("/api/auth/callback/github?code=abc&state=wrong")
                .cookie(session)
                .exchange()

        assertThat(callback.response.getHeader("Location")).isEqualTo("/login?error=failed&next=/posts")
    }

    @Test
    fun `an unknown provider is a 404 Problem Details`() {
        val response = mvc.get().uri("/api/auth/login/myspace").exchange()

        assertThat(response).hasStatus(404)
        assertThat(response).bodyJson().extractingPath("$.status").isEqualTo(404)
    }
}
