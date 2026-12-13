package dev.ktblog.api.controller

import dev.ktblog.api.dto.PostPage
import dev.ktblog.api.dto.PostResponse
import dev.ktblog.api.service.PostService
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

private const val MAX_PAGE_SIZE = 50
private const val MAX_PAGE_NUMBER = 100_000

@RestController
@RequestMapping("/api/posts", produces = [MediaType.APPLICATION_JSON_VALUE])
class PostController(
    private val postService: PostService,
) {
    @GetMapping
    fun list(
        @RequestParam(defaultValue = "0") @Min(0) @Max(MAX_PAGE_NUMBER.toLong()) page: Int,
        @RequestParam(defaultValue = "10") @Min(1) @Max(MAX_PAGE_SIZE.toLong()) size: Int,
    ): PostPage = postService.listPublished(page, size)

    @GetMapping("/{slug}")
    fun get(
        @PathVariable slug: String,
    ): PostResponse = postService.getPublishedBySlug(slug)
}
