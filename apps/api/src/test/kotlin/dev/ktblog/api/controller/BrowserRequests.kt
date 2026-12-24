package dev.ktblog.api.controller

import com.jayway.jsonpath.JsonPath
import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignedInUser
import jakarta.servlet.http.Cookie
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult

val ADMIN = signedIn(admin = true)

fun signedIn(admin: Boolean) =
    UsernamePasswordAuthenticationToken(
        SignedInUser(userId = 99, provider = Provider.GITHUB, admin = admin),
        null,
        listOf(SimpleGrantedAuthority(if (admin) "ROLE_ADMIN" else "ROLE_USER")),
    )

/** The real browser flow: token from `GET /api/auth/csrf`, sent back as cookie and `X-XSRF-TOKEN` header. */
fun MockMvcTester.send(
    method: HttpMethod,
    uri: String,
    body: String? = null,
    lockToken: String? = null,
    user: UsernamePasswordAuthenticationToken? = ADMIN,
): MvcTestResult {
    val csrf =
        get()
            .uri("/api/auth/csrf")
            .exchange()
            .response
    val cookie = csrf.getHeaders(HttpHeaders.SET_COOKIE).single { it.startsWith("XSRF-TOKEN=") }
    val request =
        method(method)
            .uri(uri)
            .cookie(Cookie("XSRF-TOKEN", cookie.substringAfter("=").substringBefore(";")))
            .header("X-XSRF-TOKEN", JsonPath.read<String>(csrf.contentAsString, "$.token"))
    user?.let { request.with(authentication(it)) }
    lockToken?.let { request.header("X-Edit-Lock", it) }
    body?.let { request.contentType(MediaType.APPLICATION_JSON).content(it) }
    return request.exchange()
}
