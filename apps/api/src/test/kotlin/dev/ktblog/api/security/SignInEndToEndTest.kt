package dev.ktblog.api.security

import com.sun.net.httpserver.HttpServer
import dev.ktblog.api.controller.csrfCookie
import dev.ktblog.api.controller.csrfToken
import dev.ktblog.api.controller.fetchCsrf
import dev.ktblog.api.controller.signedIn
import dev.ktblog.api.repository.UserRepository
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterAll
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.HttpMethod
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.security.core.context.SecurityContextImpl
import org.springframework.security.web.context.HttpSessionSecurityContextRepository
import org.springframework.session.Session
import org.springframework.session.SessionRepository
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.web.util.UriComponentsBuilder
import java.io.ByteArrayOutputStream
import java.io.ObjectOutputStream
import java.net.InetSocketAddress
import java.net.URI
import java.net.URLDecoder
import java.time.Duration
import java.util.Base64

@SpringBootTest
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension::class)
class SignInEndToEndTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val users: UserRepository,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired sessionRepository: SessionRepository<*>,
) {
    @Suppress("UNCHECKED_CAST")
    private val sessions = sessionRepository as SessionRepository<Session>

    @AfterEach
    fun restoreProfileName() {
        profileName = "The Octocat"
    }

    companion object {
        /** JSON string content of the `name` the stub provider reports. */
        @Volatile
        private var profileName = "The Octocat"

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
                        """{"id":1001,"login":"octocat","name":"$profileName","avatar_url":"https://a.example/1001"}"""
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

    private fun startSignIn(
        next: String,
        cookie: Cookie? = null,
    ): Pair<Cookie, String> {
        val request = mvc.get().uri("/api/auth/login/github?next=$next")
        cookie?.let { request.cookie(it) }
        val response = request.exchange()
        assertThat(response).hasStatus(302)
        val location = response.response.getHeader("Location").orEmpty()
        val query = UriComponentsBuilder.fromUriString(location).build().queryParams
        assertThat(location).startsWith("https://github.com/login/oauth/authorize")
        assertThat(query["code_challenge_method"]).containsExactly("S256")
        assertThat(query["scope"]).containsExactly("read:user")
        return requireNotNull(response.response.getCookie("SESSION")) to
            URLDecoder.decode(query.getFirst("state").orEmpty(), Charsets.UTF_8)
    }

    private fun sessionId(cookie: Cookie) = String(Base64.getDecoder().decode(cookie.value))

    private fun idleTimeout(cookie: Cookie) = sessions.findById(sessionId(cookie))?.maxInactiveInterval

    /** A signed-in session whose stored principal names a class that no longer exists, as after a rename. */
    private fun unreadableSession(): Cookie {
        val session = sessions.createSession()
        sessions.save(session)
        val bytes = ByteArrayOutputStream()
        ObjectOutputStream(bytes).use { it.writeObject(SecurityContextImpl(signedIn(admin = false))) }
        val renamed =
            String(bytes.toByteArray(), Charsets.ISO_8859_1)
                .replace("dev.ktblog.api.domain.SignedInUser", "dev.ktblog.api.domain.RemovedClass")
                .toByteArray(Charsets.ISO_8859_1)
        jdbc.update(
            "INSERT INTO spring_session_attributes (session_primary_id, attribute_name, attribute_bytes) " +
                "SELECT primary_id, ?, ? FROM spring_session WHERE session_id = ?",
            HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
            renamed,
            session.id,
        )
        return Cookie("SESSION", Base64.getEncoder().encodeToString(session.id.toByteArray()))
    }

    private fun get(
        uri: String,
        session: Cookie,
    ) = mvc
        .get()
        .uri(uri)
        .cookie(session)
        .exchange()

    @Test
    fun `an unreadable session is treated as signed out, removed and logged`(output: CapturedOutput) {
        val session = unreadableSession()

        assertThat(get("/api/posts", session)).hasStatusOk()

        // Read the table: the repository reports an unreadable session as absent even when it is still stored.
        val rows =
            jdbc.queryForObject(
                "SELECT count(*) FROM spring_session WHERE session_id = ?",
                Int::class.java,
                sessionId(session),
            )
        assertThat(rows).isZero()
        assertThat(get("/api/auth/me", session)).hasStatus(401)
        assertThat(output)
            .contains("Discarded an unreadable session")
            .doesNotContain(sessionId(session))
    }

    @Test
    fun `me is 401 for an unreadable session`() {
        assertThat(get("/api/auth/me", unreadableSession())).hasStatus(401)
    }

    @Test
    fun `signing in works with the cookie of an unreadable session`() {
        val (session, state) = startSignIn("/posts", unreadableSession())

        val callback = get("/api/auth/callback/github?code=abc&state=$state", session)

        assertThat(callback.response.getHeader("Location")).isEqualTo("/posts")
        assertThat(get("/api/auth/me", requireNotNull(callback.response.getCookie("SESSION")))).hasStatusOk()
    }

    @Test
    fun `a sign-in that cannot be stored leaves no authentication in the session`() {
        // PostgreSQL rejects NUL in text, so storing this reader fails.
        profileName = "nul\\u0000"
        val (session, state) = startSignIn("/posts")

        val callback = get("/api/auth/callback/github?code=abc&state=$state", session)

        assertThat(callback.response.getHeader("Location")).isEqualTo("/login?error=failed&next=/posts")
        val cookieAfterCallback = callback.response.getCookie("SESSION") ?: session
        val stored = sessions.findById(sessionId(cookieAfterCallback))
        assertThat(stored?.attributeNames.orEmpty())
            .doesNotContain(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY)
        assertThat(get("/api/auth/me", cookieAfterCallback)).hasStatus(401)
    }

    @Test
    fun `a signed-in reader whose new sign-in cannot be stored keeps no session`() {
        val (session, state) = startSignIn("/")
        val first = get("/api/auth/callback/github?code=abc&state=$state", session)
        val signedIn = requireNotNull(first.response.getCookie("SESSION"))
        // PostgreSQL rejects NUL in text, so storing this reader fails.
        profileName = "nul\\u0000"
        val again = get("/api/auth/login/github?next=/posts", signedIn)
        val location = again.response.getHeader("Location").orEmpty()
        val newState =
            UriComponentsBuilder
                .fromUriString(location)
                .build()
                .queryParams
                .getFirst("state")
                .orEmpty()

        val callback =
            get("/api/auth/callback/github?code=abc&state=${URLDecoder.decode(newState, Charsets.UTF_8)}", signedIn)

        assertThat(callback.response.getHeader("Location")).isEqualTo("/login?error=failed&next=/posts")
        val cookieAfterCallback = callback.response.getCookie("SESSION") ?: signedIn
        assertThat(sessions.findById(sessionId(cookieAfterCallback))).isNull()
        assertThat(sessions.findById(sessionId(signedIn))).isNull()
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

        val csrf = mvc.fetchCsrf(signedIn)
        val logout =
            mvc
                .post()
                .uri("/api/auth/logout")
                .cookie(signedIn, csrf.csrfCookie())
                .header("X-XSRF-TOKEN", csrf.csrfToken())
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

    @ParameterizedTest
    @CsvSource(
        "GET, /api/auth/login/github",
        "HEAD, /api/auth/login/github",
        "OPTIONS, /api/auth/login/github",
        "GET, /api/auth/log%69n/github",
    )
    fun `a session created without signing in expires after 10 minutes idle`(
        method: HttpMethod,
        path: String,
    ) {
        val response = mvc.method(method).uri(URI.create(path)).exchange()

        val session = requireNotNull(response.response.getCookie("SESSION"))
        assertThat(idleTimeout(session)).isEqualTo(Duration.ofMinutes(10))
    }

    @Test
    fun `a signed-in session expires after 30 days idle, also after opening the login endpoint again`() {
        val (session, state) = startSignIn("/")
        val callback = get("/api/auth/callback/github?code=abc&state=$state", session)
        val signedIn = requireNotNull(callback.response.getCookie("SESSION"))
        assertThat(idleTimeout(signedIn)).isEqualTo(Duration.ofDays(30))

        assertThat(get("/api/auth/login/github", signedIn)).hasStatus(302)

        assertThat(idleTimeout(signedIn)).isEqualTo(Duration.ofDays(30))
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
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("provider_not_found")
    }
}
