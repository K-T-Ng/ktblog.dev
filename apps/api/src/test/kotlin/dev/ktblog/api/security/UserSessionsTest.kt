package dev.ktblog.api.security

import org.junit.jupiter.api.Test
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.springframework.dao.DataAccessResourceFailureException
import org.springframework.session.FindByIndexNameSessionRepository
import org.springframework.session.Session

class UserSessionsTest {
    /** The user is already deleted then, so the deletion must not be reported as failed. */
    @Test
    fun `a session store that fails does not fail the caller`() {
        @Suppress("UNCHECKED_CAST")
        val repository =
            mock(FindByIndexNameSessionRepository::class.java) as FindByIndexNameSessionRepository<Session>
        `when`(repository.findByPrincipalName("7")).thenThrow(DataAccessResourceFailureException("down"))

        UserSessions(repository).endAll(7)
    }
}
