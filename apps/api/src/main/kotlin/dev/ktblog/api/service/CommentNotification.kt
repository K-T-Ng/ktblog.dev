package dev.ktblog.api.service

import dev.ktblog.api.entity.Comment
import dev.ktblog.api.entity.Post
import dev.ktblog.api.repository.CommentRepository
import dev.ktblog.api.repository.PostRepository
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Service
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import java.time.Duration

private const val TIMEOUT_SECONDS = 5L

/**
 * Tells the owner on Discord about a new or edited comment: what happened, the post title and a link, without names
 * or comment text.
 *
 * The webhook URL is a credential, so the call uses the JDK client, which records no spans (ADR 0012), and no
 * exception of it may be logged other than by its class.
 */
@Service
class CommentNotification(
    private val commentRepository: CommentRepository,
    private val postRepository: PostRepository,
    private val banService: BanService,
    private val jsonMapper: JsonMapper,
    @Value("\${ktblog.discord.webhook-url}") private val webhookUrl: String,
    @Value("\${ktblog.site-url}") private val siteUrl: String,
) : OutboxHandler {
    override val types = setOf(COMMENT_CREATED, COMMENT_EDITED)

    private val client = HttpClient.newHttpClient()

    override fun deliver(
        type: String,
        payload: JsonNode,
    ): Delivery {
        val id = jsonMapper.treeToValue(payload, CommentEvent::class.java).commentId
        val comment = commentRepository.findByIdAndDeletedAtIsNull(id)
        val post = comment?.let { postRepository.findByItemId(it.itemId) }?.takeIf { it.visible }
        return if (comment == null || post == null || banService.isCommenterBanned(id)) {
            Delivery.Skipped
        } else {
            send(message(type, comment, post))
        }
    }

    private fun message(
        type: String,
        comment: Comment,
        post: Post,
    ): String {
        val what =
            when {
                type == COMMENT_EDITED -> "Comment edited on"
                comment.threadId == null -> "New comment on"
                else -> "New reply on"
            }
        val link = "$siteUrl/posts/${post.slug}?through=${comment.id}#comment-${comment.id}"
        return "$what \"${post.title}\"\n$link"
    }

    private fun send(content: String): Delivery {
        // Nothing in a title may ping anyone.
        val body = mapOf("content" to content, "allowed_mentions" to mapOf("parse" to emptyList<String>()))
        val request =
            HttpRequest
                .newBuilder(URI.create(webhookUrl))
                .timeout(Duration.ofSeconds(TIMEOUT_SECONDS))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(jsonMapper.writeValueAsString(body)))
                .build()
        // The request timeout ends with the headers, so the body, which nothing reads, must not be waited for.
        val response = client.send(request, HttpResponse.BodyHandlers.ofInputStream())
        response.body().close()
        val status = response.statusCode()
        if (status in SUCCESS) return Delivery.Delivered
        // Discord gives the wait in seconds.
        val retryAfter =
            response
                .headers()
                .firstValue("Retry-After")
                .orElse(null)
                ?.toLongOrNull()
        return Delivery.Failed("status $status", retryAfter?.let(Duration::ofSeconds))
    }

    private companion object {
        val SUCCESS = 200..299
    }
}
