package dev.ktblog.api.controller

import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.testsupport.InMemoryTelemetry
import dev.ktblog.api.testsupport.asSessionStore
import dev.ktblog.api.testsupport.assertProblem
import dev.ktblog.api.testsupport.attribute
import dev.ktblog.api.testsupport.awaitBlocked
import dev.ktblog.api.testsupport.countOnNewConnection
import dev.ktblog.api.testsupport.csrfCookie
import dev.ktblog.api.testsupport.csrfToken
import dev.ktblog.api.testsupport.fetchCsrf
import dev.ktblog.api.testsupport.read
import dev.ktblog.api.testsupport.send
import dev.ktblog.api.testsupport.sessionCookie
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.web.context.HttpSessionSecurityContextRepository
import org.springframework.session.SessionRepository
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.util.Base64
import java.util.concurrent.CompletableFuture

private const val ADMIN_GITHUB_ID = "1001"

/** A browser is its `SESSION` cookie, so that every request goes through the stored session. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
class AccountControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
    @Autowired sessionRepository: SessionRepository<*>,
    @Autowired private val transactionManager: PlatformTransactionManager,
) {
    private val sessions = sessionRepository.asSessionStore()

    @BeforeEach
    fun seed() {
        jdbc.sql("DELETE FROM content_items").update()
        jdbc.sql("DELETE FROM bans").update()
        jdbc.sql("DELETE FROM users WHERE provider_user_id LIKE 'account-%'").update()
        jdbc
            .sql(
                """
                WITH item AS (INSERT INTO content_items (kind) VALUES ('post') RETURNING id)
                INSERT INTO posts (item_id, title, slug, summary, body, published_at, visible)
                SELECT id, 'Title', 'visible', 'Summary', 'Body', now(), TRUE FROM item
                """,
            ).update()
    }

    @Test
    fun `deleting the own user removes their likes and the text of their comments`() {
        val ada = newUser("Ada")
        val adaId = signIn(ada)
        val bob = signIn(newUser("Bob"))
        val top: Int = comment(adaId, "from Ada").read("$.id")
        comment(bob, "from Bob", replyToId = top)
        comment(adaId, "also from Ada")
        like(adaId)
        like(bob)

        assertThat(deleteMe(adaId)).hasStatus(HttpStatus.NO_CONTENT)

        val list = mvc.get().uri("/api/posts/visible/comments").exchange()
        // The thread Bob replied in stays, as a placeholder without text and commenter.
        assertThat(list.read<List<String?>>("$.threads[*].comment.body")).containsExactly(null)
        assertThat(list.read<List<Any?>>("$.threads[*].comment.commenter")).containsExactly(null)
        assertThat(list.read<List<String>>("$.threads[0].replies[*].body")).containsExactly("from Bob")
        assertThat(
            mvc
                .get()
                .uri("/api/posts/visible/engagement")
                .exchange()
                .read<Int>("$.likeCount"),
        ).isOne()
        assertThat(count("SELECT count(*) FROM comments WHERE body LIKE '%Ada%'")).isZero()
        assertThat(count("SELECT count(*) FROM users WHERE id = ${ada.userId}")).isZero()
    }

    @Test
    fun `deleting the own user ends the sessions on all devices, and of nobody else`() {
        val ada = newUser("Ada")
        val phone = signIn(ada)
        val laptop = signIn(ada)
        val bob = signIn(newUser("Bob"))

        val response = deleteMe(phone)

        assertThat(response).hasStatus(HttpStatus.NO_CONTENT)
        assertThat(response.response.getCookie("SESSION")?.maxAge).isZero()
        listOf(phone, laptop).forEach { assertThat(sessions.findById(sessionId(it))).isNull() }
        assertThat(me(bob)).hasStatusOk()
    }

    @Test
    fun `the admin cannot delete their user`() {
        val owner = newUser("Owner", providerUserId = ADMIN_GITHUB_ID, admin = true)
        val browser = signIn(owner)
        comment(browser, "from the owner")

        assertProblem(deleteMe(browser), HttpStatus.FORBIDDEN, "admin_protected")

        assertThat(me(browser)).hasStatusOk()
        assertThat(count("SELECT count(*) FROM comments WHERE body = 'from the owner'")).isOne()
    }

    @Test
    fun `a ban survives the deletion, and signing in again does not lift it`() {
        val ada = newUser("Ada")
        val admin = signIn(newUser("Owner", providerUserId = ADMIN_GITHUB_ID, admin = true))
        send(HttpMethod.POST, "/api/admin/bans", admin, """{"userId": ${ada.userId}}""")

        assertThat(deleteMe(signIn(ada))).hasStatus(HttpStatus.NO_CONTENT)
        val again = newUser("Ada")

        assertThat(again.userId).isNotEqualTo(ada.userId)
        assertProblem(comment(signIn(again), "back"), HttpStatus.FORBIDDEN, "user_banned")
    }

    @Test
    fun `a session whose user no longer exists counts as signed out`() {
        val ada = newUser("Ada")
        val browser = signIn(ada)
        jdbc.sql("DELETE FROM users WHERE id = :id").param("id", ada.userId).update()

        assertProblem(deleteMe(browser), HttpStatus.UNAUTHORIZED, "user_not_found")
    }

    @Test
    fun `a comment that is under way cannot escape the deletion`() {
        val ada = newUser("Ada")
        val phone = signIn(ada)
        val laptop = signIn(ada)

        // Holding the user's row makes the deletion and then the comment wait, in this order.
        val requests =
            checkNotNull(
                TransactionTemplate(transactionManager).execute {
                    jdbc
                        .sql("SELECT id FROM users WHERE id = :id FOR UPDATE")
                        .param("id", ada.userId)
                        .query()
                        .listOfRows()
                    val deleted = CompletableFuture.supplyAsync { deleteMe(phone).response.status }
                    awaitLockWaits(1)
                    val commented = CompletableFuture.supplyAsync { comment(laptop, "late").response.status }
                    awaitLockWaits(2)
                    listOf(deleted, commented)
                },
            )

        assertThat(requests.map { it.join() }).containsExactly(204, 401)
        assertThat(count("SELECT count(*) FROM comments")).isZero()
    }

    @Test
    fun `deleting the own user is observed with the user id on the span`() {
        val ada = newUser("Ada")
        val browser = signIn(ada)
        InMemoryTelemetry.spans.reset()

        deleteMe(browser)

        val span = InMemoryTelemetry.spans.finishedSpanItems.single { it.name == "user.delete" }
        assertThat(span.attribute("outcome")).isEqualTo("committed")
        assertThat(span.attribute("user.id")).isEqualTo(ada.userId.toString())
    }

    private fun awaitLockWaits(count: Int) =
        awaitBlocked(count) {
            jdbc.countOnNewConnection(
                "SELECT count(*) FROM pg_stat_activity " +
                    "WHERE datname = current_database() AND wait_event_type = 'Lock'",
            )
        }

    private fun me(browser: Cookie): MvcTestResult =
        mvc
            .get()
            .uri("/api/auth/me")
            .cookie(browser)
            .exchange()

    private fun sessionId(browser: Cookie) = String(Base64.getDecoder().decode(browser.value))

    private fun count(sql: String): Int = jdbc.sql(sql).query(Int::class.java).single()

    private fun deleteMe(browser: Cookie): MvcTestResult = send(HttpMethod.DELETE, "/api/auth/me", browser)

    private fun like(browser: Cookie) = send(HttpMethod.PUT, "/api/posts/visible/like", browser)

    private fun comment(
        browser: Cookie,
        body: String,
        replyToId: Int? = null,
    ) = send(HttpMethod.POST, "/api/posts/visible/comments", browser, """{"body": "$body", "replyToId": $replyToId}""")

    private fun send(
        method: HttpMethod,
        uri: String,
        browser: Cookie,
        body: String? = null,
    ): MvcTestResult {
        val csrf = mvc.fetchCsrf()
        val request =
            mvc
                .method(method)
                .uri(uri)
                .cookie(browser, csrf.csrfCookie())
                .header("X-XSRF-TOKEN", csrf.csrfToken())
        body?.let { request.contentType("application/json").content(it) }
        return request.exchange()
    }

    /** Stores a signed-in session for [user], as a sign-in on one more device does, and returns its cookie. */
    private fun signIn(user: SignedInUser): Cookie {
        val authority = SimpleGrantedAuthority(if (user.admin) "ROLE_ADMIN" else "ROLE_USER")
        val context = SecurityContextHolder.createEmptyContext()
        context.authentication = UsernamePasswordAuthenticationToken.authenticated(user, null, listOf(authority))
        val session = sessions.createSession()
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context)
        sessions.save(session)
        return sessionCookie(session.id)
    }

    private fun newUser(
        name: String,
        providerUserId: String = "account-$name",
        admin: Boolean = false,
    ) = SignedInUser(
        userId =
            jdbc
                .sql(
                    """
                    INSERT INTO users (provider, provider_user_id, display_name) VALUES ('github', :id, :name)
                    ON CONFLICT (provider, provider_user_id) DO UPDATE SET display_name = EXCLUDED.display_name
                    RETURNING id
                    """,
                ).param("id", providerUserId)
                .param("name", name)
                .query(Long::class.java)
                .single(),
        provider = Provider.GITHUB,
        admin = admin,
    )
}
