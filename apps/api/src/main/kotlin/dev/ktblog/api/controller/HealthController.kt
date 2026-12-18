package dev.ktblog.api.controller

import dev.ktblog.api.dto.HealthResponse
import dev.ktblog.api.service.HealthService
import io.swagger.v3.oas.annotations.Operation
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/health")
class HealthController(
    private val healthService: HealthService,
) {
    @GetMapping(produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "getHealth")
    fun health(): HealthResponse {
        val report = healthService.check()
        return HealthResponse(report.status, report.databaseReachable)
    }
}
