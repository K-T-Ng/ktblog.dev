package dev.ktblog.api.testsupport

import com.jayway.jsonpath.JsonPath
import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignedInUser
import jakarta.servlet.http.Cookie
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.MediaType
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.Authentication
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication
import org.springframework.test.web.servlet.assertj.MockMvcTester
import org.springframework.test.web.servlet.assertj.MvcTestResult

val ADMIN = signedIn(admin = true)

fun signedIn(
    admin: Boolean,
    userId: Long = 99,
) = UsernamePasswordAuthenticationToken(
    SignedInUser(userId = userId, provider = Provider.GITHUB, admin = admin),
    null,
    listOf(SimpleGrantedAuthority(if (admin) "ROLE_ADMIN" else "ROLE_USER")),
)

/** A fresh token from `GET /api/auth/csrf`, in the cookie and the body of the response. */
fun MockMvcTester.fetchCsrf(vararg cookies: Cookie): MockHttpServletResponse {
    val request = get().uri("/api/auth/csrf")
    if (cookies.isNotEmpty()) request.cookie(*cookies)
    return request.exchange().response
}

fun MockHttpServletResponse.csrfCookie(): Cookie {
    val header = getHeaders(HttpHeaders.SET_COOKIE).single { it.startsWith("XSRF-TOKEN=") }
    return Cookie("XSRF-TOKEN", header.substringAfter("=").substringBefore(";"))
}

fun MockHttpServletResponse.csrfToken(): String = JsonPath.read(contentAsString, "$.token")

/** The real browser flow: token from `GET /api/auth/csrf`, sent back as cookie and `X-XSRF-TOKEN` header. */
fun MockMvcTester.send(
    method: HttpMethod,
    uri: String,
    body: String? = null,
    lockToken: String? = null,
    user: Authentication? = ADMIN,
): MvcTestResult {
    val csrf = fetchCsrf()
    val request =
        method(method)
            .uri(uri)
            .cookie(csrf.csrfCookie())
            .header("X-XSRF-TOKEN", csrf.csrfToken())
    user?.let { request.with(authentication(it)) }
    lockToken?.let { request.header("X-Edit-Lock", it) }
    body?.let { request.contentType(MediaType.APPLICATION_JSON).content(it) }
    return request.exchange()
}

/** Takes the edit lock of content item [id] as the admin and returns its token. */
fun MockMvcTester.takeLock(
    id: Number,
    takeOver: Boolean = false,
): String = send(HttpMethod.POST, "/api/admin/content/$id/lock", """{"takeOver": $takeOver}""").read("$.token")
