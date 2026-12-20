package dev.ktblog.api.security

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.test.context.TestConfiguration
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.HttpHeaders
import org.springframework.http.MediaType
import org.springframework.security.test.context.support.WithMockUser
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RestController

@SpringBootTest
@AutoConfigureMockMvc
@Import(SecurityRulesTest.ProbeEndpoints::class)
class SecurityRulesTest(
    @Autowired private val mvc: MockMvcTester,
) {
    @TestConfiguration(proxyBeanMethods = false)
    @RestController
    class ProbeEndpoints {
        @GetMapping("/api/admin/probe")
        fun admin(): String = System.getProperty("probe.body", "ok")

        @GetMapping("/api/probe")
        fun protectedProbe(): String = System.getProperty("probe.body", "ok")

        @PostMapping("/api/probe")
        fun protectedWrite(): String = System.getProperty("probe.body", "ok")
    }

    @Test
    fun `public read endpoints need no session`() {
        assertThat(mvc.get().uri("/api/health")).hasStatusOk()
        assertThat(mvc.get().uri("/api/posts")).hasStatusOk()
        assertThat(mvc.get().uri("/api/projects")).hasStatusOk()
    }

    @Test
    fun `an unauthenticated request to a protected path is 401 Problem Details without WWW-Authenticate`() {
        val response = mvc.get().uri("/api/probe").accept(MediaType.APPLICATION_JSON)

        assertThat(response).hasStatus(401)
        assertThat(response).hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.status").isEqualTo(401)
        assertThat(response).bodyJson().extractingPath("$.title").isEqualTo("Unauthorized")
        assertThat(response).bodyJson().extractingPath("$.instance").isEqualTo("/api/probe")
        assertThat(response).headers().doesNotContainHeader(HttpHeaders.WWW_AUTHENTICATE)
    }

    @Test
    fun `an unknown path is 401 for an anonymous caller`() {
        assertThat(mvc.get().uri("/api/does-not-exist")).hasStatus(401)
    }

    @Test
    @WithMockUser(roles = ["USER"])
    fun `a signed-in user without ADMIN gets 403 Problem Details on an admin path`() {
        val response = mvc.get().uri("/api/admin/probe")

        assertThat(response).hasStatus(403)
        assertThat(response).hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.status").isEqualTo(403)
        assertThat(response).headers().doesNotContainHeader(HttpHeaders.WWW_AUTHENTICATE)
    }

    @Test
    @WithMockUser(roles = ["ADMIN"])
    fun `an admin can reach an admin path`() {
        assertThat(mvc.get().uri("/api/admin/probe")).hasStatusOk()
    }

    @Test
    @WithMockUser(roles = ["USER"])
    fun `a signed-in user can reach a protected path`() {
        assertThat(mvc.get().uri("/api/probe")).hasStatusOk()
    }

    @Test
    @WithMockUser(roles = ["USER"])
    fun `a state-changing request without a CSRF token is 403 Invalid CSRF token`() {
        val response = mvc.post().uri("/api/probe")

        assertThat(response).hasStatus(403)
        assertThat(response).hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
        assertThat(response).bodyJson().extractingPath("$.detail").isEqualTo("Invalid CSRF token")
        assertThat(response).bodyJson().extractingPath("$.instance").isEqualTo("/api/probe")
    }
}
