package dev.ktblog.api.security

import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ProblemDetail
import org.springframework.security.access.AccessDeniedException
import org.springframework.security.core.AuthenticationException
import org.springframework.security.web.AuthenticationEntryPoint
import org.springframework.security.web.access.AccessDeniedHandler
import org.springframework.security.web.csrf.CsrfException
import tools.jackson.databind.json.JsonMapper
import java.net.URI

/**
 * Renders 401 and 403 as RFC 9457 Problem Details, like `ProblemDetailsAdvice`.
 * Never redirects and never sets `WWW-Authenticate`.
 */
class ProblemDetailsSecurityHandlers(
    private val jsonMapper: JsonMapper,
) : AuthenticationEntryPoint,
    AccessDeniedHandler {
    override fun commence(
        request: HttpServletRequest,
        response: HttpServletResponse,
        authException: AuthenticationException,
    ) = write(request, response, HttpStatus.UNAUTHORIZED, "Authentication required")

    override fun handle(
        request: HttpServletRequest,
        response: HttpServletResponse,
        accessDeniedException: AccessDeniedException,
    ) = write(
        request,
        response,
        HttpStatus.FORBIDDEN,
        if (accessDeniedException is CsrfException) "Invalid CSRF token" else "Access denied",
    )

    private fun write(
        request: HttpServletRequest,
        response: HttpServletResponse,
        status: HttpStatus,
        detail: String,
    ) {
        response.status = status.value()
        response.contentType = MediaType.APPLICATION_PROBLEM_JSON_VALUE
        val problem = ProblemDetail.forStatusAndDetail(status, detail)
        problem.instance = URI.create(request.requestURI)
        response.writer.write(jsonMapper.writeValueAsString(problem))
    }
}
