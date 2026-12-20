package dev.ktblog.api.security

import dev.ktblog.api.service.Provider
import dev.ktblog.api.service.ReturnPath
import dev.ktblog.api.service.SignInService
import dev.ktblog.api.service.SignedInUser
import dev.ktblog.api.service.observeTaggedOperation
import io.micrometer.observation.ObservationRegistry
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

/** Turns the provider's login into a [SignedInUser] session and sends the reader back to the return path. */
class SignInSuccessHandler(
    private val signInService: SignInService,
    private val securityContextRepository: SecurityContextRepository,
) : AuthenticationSuccessHandler {
    private val redirects: RedirectStrategy = DefaultRedirectStrategy()

    override fun onAuthenticationSuccess(
        request: HttpServletRequest,
        response: HttpServletResponse,
        authentication: Authentication,
    ) {
        val token = authentication as OAuth2AuthenticationToken
        val provider =
            requireNotNull(Provider.fromRegistrationId(token.authorizedClientRegistrationId)) { "Unknown provider" }
        val signedIn = signInService.signIn(provider, (token.principal as OAuth2User).attributes)

        val authorities =
            buildList {
                add(SimpleGrantedAuthority("ROLE_USER"))
                if (signedIn.admin) add(SimpleGrantedAuthority("ROLE_ADMIN"))
            }
        val context = SecurityContextHolder.createEmptyContext()
        context.authentication = UsernamePasswordAuthenticationToken.authenticated(signedIn, null, authorities)
        SecurityContextHolder.setContext(context)
        securityContextRepository.saveContext(context, request, response)

        redirects.sendRedirect(request, response, takeReturnPath(request))
    }
}

/** `access_denied` becomes `/login?error=cancelled`, every other failure `/login?error=failed`. */
class SignInFailureHandler(
    private val observationRegistry: ObservationRegistry,
) : AuthenticationFailureHandler {
    private val log = LoggerFactory.getLogger(SignInFailureHandler::class.java)
    private val redirects: RedirectStrategy = DefaultRedirectStrategy()

    override fun onAuthenticationFailure(
        request: HttpServletRequest,
        response: HttpServletResponse,
        exception: AuthenticationException,
    ) {
        val cancelled = (exception as? OAuth2AuthenticationException)?.error?.errorCode == "access_denied"
        val outcome = if (cancelled) "cancelled" else "failed"
        log.warn(
            "Sign-in {}: {} {}",
            outcome,
            exception.javaClass.simpleName,
            (exception as? OAuth2AuthenticationException)?.error?.errorCode,
        )
        val provider =
            Provider.fromRegistrationId(request.requestURI.substringAfterLast('/'))?.registrationId ?: "unknown"
        observationRegistry.observeTaggedOperation("auth.login") {
            it.lowCardinalityKeyValue("provider", provider)
            it.lowCardinalityKeyValue("outcome", outcome)
        }
        val target =
            UriComponentsBuilder
                .fromPath("/login")
                .queryParam("error", outcome)
                .queryParam("next", takeReturnPath(request))
                .encode()
                .build()
                .toUriString()
        redirects.sendRedirect(request, response, target)
    }
}

private fun takeReturnPath(request: HttpServletRequest): String {
    val session = request.getSession(false)
    val stored = session?.getAttribute(ReturnPathFilter.SESSION_ATTRIBUTE) as? String
    session?.removeAttribute(ReturnPathFilter.SESSION_ATTRIBUTE)
    return ReturnPath.of(stored).value
}
