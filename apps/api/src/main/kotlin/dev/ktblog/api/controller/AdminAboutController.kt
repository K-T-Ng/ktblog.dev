package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.AdminAboutResponse
import dev.ktblog.api.dto.SaveAboutDraftRequest
import dev.ktblog.api.dto.SavedDraftResponse
import dev.ktblog.api.service.AboutDraftService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import jakarta.validation.Valid
import org.springframework.http.MediaType
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/admin/about", produces = [MediaType.APPLICATION_JSON_VALUE])
class AdminAboutController(
    private val aboutDraftService: AboutDraftService,
) {
    @GetMapping
    @Operation(operationId = "getAdminAbout")
    fun get(): AdminAboutResponse = aboutDraftService.get()

    @PutMapping("/draft")
    @Operation(operationId = "updateAboutDraft")
    fun update(
        @RequestHeader(LOCK_HEADER) token: UUID,
        @Valid @RequestBody request: SaveAboutDraftRequest,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): SavedDraftResponse = aboutDraftService.save(token, request, signedIn.userId)
}
