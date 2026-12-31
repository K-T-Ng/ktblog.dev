package dev.ktblog.api.security

import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignInFailure
import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.service.ReturnPath
import dev.ktblog.api.service.SignInService
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.slf4j.LoggerFactory
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.Authentication
import org.springframework.security.core.AuthenticationException
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken
import org.springframework.security.oauth2.core.OAuth2AuthenticationException
import org.springframework.security.oauth2.core.user.OAuth2User
import org.springframework.security.web.DefaultRedirectStrategy
import org.springframework.security.web.RedirectStrategy
import org.springframework.security.web.authentication.AuthenticationFailureHandler
import org.springframework.security.web.authentication.AuthenticationSuccessHandler
import org.springframework.security.web.context.SecurityContextRepository
import org.springframework.web.util.UriComponentsBuilder
import java.time.Duration

/** Turns the provider's login into a [SignedInUser] session and sends the reader back to the return path. */
class SignInSuccessHandler(
    private val signInService: SignInService,
    private val securityContextRepository: SecurityContextRepository,
) : AuthenticationSuccessHandler {
    private val log = LoggerFactory.getLogger(SignInSuccessHandler::class.java)

    override fun onAuthenticationSuccess(
        request: HttpServletRequest,
        response: HttpServletResponse,
        authentication: Authentication,
    ) {
        val token = authentication as OAuth2AuthenticationToken
        val provider =
            requireNotNull(Provider.fromRegistrationId(token.authorizedClientRegistrationId)) { "Unknown provider" }
        val signedIn =
            try {
                signInService.signIn(provider, (token.principal as OAuth2User).attributes)
            } catch (
                @Suppress("TooGenericExceptionCaught") exception: RuntimeException,
            ) {
                // signIn has already recorded the failed outcome.
                log.warn("Sign-in failed: {}", exception.javaClass.simpleName)
                // The OAuth2 filter already saved the provider's authentication, with profile data. Replace it before
                // the redirect, which saves the session.
                SecurityContextHolder.clearContext()
                securityContextRepository.saveContext(SecurityContextHolder.createEmptyContext(), request, response)
                redirectToLogin(request, response, SignInFailure.FAILED)
                // The session may still have a signed-in timeout from an earlier sign-in.
                request.getSession(false)?.invalidate()
                return
            }

        val authorities =
            buildList {
                add(SimpleGrantedAuthority("ROLE_USER"))
                if (signedIn.admin) add(SimpleGrantedAuthority("ROLE_ADMIN"))
            }
        val context = SecurityContextHolder.createEmptyContext()
        context.authentication = UsernamePasswordAuthenticationToken.authenticated(signedIn, null, authorities)
        SecurityContextHolder.setContext(context)
        securityContextRepository.saveContext(context, request, response)
        request.session.maxInactiveInterval = Duration.ofDays(SIGNED_IN_IDLE_DAYS).toSeconds().toInt()

        REDIRECTS.sendRedirect(request, response, takeReturnPath(request))
    }
}

/** `access_denied` becomes `/login?error=cancelled`, every other failure `/login?error=failed`. */
class SignInFailureHandler(
    private val signInService: SignInService,
) : AuthenticationFailureHandler {
    private val log = LoggerFactory.getLogger(SignInFailureHandler::class.java)

    override fun onAuthenticationFailure(
        request: HttpServletRequest,
        response: HttpServletResponse,
        exception: AuthenticationException,
    ) {
        val errorCode = (exception as? OAuth2AuthenticationException)?.error?.errorCode
        val failure = if (errorCode == "access_denied") SignInFailure.CANCELLED else SignInFailure.FAILED
        log.warn("Sign-in {}: {} {}", failure.outcome, exception.javaClass.simpleName, errorCode)
        val provider = Provider.fromRegistrationId(request.requestURI.substringAfter("${AuthPaths.CALLBACK_BASE}/"))
        signInService.recordFailure(provider, failure)
        redirectToLogin(request, response, failure)
    }
}

private const val SIGNED_IN_IDLE_DAYS = 30L

private val REDIRECTS: RedirectStrategy = DefaultRedirectStrategy()

private fun redirectToLogin(
    request: HttpServletRequest,
    response: HttpServletResponse,
    failure: SignInFailure,
) {
    val target =
        UriComponentsBuilder
            .fromPath("/login")
            .queryParam("error", failure.outcome)
            .queryParam("next", takeReturnPath(request))
            .encode()
            .build()
            .toUriString()
    REDIRECTS.sendRedirect(request, response, target)
}

private fun takeReturnPath(request: HttpServletRequest): String {
    val session = request.getSession(false)
    val stored = session?.getAttribute(ReturnPathFilter.SESSION_ATTRIBUTE) as? String
    session?.removeAttribute(ReturnPathFilter.SESSION_ATTRIBUTE)
    return ReturnPath.of(stored).value
}
