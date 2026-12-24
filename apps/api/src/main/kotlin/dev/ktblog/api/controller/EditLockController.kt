package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.CreateEditLockRequest
import dev.ktblog.api.dto.EditLockResponse
import dev.ktblog.api.service.EditLockService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.DeleteMapping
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
@RequestMapping("/api/admin/content/{id}/lock")
class EditLockController(
    private val editLockService: EditLockService,
) {
    @PostMapping(produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "createEditLock")
    fun create(
        @PathVariable id: Long,
        @RequestBody request: CreateEditLockRequest,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): EditLockResponse = editLockService.acquire(id, request.takeOver, signedIn.userId)

    @PutMapping(produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "updateEditLock")
    fun update(
        @PathVariable id: Long,
        @RequestHeader(LOCK_HEADER) token: UUID,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): EditLockResponse = editLockService.renew(id, token, signedIn.userId)

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "deleteEditLock")
    fun delete(
        @PathVariable id: Long,
        @RequestHeader(LOCK_HEADER) token: UUID,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ) = editLockService.release(id, token, signedIn.userId)

    private companion object {
        /** A header keeps the token out of URLs, and so out of traces. */
        const val LOCK_HEADER = "X-Edit-Lock"
    }
}
