package dev.ktblog.api.testsupport

import jakarta.servlet.http.Cookie
import org.springframework.session.Session
import org.springframework.session.SessionRepository
import java.util.Base64

/** The session store, typed so that a test can create, save and find sessions. */
@Suppress("UNCHECKED_CAST")
fun SessionRepository<*>.asSessionStore(): SessionRepository<Session> = this as SessionRepository<Session>

/** The `SESSION` cookie a browser holds for the stored session [sessionId]. */
fun sessionCookie(sessionId: String) = Cookie("SESSION", Base64.getEncoder().encodeToString(sessionId.toByteArray()))
