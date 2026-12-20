package dev.ktblog.api.security

import dev.ktblog.api.exception.ProviderNotFoundException
import dev.ktblog.api.service.Provider
import dev.ktblog.api.service.ReturnPath
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.web.filter.OncePerRequestFilter
import org.springframework.web.servlet.HandlerExceptionResolver

/**
 * Guards `/api/auth/login/{provider}`: an unknown provider is a 404 Problem Details, and for a known one the
 * validated `next` parameter is remembered in the session before the reader is sent to the provider.
 */
class ReturnPathFilter(
    private val exceptionResolver: HandlerExceptionResolver,
) : OncePerRequestFilter() {
    override fun shouldNotFilter(request: HttpServletRequest): Boolean =
        request.method != "GET" || !request.requestURI.startsWith(LOGIN_PREFIX)

    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        filterChain: FilterChain,
    ) {
        val registrationId = request.requestURI.removePrefix(LOGIN_PREFIX)
        if (Provider.fromRegistrationId(registrationId) == null) {
            exceptionResolver.resolveException(request, response, null, ProviderNotFoundException(registrationId))
            return
        }
        request.getSession(true).setAttribute(SESSION_ATTRIBUTE, ReturnPath.of(request.getParameter("next")).value)
        filterChain.doFilter(request, response)
    }

    companion object {
        const val SESSION_ATTRIBUTE = "returnPath"
        const val LOGIN_PREFIX = "${AuthPaths.LOGIN_BASE}/"
    }
}
