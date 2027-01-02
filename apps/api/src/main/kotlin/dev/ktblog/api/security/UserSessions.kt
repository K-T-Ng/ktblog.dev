package dev.ktblog.api.security

import org.slf4j.LoggerFactory
import org.springframework.dao.DataAccessException
import org.springframework.session.FindByIndexNameSessionRepository
import org.springframework.session.Session
import org.springframework.stereotype.Component

/** The stored sessions of a user, on all their devices. */
@Component
class UserSessions(
    private val sessionRepository: FindByIndexNameSessionRepository<out Session>,
) {
    private val log = LoggerFactory.getLogger(UserSessions::class.java)

    /** A failure is only logged: a session whose user no longer exists counts as signed out anyway. */
    fun endAll(userId: Long) {
        try {
            sessionRepository.findByPrincipalName(userId.toString()).keys.forEach(sessionRepository::deleteById)
        } catch (exception: DataAccessException) {
            // Only the class: messages may quote session ids.
            log
                .atWarn()
                .addKeyValue("user.id", userId)
                .log("Could not end the sessions of a user: {}", exception.javaClass.simpleName)
        }
    }
}
