package dev.ktblog.api.security

import jakarta.servlet.http.HttpSession
import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.mockito.Mockito.verify
import org.mockito.Mockito.`when`
import org.springframework.dao.DataAccessResourceFailureException
import org.springframework.session.FindByIndexNameSessionRepository
import org.springframework.session.Session
import org.springframework.transaction.CannotCreateTransactionException

/** The user is already deleted when their sessions are ended, so a failing store must not fail the caller. */
class UserSessionsTest {
    @Suppress("UNCHECKED_CAST")
    private val repository =
        mock(FindByIndexNameSessionRepository::class.java) as FindByIndexNameSessionRepository<Session>

    @Test
    fun `a session store that fails does not fail the caller`() =
        assertFailureStaysInside(DataAccessResourceFailureException("down"))

    /** Without a database connection the store cannot even begin its transaction. */
    @Test
    fun `a session store without a database connection does not fail the caller`() =
        assertFailureStaysInside(CannotCreateTransactionException("down"))

    private fun assertFailureStaysInside(failure: RuntimeException) {
        `when`(repository.findByPrincipalName("7")).thenThrow(failure)

        UserSessions(repository).endAll(7, current = null)
    }

    @Test
    fun `the other sessions end even when ending the current one fails`() {
        val current = mock(HttpSession::class.java)
        `when`(current.invalidate()).thenThrow(CannotCreateTransactionException("down"))
        `when`(repository.findByPrincipalName("7")).thenReturn(mapOf("laptop" to mock(Session::class.java)))

        UserSessions(repository).endAll(7, current)

        verify(repository).deleteById("laptop")
    }
}
