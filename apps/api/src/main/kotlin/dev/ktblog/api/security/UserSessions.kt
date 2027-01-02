package dev.ktblog.api.security

import jakarta.servlet.http.HttpSession
import org.slf4j.LoggerFactory
import org.springframework.dao.DataAccessException
import org.springframework.session.FindByIndexNameSessionRepository
import org.springframework.session.Session
import org.springframework.stereotype.Component
import org.springframework.transaction.TransactionException

/** The stored sessions of a user, on all their devices. */
@Component
class UserSessions(
    private val sessionRepository: FindByIndexNameSessionRepository<out Session>,
) {
    private val log = LoggerFactory.getLogger(UserSessions::class.java)

    /**
     * Ends [current], the session of this request, so that it is not saved again and its cookie is expired, and then
     * all others. A failure is only logged: a session whose user no longer exists counts as signed out anyway.
     */
    fun endAll(
        userId: Long,
        current: HttpSession?,
    ) {
        logFailure(userId) { current?.invalidate() }
        logFailure(userId) {
            sessionRepository.findByPrincipalName(userId.toString()).keys.forEach(sessionRepository::deleteById)
        }
    }

    private fun logFailure(
        userId: Long,
        end: () -> Unit,
    ) {
        try {
            end()
        } catch (exception: DataAccessException) {
            warn(userId, exception)
        } catch (exception: TransactionException) {
            warn(userId, exception)
        }
    }

    private fun warn(
        userId: Long,
        exception: RuntimeException,
    ) {
        // Only the class: messages may quote session ids.
        log
            .atWarn()
            .addKeyValue("user.id", userId)
            .log("Could not end the sessions of a user: {}", exception.javaClass.simpleName)
    }
}
