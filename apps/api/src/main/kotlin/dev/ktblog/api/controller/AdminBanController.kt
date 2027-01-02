package dev.ktblog.api.controller

import dev.ktblog.api.dto.BanPage
import dev.ktblog.api.dto.CreateBanRequest
import dev.ktblog.api.dto.PageQuery
import dev.ktblog.api.service.BanService
import io.swagger.v3.oas.annotations.Operation
import jakarta.validation.Valid
import org.springdoc.core.annotations.ParameterObject
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/admin/bans", produces = [MediaType.APPLICATION_JSON_VALUE])
class AdminBanController(
    private val banService: BanService,
) {
    @GetMapping
    @Operation(operationId = "listBans")
    fun list(
        @Valid @ParameterObject query: PageQuery,
    ): BanPage = banService.list(query.pageNumber(), query.pageSize())

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(operationId = "createBan")
    fun create(
        @RequestBody request: CreateBanRequest,
    ) = banService.ban(request.userId, request.deleteContent)

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "deleteBan")
    fun delete(
        @PathVariable id: Long,
    ) = banService.lift(id)
}
