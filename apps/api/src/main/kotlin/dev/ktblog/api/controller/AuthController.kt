package dev.ktblog.api.controller

import dev.ktblog.api.dto.CsrfTokenResponse
import dev.ktblog.api.service.AuthService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import jakarta.servlet.http.HttpServletRequest
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.security.web.csrf.CsrfToken
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/auth")
class AuthController(
    private val authService: AuthService,
) {
    @GetMapping("/csrf", produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "getCsrfToken")
    fun csrf(
        @Parameter(hidden = true) token: CsrfToken,
    ): CsrfTokenResponse = CsrfTokenResponse(token.headerName, token.token)

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "deleteSession")
    fun logout(request: HttpServletRequest) = authService.logout(request.getSession(false))
}
