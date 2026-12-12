package dev.ktblog.api.controller

import dev.ktblog.api.service.HealthService
import dev.ktblog.api.service.HealthStatus
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

data class HealthResponse(
    val status: HealthStatus,
    val databaseReachable: Boolean,
)

@RestController
@RequestMapping("/api/health")
class HealthController(
    private val healthService: HealthService,
) {
    @GetMapping(produces = [MediaType.APPLICATION_JSON_VALUE])
    fun health(): HealthResponse {
        val report = healthService.check()
        return HealthResponse(report.status, report.databaseReachable)
    }
}
