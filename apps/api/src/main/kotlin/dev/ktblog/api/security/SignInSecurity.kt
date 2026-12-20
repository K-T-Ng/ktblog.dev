package dev.ktblog.api.security

import dev.ktblog.api.service.SignInService
import io.micrometer.observation.ObservationRegistry
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository
import org.springframework.security.oauth2.client.web.DefaultOAuth2AuthorizationRequestResolver
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestCustomizers
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestRedirectFilter
import org.springframework.security.web.context.HttpSessionSecurityContextRepository
import org.springframework.stereotype.Component
import org.springframework.web.servlet.HandlerExceptionResolver

/** Wires the GitHub and Google sign-in (Authorization Code + PKCE) into the security filter chain. */
@Component
class SignInSecurity(
    private val clientRegistrations: ClientRegistrationRepository,
    @Qualifier("handlerExceptionResolver") private val exceptionResolver: HandlerExceptionResolver,
    private val signInService: SignInService,
    private val observationRegistry: ObservationRegistry,
) : AbstractHttpConfigurer<SignInSecurity, HttpSecurity>() {
    override fun init(http: HttpSecurity) {
        val pkceResolver =
            DefaultOAuth2AuthorizationRequestResolver(clientRegistrations, "/api/auth/login").apply {
                setAuthorizationRequestCustomizer(OAuth2AuthorizationRequestCustomizers.withPkce())
            }
        http
            .oauth2Login {
                it
                    .authorizationEndpoint { endpoint ->
                        endpoint.baseUri("/api/auth/login")
                        endpoint.authorizationRequestResolver(pkceResolver)
                    }.redirectionEndpoint { endpoint -> endpoint.baseUri("/api/auth/callback/*") }
                    .successHandler(SignInSuccessHandler(signInService, HttpSessionSecurityContextRepository()))
                    .failureHandler(SignInFailureHandler(observationRegistry))
            }.addFilterBefore(ReturnPathFilter(exceptionResolver), OAuth2AuthorizationRequestRedirectFilter::class.java)
    }
}
