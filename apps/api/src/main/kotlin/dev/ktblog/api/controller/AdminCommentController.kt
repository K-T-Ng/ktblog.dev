package dev.ktblog.api.controller

import dev.ktblog.api.dto.AdminCommentPage
import dev.ktblog.api.dto.PageQuery
import dev.ktblog.api.service.AdminCommentService
import io.swagger.v3.oas.annotations.Operation
import jakarta.validation.Valid
import org.springdoc.core.annotations.ParameterObject
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/admin/comments", produces = [MediaType.APPLICATION_JSON_VALUE])
class AdminCommentController(
    private val adminCommentService: AdminCommentService,
) {
    @GetMapping
    @Operation(operationId = "listAdminComments")
    fun list(
        @Valid @ParameterObject query: PageQuery,
    ): AdminCommentPage = adminCommentService.list(query.pageNumber(), query.pageSize())
}
