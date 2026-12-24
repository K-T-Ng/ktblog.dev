package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.AdminPostPage
import dev.ktblog.api.dto.AdminPostResponse
import dev.ktblog.api.dto.CreatedPostResponse
import dev.ktblog.api.dto.PageQuery
import dev.ktblog.api.dto.SavePostDraftRequest
import dev.ktblog.api.dto.SavedDraftResponse
import dev.ktblog.api.service.PostDraftService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import jakarta.validation.Valid
import org.springdoc.core.annotations.ParameterObject
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/admin/posts", produces = [MediaType.APPLICATION_JSON_VALUE])
class AdminPostController(
    private val postDraftService: PostDraftService,
) {
    @GetMapping
    @Operation(operationId = "listAdminPosts")
    fun list(
        @Valid @ParameterObject query: PageQuery,
    ): AdminPostPage = postDraftService.list(query.pageNumber(), query.pageSize())

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(operationId = "createPost")
    fun create(
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): CreatedPostResponse = postDraftService.create(signedIn.userId)

    @GetMapping("/{id}")
    @Operation(operationId = "getAdminPost")
    fun get(
        @PathVariable id: Long,
    ): AdminPostResponse = postDraftService.get(id)

    @PutMapping("/{id}/draft")
    @Operation(operationId = "updatePostDraft")
    fun update(
        @PathVariable id: Long,
        @RequestHeader(LOCK_HEADER) token: UUID,
        @Valid @RequestBody request: SavePostDraftRequest,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): SavedDraftResponse = postDraftService.save(id, token, request, signedIn.userId)
}
