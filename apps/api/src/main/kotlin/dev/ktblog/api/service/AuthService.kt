package dev.ktblog.api.service

import io.micrometer.observation.ObservationRegistry
import jakarta.servlet.http.HttpSession
import org.springframework.stereotype.Service

@Service
class AuthService(
    private val observationRegistry: ObservationRegistry,
) {
    /** Ends the caller's session if there is one; calling it without a session is not an error. */
    fun logout(session: HttpSession?) {
        observationRegistry.observeTaggedOperation("auth.logout") { observation ->
            observation.lowCardinalityKeyValue("outcome", if (session == null) "no_session" else "success")
            session?.invalidate()
        }
    }
}
