package dev.ktblog.api.security

import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.security.web.csrf.CsrfToken
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler
import org.springframework.security.web.csrf.CsrfTokenRequestHandler
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler
import java.util.function.Supplier

/**
 * Single-page-app handler from the Spring Security reference: the token is BREACH-protected when rendered
 * through the request attribute, but the raw cookie value sent in the header is accepted. For that reason
 * `GET /api/auth/csrf` deliberately returns the raw token, not the masked one.
 */
class SpaCsrfTokenRequestHandler : CsrfTokenRequestHandler {
    private val plain = CsrfTokenRequestAttributeHandler()
    private val xor = XorCsrfTokenRequestAttributeHandler()

    override fun handle(
        request: HttpServletRequest,
        response: HttpServletResponse,
        csrfToken: Supplier<CsrfToken>,
    ) {
        xor.handle(request, response, csrfToken)
    }

    override fun resolveCsrfTokenValue(
        request: HttpServletRequest,
        csrfToken: CsrfToken,
    ): String? =
        if (request.getHeader(csrfToken.headerName).isNullOrEmpty()) {
            xor.resolveCsrfTokenValue(request, csrfToken)
        } else {
            plain.resolveCsrfTokenValue(request, csrfToken)
        }
}
