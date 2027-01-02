package dev.ktblog.api.controller

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.CsrfTokenResponse
import dev.ktblog.api.dto.CurrentUserResponse
import dev.ktblog.api.security.UserSessions
import dev.ktblog.api.service.AccountService
import dev.ktblog.api.service.AuthService
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.Parameter
import jakarta.servlet.http.HttpServletRequest
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.security.web.csrf.DeferredCsrfToken
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/auth")
class AuthController(
    private val authService: AuthService,
    private val accountService: AccountService,
    private val userSessions: UserSessions,
) {
    @GetMapping("/me", produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "getCurrentUser")
    fun me(
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
    ): CurrentUserResponse = authService.currentUser(signedIn)

    @DeleteMapping("/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "deleteCurrentUser")
    fun deleteMe(
        @Parameter(hidden = true) @AuthenticationPrincipal signedIn: SignedInUser,
        request: HttpServletRequest,
    ) {
        accountService.delete(signedIn)
        // This request's own session first, so that it is not saved again and its cookie is expired.
        request.getSession(false)?.invalidate()
        userSessions.endAll(signedIn.userId)
    }

    @GetMapping("/csrf", produces = [MediaType.APPLICATION_JSON_VALUE])
    @Operation(operationId = "getCsrfToken")
    fun csrf(request: HttpServletRequest): CsrfTokenResponse {
        // The CsrfToken controller argument is XOR-masked, but the X-XSRF-TOKEN header is compared as a raw value
        // (SpaCsrfTokenRequestHandler), so hand out the raw token, the same value as the XSRF-TOKEN cookie.
        val deferred =
            request.getAttribute(DeferredCsrfToken::class.java.name) as? DeferredCsrfToken
                ?: error("CsrfFilter did not run: no DeferredCsrfToken request attribute")
        val token = deferred.get()
        return CsrfTokenResponse(token.headerName, token.token)
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(operationId = "deleteSession")
    fun logout(request: HttpServletRequest) {
        val session = request.getSession(false)
        authService.logout(hadSession = session != null)
        session?.invalidate()
    }
}
