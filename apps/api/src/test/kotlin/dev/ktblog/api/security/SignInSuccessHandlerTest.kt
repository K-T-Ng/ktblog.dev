package dev.ktblog.api.security

import dev.ktblog.api.service.Provider
import dev.ktblog.api.service.SignInService
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.security.core.authority.AuthorityUtils
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken
import org.springframework.security.oauth2.core.user.DefaultOAuth2User
import org.springframework.security.web.context.HttpSessionSecurityContextRepository
import kotlin.test.assertEquals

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
}
