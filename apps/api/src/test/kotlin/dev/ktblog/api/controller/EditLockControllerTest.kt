package dev.ktblog.api.controller

import dev.ktblog.api.testsupport.InMemoryTelemetry
import dev.ktblog.api.testsupport.assertProblem
import dev.ktblog.api.testsupport.attribute
import dev.ktblog.api.testsupport.exportLogsTo
import dev.ktblog.api.testsupport.read
import dev.ktblog.api.testsupport.send
import dev.ktblog.api.testsupport.takeLock
import io.opentelemetry.api.OpenTelemetry
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.test.web.servlet.assertj.MockMvcTester
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.util.UUID

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
@ExtendWith(OutputCaptureExtension::class)
class EditLockControllerTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
) {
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

        assertProblem(response, HttpStatus.CONFLICT, "edit_lock_held")
    }

    @Test
    fun `an expired lock that nobody renewed can be acquired without takeover`() {
        val first = mvc.takeLock(itemId)
        expireLock()

        val response = acquire()

        assertThat(response).hasStatusOk()
        assertThat(response.read<String>("$.token")).isNotEqualTo(first)
        assertProblem(renew(first), HttpStatus.CONFLICT, "edit_lock_lost")
    }

    @Test
    fun `taking over gives a new token and makes the old one worthless`() {
        val first = mvc.takeLock(itemId)

        val second = mvc.takeLock(itemId, takeOver = true)

        assertThat(second).isNotEqualTo(first)
        assertProblem(renew(first), HttpStatus.CONFLICT, "edit_lock_lost")
        assertThat(renew(second)).hasStatusOk()
    }

    @Test
    fun `renewing moves the expiry to two minutes from now`() {
        val token = mvc.takeLock(itemId)
        expireLock(secondsAgo = -5)
        val before = databaseClock()

        val response = renew(token)

        assertThat(response).hasStatusOk()
        assertThat(response.read<String>("$.token")).isEqualTo(token)
        assertThat(Instant.parse(response.read("$.expiresAt")))
            .isBetween(before.plus(LEASE), databaseClock().plus(LEASE))
        assertThat(acquire()).hasStatus(409)
    }

    @Test
    fun `renewing an expired lock that nobody took succeeds`() {
        val token = mvc.takeLock(itemId)
        expireLock()

        assertThat(renew(token)).hasStatusOk()
        assertThat(acquire()).hasStatus(409)
    }

    @Test
    fun `renewing a lock nobody holds is 409 edit_lock_lost`() {
        assertProblem(renew(UUID.randomUUID().toString()), HttpStatus.CONFLICT, "edit_lock_lost")
    }

    @Test
    fun `releasing frees the lock for the next acquire`() {
        val token = mvc.takeLock(itemId)

        assertThat(release(token)).hasStatus(204)

        assertProblem(renew(token), HttpStatus.CONFLICT, "edit_lock_lost")
        assertThat(acquire()).hasStatusOk()
    }

    @Test
    fun `releasing with another token is 204 and leaves the lock held`() {
        val token = mvc.takeLock(itemId)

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
        InMemoryTelemetry.spans.reset()

        val token = mvc.takeLock(itemId, takeOver = true)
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
    fun `the token appears in no span and no log, also when the request fails`(
        output: CapturedOutput,
        @Autowired openTelemetry: OpenTelemetry,
    ) {
        exportLogsTo(openTelemetry)
        InMemoryTelemetry.spans.reset()
        InMemoryTelemetry.logs.reset()

        val first = mvc.takeLock(itemId)
        renew(first)
        val second = mvc.takeLock(itemId, takeOver = true)
        assertProblem(renew(first), HttpStatus.CONFLICT, "edit_lock_lost")
        release(second)

        val telemetry =
            InMemoryTelemetry.spans.finishedSpanItems.toString() + InMemoryTelemetry.logs.finishedLogRecordItems +
                output.all
        assertThat(InMemoryTelemetry.spans.finishedSpanItems.map { it.name }).contains("content.lock.renew", "query")
        assertThat(telemetry).contains("content.lock.acquire").doesNotContain(first, second)
    }

    private fun span(name: String) = InMemoryTelemetry.spans.finishedSpanItems.single { it.name == name }

    private fun expireLock(secondsAgo: Int = 1) {
        jdbc
            .sql("UPDATE content_items SET lock_expires_at = clock_timestamp() - make_interval(secs => ?)")
            .param(secondsAgo)
            .update()
    }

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

    private fun send(
        method: HttpMethod,
        id: Long = itemId,
        lockToken: String? = null,
        body: String? = null,
    ) = mvc.send(method, "/api/admin/content/$id/lock", body, lockToken)

    private companion object {
        val LEASE: Duration = Duration.ofMinutes(2)
    }
}
