package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.PostEngagementResponse
import dev.ktblog.api.service.EngagementService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/posts/{slug}")
class EngagementController(
    private val engagementService: EngagementService,
) {
    @GetMapping("/engagement", produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "getPostEngagement")
    fun get(
        @PathVariable slug: String,
        @Parameter(hidden = true) @AuthenticationPrincipal viewer: SignedInUser?,
    ): PostEngagementResponse = engagementService.get(slug, viewer)

    @PutMapping("/like")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "createPostLike")
    fun like(
        @PathVariable slug: String,
        @Parameter(hidden = true) @AuthenticationPrincipal user: SignedInUser,
    ) = engagementService.like(slug, user)

    @DeleteMapping("/like")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "deletePostLike")
    fun unlike(
        @PathVariable slug: String,
        @Parameter(hidden = true) @AuthenticationPrincipal user: SignedInUser,
    ) = engagementService.unlike(slug, user)
}
