package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.ContentStateResponse
import dev.ktblog.api.dto.PublishContentRequest
import dev.ktblog.api.dto.SavedDraftResponse
import dev.ktblog.api.service.ContentLifecycleService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/admin/content/{id}")
class ContentLifecycleController(
    private val contentLifecycleService: ContentLifecycleService,
) {
    @PostMapping("/publish", produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "publishContent")
    fun publish(
        @PathVariable id: Long,
        @RequestHeader(LOCK_HEADER) token: UUID,
        @RequestBody request: PublishContentRequest,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): ContentStateResponse = contentLifecycleService.publish(id, token, request.revision, signedIn.userId)

    @PostMapping("/unpublish", produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "unpublishContent")
    fun unpublish(
        @PathVariable id: Long,
        @RequestHeader(LOCK_HEADER) token: UUID,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): ContentStateResponse = contentLifecycleService.unpublish(id, token, signedIn.userId)

    @PostMapping("/discard", produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "discardContentChanges")
    fun discard(
        @PathVariable id: Long,
        @RequestHeader(LOCK_HEADER) token: UUID,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): SavedDraftResponse = contentLifecycleService.discard(id, token, signedIn.userId)

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "deleteContent")
    fun delete(
        @PathVariable id: Long,
        @RequestHeader(LOCK_HEADER) token: UUID,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ) = contentLifecycleService.delete(id, token, signedIn.userId)
}
