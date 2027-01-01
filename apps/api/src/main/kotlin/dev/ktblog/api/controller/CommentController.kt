package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.CommentThreadWindow
import dev.ktblog.api.dto.CreateCommentRequest
import dev.ktblog.api.dto.CreatedCommentResponse
import dev.ktblog.api.dto.UpdateCommentRequest
import dev.ktblog.api.service.CommentService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api", produces = [MediaType.APPLICATION_JSON_VALUE])
class CommentController(
    private val commentService: CommentService,
) {
    @GetMapping("/posts/{slug}/comments")
    @Operation(operationId = "listPostComments")
    fun list(
        @PathVariable slug: String,
        @RequestParam(required = false) through: Long?,
        @Parameter(hidden = true) @AuthenticationPrincipal viewer: SignedInUser?,
    ): CommentThreadWindow = commentService.list(slug, through, viewer)

    @PostMapping("/posts/{slug}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(operationId = "createPostComment")
    fun create(
        @PathVariable slug: String,
        @Valid @RequestBody request: CreateCommentRequest,
        @Parameter(hidden = true) @AuthenticationPrincipal user: SignedInUser,
    ): CreatedCommentResponse =
        CreatedCommentResponse(commentService.create(slug, request.body, request.replyToId, user))

    @PutMapping("/comments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "updateComment")
    fun update(
        @PathVariable id: Long,
        @Valid @RequestBody request: UpdateCommentRequest,
        @Parameter(hidden = true) @AuthenticationPrincipal user: SignedInUser,
    ) = commentService.update(id, request.body, user)

    @DeleteMapping("/comments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "deleteComment")
    fun delete(
        @PathVariable id: Long,
        @Parameter(hidden = true) @AuthenticationPrincipal user: SignedInUser,
    ) = commentService.delete(id, user)
}
