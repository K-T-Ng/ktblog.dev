package dev.ktblog.api.controller

import dev.ktblog.api.dto.PageQuery
import dev.ktblog.api.dto.PostPage
import dev.ktblog.api.dto.PostResponse
import dev.ktblog.api.service.PostService
import io.swagger.v3.oas.annotations.Operation
import jakarta.validation.Valid
import org.springdoc.core.annotations.ParameterObject
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/posts", produces = [MediaType.APPLICATION_JSON_VALUE])
class PostController(
    private val postService: PostService,
) {
    @GetMapping
    @Operation(operationId = "listPosts")
    fun list(
        @Valid @ParameterObject query: PageQuery,
    ): PostPage = postService.listPublished(query.pageNumber(), query.pageSize())

    @GetMapping("/{slug}")
    @Operation(operationId = "getPost")
    fun get(
        @PathVariable slug: String,
    ): PostResponse = postService.getPublishedBySlug(slug)
}
