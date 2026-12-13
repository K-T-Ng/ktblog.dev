package dev.ktblog.api.controller

import dev.ktblog.api.dto.ProjectPage
import dev.ktblog.api.service.ProjectService
import io.swagger.v3.oas.annotations.Operation
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController

private const val MAX_PAGE_SIZE = 50

@RestController
@RequestMapping("/api/projects", produces = [MediaType.APPLICATION_JSON_VALUE])
class ProjectController(
    private val projectService: ProjectService,
) {
    @GetMapping
    @Operation(operationId = "listProjects")
    fun list(
        @RequestParam(defaultValue = "0") @Min(0) page: Int,
        @RequestParam(defaultValue = "10") @Min(1) @Max(MAX_PAGE_SIZE.toLong()) size: Int,
    ): ProjectPage = projectService.list(page, size)
}
