package dev.ktblog.api.controller

import dev.ktblog.api.dto.PageQuery
import dev.ktblog.api.dto.ProjectPage
import dev.ktblog.api.service.ProjectService
import io.swagger.v3.oas.annotations.Operation
import jakarta.validation.Valid
import org.springdoc.core.annotations.ParameterObject
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/projects", produces = [MediaType.APPLICATION_JSON_VALUE])
class ProjectController(
    private val projectService: ProjectService,
) {
    @GetMapping
    @Operation(operationId = "listProjects")
    fun list(
        @Valid @ParameterObject query: PageQuery,
    ): ProjectPage = projectService.list(query.pageNumber(), query.pageSize())
}
