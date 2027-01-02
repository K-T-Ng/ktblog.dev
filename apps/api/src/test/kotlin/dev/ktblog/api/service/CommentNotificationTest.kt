package dev.ktblog.api.service

import com.sun.net.httpserver.HttpServer
import dev.ktblog.api.testsupport.InMemoryTelemetry
import dev.ktblog.api.testsupport.exportLogsTo
import dev.ktblog.api.testsupport.read
import dev.ktblog.api.testsupport.send
import dev.ktblog.api.testsupport.signedIn
import io.opentelemetry.api.OpenTelemetry
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.within
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.simple.JdbcClient
import org.springframework.security.core.Authentication
import org.springframework.test.context.DynamicPropertyRegistry
import org.springframework.test.context.DynamicPropertySource
import org.springframework.test.web.servlet.assertj.MockMvcTester
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.net.InetAddress
import java.net.InetSocketAddress
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors

private const val SECRET = "webhook-secret-token"

@SpringBootTest
@AutoConfigureMockMvc
@Import(InMemoryTelemetry::class)
@ExtendWith(OutputCaptureExtension::class)
class CommentNotificationTest(
    @Autowired private val mvc: MockMvcTester,
    @Autowired private val jdbc: JdbcClient,
    @Autowired private val consumer: OutboxConsumer,
    @Autowired private val openTelemetry: OpenTelemetry,
) {
    @BeforeEach
    fun seed() {
        jdbc.sql("DELETE FROM outbox_events").update()
        jdbc.sql("DELETE FROM bans").update()
        jdbc.sql("DELETE FROM content_items").update()
        jdbc.sql("DELETE FROM users WHERE provider_user_id LIKE 'notify-%'").update()
        jdbc
            .sql(
                """
                WITH item AS (INSERT INTO content_items (kind) VALUES ('post') RETURNING id)
                INSERT INTO posts (item_id, title, slug, summary, body, published_at, visible)
                SELECT id, 'A "quoted" title', 'visible', 'Summary', 'Body', now(), TRUE FROM item
                """,
            ).update()
        discord.reset()
        InMemoryTelemetry.spans.reset()
        InMemoryTelemetry.logs.reset()
        exportLogsTo(openTelemetry)
    }

    @Test
    fun `a new comment is announced with the post title and a link, and nothing about the commenter`() {
        val id = posted(newUser("Ada"), "Secret thoughts")

        consumer.deliverDue()

        assertThat(discord.messages.single()).isEqualTo(
            json(
                """
                {"content": "New comment on \"A \"quoted\" title\"\nhttps://blog.test/posts/visible?through=$id#comment-$id",
                 "allowed_mentions": {"parse": []}}
                """,
            ),
        )
        assertThat(events()).isZero()
    }

    @Test
    fun `a reply is announced as a reply`() {
        val ada = newUser("Ada")
        val first = posted(ada)
        consumer.deliverDue()

        val reply = posted(ada, replyToId = first)
        consumer.deliverDue()

        assertThat(lastContent()).startsWith("New reply on ").endsWith("?through=$reply#comment-$reply")
    }

    @Test
    fun `an edit is announced, but not one that changes nothing`() {
        val ada = newUser("Ada")
        val id = posted(ada, "Hello")
        consumer.deliverDue()

        edit(ada, id, "Hello")
        consumer.deliverDue()
        assertThat(discord.messages).hasSize(1)

        edit(ada, id, "Changed")
        consumer.deliverDue()
        assertThat(discord.messages).hasSize(2)
        assertThat(lastContent()).startsWith("Comment edited on ").endsWith("?through=$id#comment-$id")
    }

    @Test
    fun `nothing is recorded or sent for the admin's own comments, replies and edits`() {
        val admin = newUser("Admin", admin = true)
        val id = posted(admin)
        posted(admin, replyToId = id)

        edit(admin, id, "Changed")

        assertThat(events()).isZero()
        consumer.deliverDue()
        assertThat(discord.messages).isEmpty()
    }

    @ParameterizedTest
    @ValueSource(
        strings = [
            "UPDATE comments SET body = NULL, deleted_at = now()",
            "DELETE FROM content_items",
            "UPDATE posts SET visible = FALSE",
            "INSERT INTO bans (provider, provider_user_id) SELECT provider, provider_user_id FROM users " +
                "ON CONFLICT DO NOTHING",
        ],
    )
    fun `nothing is sent when the comment can no longer be read at delivery`(change: String) {
        posted(newUser("Ada"))
        jdbc.sql(change).update()

        consumer.deliverDue()

        assertThat(discord.messages).isEmpty()
        assertThat(events()).isZero()
    }

    @ParameterizedTest
    @CsvSource("500, , 60", "429, 600, 600", "429, soon, 60", "302, , 60")
    fun `an answer other than success is tried again, as late as Discord asks`(
        status: Int,
        retryAfter: String?,
        seconds: Double,
    ) {
        discord.status = status
        discord.retryAfter = retryAfter
        posted(newUser("Ada"))

        consumer.deliverDue()

        assertThat(secondsUntilDue()).isCloseTo(seconds, within(5.0))
    }

    @Test
    fun `a call that Discord does not answer is given up after 5 seconds, and the URL is not logged`(
        output: CapturedOutput,
    ) {
        discord.delayMillis = 8_000
        posted(newUser("Ada"))

        val seconds = secondsToDeliver()

        assertThat(seconds).isBetween(4.5, 7.5)
        assertThat(events()).isEqualTo(1)
        assertThat(output).contains("HttpTimeoutException")
        assertNoSecret(output)
    }

    @Test
    fun `an answer whose body never ends is not waited for`() {
        discord.status = 429
        discord.retryAfter = "600"
        discord.bodyStallMillis = 12_000
        posted(newUser("Ada"))

        val seconds = secondsToDeliver()

        assertThat(seconds).isLessThan(4.0)
        assertThat(secondsUntilDue()).isCloseTo(600.0, within(15.0))
    }

    @ParameterizedTest
    @ValueSource(ints = [204, 500])
    fun `the webhook URL appears in no span and no log`(
        status: Int,
        output: CapturedOutput,
    ) {
        discord.status = status
        posted(newUser("Ada"))

        consumer.deliverDue()

        assertThat(discord.messages).hasSize(1)
        assertNoSecret(output)
    }

    private fun assertNoSecret(output: CapturedOutput) {
        val spans = InMemoryTelemetry.spans.finishedSpanItems
        assertThat(spans).extracting<String> { it.name }.contains("outbox.deliver")
        // Everything a span or log record carries, its attributes, events and recorded exceptions included.
        assertThat(spans.toString()).doesNotContain(SECRET)
        assertThat(InMemoryTelemetry.logs.finishedLogRecordItems.toString()).doesNotContain(SECRET)
        assertThat(output.all).doesNotContain(SECRET)
    }

    private fun posted(
        user: Authentication,
        body: String = "Hello",
        replyToId: Int? = null,
    ): Int {
        val json = """{"body": "$body", "replyToId": $replyToId}"""
        val response = mvc.send(HttpMethod.POST, "/api/posts/visible/comments", json, user = user)
        assertThat(response).hasStatus(HttpStatus.CREATED)
        return response.read("$.id")
    }

    private fun edit(
        user: Authentication,
        id: Int,
        body: String,
    ) {
        val response = mvc.send(HttpMethod.PUT, "/api/comments/$id", """{"body": "$body"}""", user = user)
        assertThat(response).hasStatus(HttpStatus.NO_CONTENT)
    }

    private fun newUser(
        name: String,
        admin: Boolean = false,
    ) = signedIn(
        admin = admin,
        userId =
            jdbc
                .sql(
                    """
                    INSERT INTO users (provider, provider_user_id, display_name) VALUES ('github', :id, :name)
                    RETURNING id
                    """,
                ).param("id", "notify-$name")
                .param("name", name)
                .query(Long::class.java)
                .single(),
    )

    private fun secondsToDeliver(): Double {
        val started = System.nanoTime()
        consumer.deliverDue()
        return (System.nanoTime() - started) / 1e9
    }

    private fun events() = jdbc.sql("SELECT count(*) FROM outbox_events").query(Int::class.java).single()

    private fun secondsUntilDue() =
        jdbc
            .sql("SELECT extract(epoch FROM next_attempt_at - clock_timestamp()) FROM outbox_events")
            .query(Double::class.java)
            .single()

    private fun lastContent() =
        discord.messages
            .last()
            .get("content")
            .asString()

    /** Stands in for the webhook of a Discord channel. */
    private class FakeDiscord {
        val messages = CopyOnWriteArrayList<JsonNode>()

        @Volatile var status = 204

        @Volatile var retryAfter: String? = null

        @Volatile var delayMillis = 0L

        /** How long the body stays unfinished after the headers have gone out. */
        @Volatile var bodyStallMillis = 0L

        private val server = HttpServer.create(InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0)
        val url get() = "http://localhost:${server.address.port}/api/webhooks/1/$SECRET"

        init {
            server.createContext("/api/webhooks/1/$SECRET") { exchange ->
                val message = json(exchange.requestBody.readBytes().decodeToString())
                if (exchange.requestMethod == "POST" &&
                    exchange.requestHeaders.getFirst("Content-Type") == "application/json"
                ) {
                    messages.add(message)
                }
                Thread.sleep(delayMillis)
                retryAfter?.let { exchange.responseHeaders.add("Retry-After", it) }
                if (bodyStallMillis == 0L) {
                    exchange.sendResponseHeaders(status, -1)
                } else {
                    // Length 0 announces a body of unknown length.
                    exchange.sendResponseHeaders(status, 0)
                    exchange.responseBody.flush()
                    Thread.sleep(bodyStallMillis)
                }
                exchange.close()
            }
            server.executor = Executors.newCachedThreadPool { Thread(it).apply { isDaemon = true } }
            server.start()
        }

        fun reset() {
            messages.clear()
            status = 204
            retryAfter = null
            delayMillis = 0
            bodyStallMillis = 0
        }
    }

    companion object {
        private val discord = FakeDiscord()

        @JvmStatic
        @DynamicPropertySource
        fun properties(registry: DynamicPropertyRegistry) {
            registry.add("ktblog.discord.webhook-url") { discord.url }
            registry.add("ktblog.site-url") { "https://blog.test" }
        }

        private fun json(text: String): JsonNode = JsonMapper().readTree(text)
    }
}
