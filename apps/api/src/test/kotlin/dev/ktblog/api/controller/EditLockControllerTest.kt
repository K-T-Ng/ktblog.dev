package dev.ktblog.api.controller

import com.jayway.jsonpath.JsonPath
import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignedInUser
import io.opentelemetry.api.common.AttributeKey
import io.opentelemetry.sdk.logs.LogRecordProcessor
import io.opentelemetry.sdk.logs.export.SimpleLogRecordProcessor
import io.opentelemetry.sdk.testing.exporter.InMemoryLogRecordExporter
import io.opentelemetry.sdk.testing.exporter.InMemorySpanExporter
import io.opentelemetry.sdk.trace.SpanProcessor
import io.opentelemetry.sdk.trace.data.SpanData
import io.opentelemetry.sdk.trace.export.SimpleSpanProcessor
import jakarta.servlet.http.Cookie
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Import
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@Import(EditLockControllerTest.Exporters::class)
@ExtendWith(OutputCaptureExtension::class)
class EditLockControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
    @Autowired private val spanExporter: InMemorySpanExporter,
    @Autowired private val logExporter: InMemoryLogRecordExporter,
) {
    @TestConfiguration(proxyBeanMethods = false)
    class Exporters {
        @Bean
        fun inMemorySpanExporter(): InMemorySpanExporter = InMemorySpanExporter.create()

        @Bean
        fun inMemorySpanProcessor(exporter: InMemorySpanExporter): SpanProcessor = SimpleSpanProcessor.create(exporter)

        @Bean
        fun inMemoryLogExporter(): InMemoryLogRecordExporter = InMemoryLogRecordExporter.create()

        @Bean
        fun inMemoryLogProcessor(exporter: InMemoryLogRecordExporter): LogRecordProcessor =
            SimpleLogRecordProcessor.create(exporter)
    }

    private var itemId = 0L

    @BeforeEach
    fun createItem() {
        jdbc.sql("DELETE FROM content_items").update()
        itemId =
            jdbc
                .sql("INSERT INTO content_items (kind) VALUES ('post') RETURNING id")
                .query(Long::class.java)
                .single()
    }

    @Test
    fun `acquiring a free lock returns a token that expires two minutes from now`() {
        val before = databaseClock()

        val response = acquire()

        assertThat(response).hasStatusOk()
        assertThat(UUID.fromString(response.read("$.token"))).isNotNull()
        assertThat(Instant.parse(response.read("$.expiresAt")))
            .isBetween(before.plus(LEASE), databaseClock().plus(LEASE))
    }

    @Test
    fun `acquiring a held lock without takeover is 409 edit_lock_held`() {
        acquire()

        val response = acquire()

        assertThat(response).hasStatus(409).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("edit_lock_held")
    }

    @Test
    fun `an expired lock that nobody renewed can be acquired without takeover`() {
        val first = token(acquire())
        expireLock()

        val response = acquire()

        assertThat(response).hasStatusOk()
        assertThat(token(response)).isNotEqualTo(first)
        assertLost(renew(first))
    }

    @Test
    fun `taking over gives a new token and makes the old one worthless`() {
        val first = token(acquire())

        val second = token(acquire(takeOver = true))

        assertThat(second).isNotEqualTo(first)
        assertLost(renew(first))
        assertThat(renew(second)).hasStatusOk()
    }

    @Test
    fun `renewing moves the expiry to two minutes from now`() {
        val token = token(acquire())
        expireLock(secondsAgo = -5)
        val before = databaseClock()

        val response = renew(token)

        assertThat(response).hasStatusOk()
        assertThat(token(response)).isEqualTo(token)
        assertThat(Instant.parse(response.read("$.expiresAt")))
            .isBetween(before.plus(LEASE), databaseClock().plus(LEASE))
        assertThat(acquire()).hasStatus(409)
    }

    @Test
    fun `renewing an expired lock that nobody took succeeds`() {
        val token = token(acquire())
        expireLock()

        assertThat(renew(token)).hasStatusOk()
        assertThat(acquire()).hasStatus(409)
    }

    @Test
    fun `renewing a lock nobody holds is 409 edit_lock_lost`() {
        assertLost(renew(UUID.randomUUID().toString()))
    }

    @Test
    fun `releasing frees the lock for the next acquire`() {
        val token = token(acquire())

        assertThat(release(token)).hasStatus(204)

        assertLost(renew(token))
        assertThat(acquire()).hasStatusOk()
    }

    @Test
    fun `releasing with another token is 204 and leaves the lock held`() {
        val token = token(acquire())

        assertThat(release(UUID.randomUUID().toString())).hasStatus(204)

        assertThat(renew(token)).hasStatusOk()
    }

    @Test
    fun `every lock operation on an unknown item is 404 item_not_found`() {
        val unknown = itemId + 1
        val token = UUID.randomUUID().toString()

        listOf(acquire(id = unknown), renew(token, unknown), release(token, unknown)).forEach { response ->
            assertThat(response).hasStatus(404)
            assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("item_not_found")
        }
    }

    @Test
    fun `renew and release without a usable token are 400`() {
        listOf(HttpMethod.PUT, HttpMethod.DELETE).forEach { method ->
            assertThat(send(method)).hasStatus(400)
            assertThat(send(method, lockToken = "not-a-uuid")).hasStatus(400)
        }
    }

    @Test
    fun `each lock operation is observed with its item, user and takeover`() {
        spanExporter.reset()

        val token = token(acquire(takeOver = true))
        renew(token)
        release(token)

        val acquired = span("content.lock.acquire")
        assertThat(acquired.attribute("outcome")).isEqualTo("committed")
        assertThat(acquired.attribute("lock.takeover")).isEqualTo("true")
        listOf("content.lock.acquire", "content.lock.renew", "content.lock.release").map(::span).forEach {
            assertThat(it.attribute("content.kind")).isEqualTo("post")
            assertThat(it.attribute("content.item_id")).isEqualTo(itemId.toString())
            assertThat(it.attribute("user.id")).isEqualTo("99")
        }
    }

    @Test
    fun `the token appears in no span and no log, also when the request fails`(output: CapturedOutput) {
        spanExporter.reset()
        logExporter.reset()

        val first = token(acquire())
        renew(first)
        val second = token(acquire(takeOver = true))
        assertLost(renew(first))
        release(second)

        val telemetry =
            spanExporter.finishedSpanItems.toString() + logExporter.finishedLogRecordItems + output.all
        assertThat(spanExporter.finishedSpanItems.map { it.name }).contains("content.lock.renew", "query")
        assertThat(telemetry).contains("content.lock.acquire").doesNotContain(first, second)
    }

    private fun span(name: String) = spanExporter.finishedSpanItems.single { it.name == name }

    private fun SpanData.attribute(key: String) = attributes.get(AttributeKey.stringKey(key))

    private fun assertLost(response: MvcTestResult) {
        assertThat(response).hasStatus(409).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.code").isEqualTo("edit_lock_lost")
    }

    private fun expireLock(secondsAgo: Int = 1) {
        jdbc
            .sql("UPDATE content_items SET lock_expires_at = clock_timestamp() - make_interval(secs => ?)")
            .param(secondsAgo)
            .update()
    }

    private fun token(response: MvcTestResult): String = response.read("$.token")

    private fun renew(
        token: String,
        id: Long = itemId,
    ) = send(HttpMethod.PUT, id, lockToken = token)

    private fun release(
        token: String,
        id: Long = itemId,
    ) = send(HttpMethod.DELETE, id, lockToken = token)

    private fun databaseClock(): Instant =
        jdbc
            .sql("SELECT clock_timestamp()")
            .query(OffsetDateTime::class.java)
            .single()
            .toInstant()

    private fun acquire(
        takeOver: Boolean = false,
        id: Long = itemId,
    ) = send(HttpMethod.POST, id, body = """{"takeOver": $takeOver}""")

    /** The real browser flow: token from `GET /api/auth/csrf`, sent back as cookie and `X-XSRF-TOKEN` header. */
    private fun send(
        method: HttpMethod,
        id: Long = itemId,
        lockToken: String? = null,
        body: String? = null,
    ): MvcTestResult {
        val csrf =
            mvc
                .get()
                .uri("/api/auth/csrf")
                .exchange()
                .response
        val cookie = csrf.getHeaders(HttpHeaders.SET_COOKIE).single { it.startsWith("XSRF-TOKEN=") }
        val request =
            mvc
                .method(method)
                .uri("/api/admin/content/{id}/lock", id)
                .with(authentication(ADMIN))
                .cookie(Cookie("XSRF-TOKEN", cookie.substringAfter("=").substringBefore(";")))
                .header("X-XSRF-TOKEN", JsonPath.read<String>(csrf.contentAsString, "$.token"))
        lockToken?.let { request.header("X-Edit-Lock", it) }
        body?.let { request.contentType(MediaType.APPLICATION_JSON).content(it) }
        return request.exchange()
    }

    private fun MvcTestResult.read(path: String): String = JsonPath.read(response.contentAsString, path)

    private companion object {
        val LEASE: Duration = Duration.ofMinutes(2)
        val ADMIN =
            UsernamePasswordAuthenticationToken(
                SignedInUser(userId = 99, provider = Provider.GITHUB, admin = true),
                null,
                listOf(SimpleGrantedAuthority("ROLE_ADMIN")),
            )
    }
}
