package dev.ktblog.api.controller

import dev.ktblog.api.dto.CommentSettingsResponse
import dev.ktblog.api.dto.UpdateCommentSettingsRequest
import dev.ktblog.api.service.CommentSettingsService
import io.swagger.v3.oas.annotations.Operation
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/admin/comment-settings", produces = [MediaType.APPLICATION_JSON_VALUE])
class AdminCommentSettingsController(
    private val commentSettingsService: CommentSettingsService,
) {
    @GetMapping
    @Operation(operationId = "getCommentSettings")
    fun get(): CommentSettingsResponse = commentSettingsService.get()

    @PutMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "updateCommentSettings")
    fun update(
        @RequestBody request: UpdateCommentSettingsRequest,
    ) = commentSettingsService.update(request.paused)
}
