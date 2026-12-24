package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.AdminProjectPage
import dev.ktblog.api.dto.AdminProjectResponse
import dev.ktblog.api.dto.CreatedProjectResponse
import dev.ktblog.api.dto.PageQuery
import dev.ktblog.api.dto.SaveProjectDraftRequest
import dev.ktblog.api.dto.SavedDraftResponse
import dev.ktblog.api.dto.UpdateProjectPositionRequest
import dev.ktblog.api.service.ProjectDraftService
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
@RequestMapping("/api/admin/projects", produces = [MediaType.APPLICATION_JSON_VALUE])
class AdminProjectController(
    private val projectDraftService: ProjectDraftService,
) {
    @GetMapping
    @Operation(operationId = "listAdminProjects")
    fun list(
        @Valid @ParameterObject query: PageQuery,
    ): AdminProjectPage = projectDraftService.list(query.pageNumber(), query.pageSize())

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(operationId = "createProject")
    fun create(
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): CreatedProjectResponse = projectDraftService.create(signedIn.userId)

    @GetMapping("/{id}")
    @Operation(operationId = "getAdminProject")
    fun get(
        @PathVariable id: Long,
    ): AdminProjectResponse = projectDraftService.get(id)

    @PutMapping("/{id}/draft")
    @Operation(operationId = "updateProjectDraft")
    fun update(
        @PathVariable id: Long,
        @RequestHeader(LOCK_HEADER) token: UUID,
        @Valid @RequestBody request: SaveProjectDraftRequest,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): SavedDraftResponse = projectDraftService.save(id, token, request, signedIn.userId)

    @PutMapping("/{id}/position")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "updateProjectPosition")
    fun move(
        @PathVariable id: Long,
        @RequestBody request: UpdateProjectPositionRequest,
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ) = projectDraftService.move(id, request.direction, signedIn.userId)
}
