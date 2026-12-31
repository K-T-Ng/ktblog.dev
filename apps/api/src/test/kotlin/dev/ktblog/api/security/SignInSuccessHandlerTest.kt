package dev.ktblog.api.security

import dev.ktblog.api.domain.Provider
import dev.ktblog.api.service.SignInService
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.security.core.authority.AuthorityUtils
import org.springframework.security.core.context.SecurityContextImpl
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken
import org.springframework.security.oauth2.core.user.DefaultOAuth2User
import org.springframework.security.web.context.HttpSessionSecurityContextRepository
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class SignInSuccessHandlerTest {
    @Test
    fun `a failing sign-in redirects to the login page with error failed and keeps the return path`() {
        val signInService = mock(SignInService::class.java)
        `when`(signInService.signIn(Provider.GITHUB, mapOf("id" to 1))).thenThrow(IllegalStateException("db down"))
        val request = MockHttpServletRequest()
        request.getSession(true)?.setAttribute(ReturnPathFilter.SESSION_ATTRIBUTE, "/posts")
        val response = MockHttpServletResponse()
        val user = DefaultOAuth2User(AuthorityUtils.NO_AUTHORITIES, mapOf("id" to 1), "id")
        val token = OAuth2AuthenticationToken(user, AuthorityUtils.NO_AUTHORITIES, "github")

        SignInSuccessHandler(signInService, HttpSessionSecurityContextRepository())
            .onAuthenticationSuccess(request, response, token)

        assertEquals("/login?error=failed&next=/posts", response.redirectedUrl)
    }

    @Test
    fun `a failing sign-in removes the authentication before the redirect, which saves the session`() {
        val signInService = mock(SignInService::class.java)
        `when`(signInService.signIn(Provider.GITHUB, mapOf("id" to 1))).thenThrow(IllegalStateException("db down"))
        val user = DefaultOAuth2User(AuthorityUtils.NO_AUTHORITIES, mapOf("id" to 1), "id")
        val token = OAuth2AuthenticationToken(user, AuthorityUtils.NO_AUTHORITIES, "github")
        val request = MockHttpServletRequest()
        // As the OAuth2 filter leaves it before it calls the handler.
        request.getSession(true)?.setAttribute(SECURITY_CONTEXT, SecurityContextImpl(token))
        var redirected = false
        var storedAtRedirect: Any? = null
        val response =
            object : MockHttpServletResponse() {
                override fun sendRedirect(url: String) {
                    redirected = true
                    storedAtRedirect = request.getSession(false)?.getAttribute(SECURITY_CONTEXT)
                    super.sendRedirect(url)
                }
            }

        SignInSuccessHandler(signInService, HttpSessionSecurityContextRepository())
            .onAuthenticationSuccess(request, response, token)

        assertTrue(redirected)
        assertNull(storedAtRedirect)
    }

    private companion object {
        const val SECURITY_CONTEXT = HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY
    }
}
