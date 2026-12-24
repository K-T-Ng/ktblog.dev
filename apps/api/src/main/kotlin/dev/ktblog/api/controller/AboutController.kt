package dev.ktblog.api.controller

import dev.ktblog.api.dto.AboutResponse
import dev.ktblog.api.service.AboutService
import io.swagger.v3.oas.annotations.Operation
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/about", produces = [MediaType.APPLICATION_JSON_VALUE])
class AboutController(
    private val aboutService: AboutService,
) {
    @GetMapping
    @Operation(operationId = "getAbout")
    fun get(): AboutResponse = aboutService.get()
}
