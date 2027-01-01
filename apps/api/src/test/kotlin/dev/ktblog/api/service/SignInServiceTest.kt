package dev.ktblog.api.service

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignInFailure
import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.repository.UserRepository
import io.micrometer.observation.tck.TestObservationRegistry
import io.micrometer.observation.tck.TestObservationRegistryAssert.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.mockito.Mockito.mock
import org.mockito.Mockito.`when`
import org.slf4j.LoggerFactory
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class SignInServiceTest {
    private val userRepository = mock(UserRepository::class.java)
    private val observations = TestObservationRegistry.create()
    private val service = SignInService(userRepository, AdminAllowlist(setOf("1001", "1002")), observations)

    private val logger = LoggerFactory.getLogger(SignInService::class.java) as Logger
    private val logs = ListAppender<ILoggingEvent>()

    @BeforeEach
    fun captureLogs() {
        logs.start()
        logger.addAppender(logs)
    }

    @AfterEach
    fun releaseLogs() {
        logger.detachAppender(logs)
    }

    @Test
    fun `GitHub sign-in stores name and avatar, and the numeric id as the provider user id`() {
        `when`(
            userRepository.upsert(Provider.GITHUB, "1001", "The Octocat", "https://avatars.example/1001"),
        ).thenReturn(7L)

        val user =
            service.signIn(
                Provider.GITHUB,
                mapOf(
                    "id" to 1001,
                    "login" to "octocat",
                    "name" to "The Octocat",
                    "avatar_url" to "https://avatars.example/1001",
                ),
            )

        assertEquals(SignedInUser(7L, Provider.GITHUB, admin = true), user)
    }

    @Test
    fun `GitHub display name falls back to login when name is missing or blank`() {
        `when`(userRepository.upsert(Provider.GITHUB, "55", "octocat", null)).thenReturn(8L)

        val missing = service.signIn(Provider.GITHUB, mapOf("id" to 55, "login" to "octocat"))
        val blank = service.signIn(Provider.GITHUB, mapOf("id" to 55, "login" to "octocat", "name" to " "))

        assertEquals(8L, missing.userId)
        assertEquals(8L, blank.userId)
    }

    @Test
    fun `a GitHub id not on the allowlist is not admin`() {
        `when`(userRepository.upsert(Provider.GITHUB, "55", "Someone", null)).thenReturn(9L)

        assertFalse(service.signIn(Provider.GITHUB, mapOf("id" to 55, "login" to "x", "name" to "Someone")).admin)
    }

    @Test
    fun `Google sign-in maps name, picture and sub and is never admin, even for an allowlisted id`() {
        `when`(userRepository.upsert(Provider.GOOGLE, "1001", "Gina", "https://pics.example/g")).thenReturn(10L)

        val user =
            service.signIn(
                Provider.GOOGLE,
                mapOf(
                    "sub" to "1001",
                    "name" to "Gina",
                    "picture" to "https://pics.example/g",
                ),
            )

        assertEquals(SignedInUser(10L, Provider.GOOGLE, admin = false), user)
    }

    @Test
    fun `success records auth login tags and keeps the user id out of the low cardinality ones`() {
        `when`(userRepository.upsert(Provider.GITHUB, "1001", "Octo", null)).thenReturn(7L)

        service.signIn(Provider.GITHUB, mapOf("id" to 1001, "name" to "Octo"))

        assertThat(observations)
            .hasObservationWithNameEqualTo("auth.login")
            .that()
            .hasLowCardinalityKeyValue("provider", "github")
            .hasLowCardinalityKeyValue("outcome", "success")
            .hasHighCardinalityKeyValue("user.id", "7")
            .doesNotHaveLowCardinalityKeyValueWithKey("user.id")
    }

    @Test
    fun `success logs one INFO line with the user id and no name or provider id`() {
        `when`(userRepository.upsert(Provider.GITHUB, "1001", "Secret Name", null)).thenReturn(7L)

        service.signIn(Provider.GITHUB, mapOf("id" to 1001, "name" to "Secret Name"))

        val event = logs.list.single()
        assertEquals("User signed in", event.formattedMessage)
        assertEquals("INFO", event.level.toString())
        assertEquals(
            "7",
            event.keyValuePairs
                .single { it.key == "user.id" }
                .value
                .toString(),
        )
        assertTrue(listOf("Secret Name", "1001").none { event.formattedMessage.contains(it) })
        assertEquals(listOf("user.id"), event.keyValuePairs.map { it.key })
    }

    @Test
    fun `recordFailure tags provider and outcome and nothing else`() {
        service.recordFailure(Provider.GOOGLE, SignInFailure.CANCELLED)

        assertThat(observations)
            .hasObservationWithNameEqualTo("auth.login")
            .that()
            .hasLowCardinalityKeyValue("provider", "google")
            .hasLowCardinalityKeyValue("outcome", "cancelled")
            .doesNotHaveHighCardinalityKeyValueWithKey("user.id")
    }

    @Test
    fun `recordFailure without a known provider tags it unknown`() {
        service.recordFailure(null, SignInFailure.FAILED)

        assertThat(observations)
            .hasObservationWithNameEqualTo("auth.login")
            .that()
            .hasLowCardinalityKeyValue("provider", "unknown")
            .hasLowCardinalityKeyValue("outcome", "failed")
    }

    @Test
    fun `an error while signing in is recorded with outcome failed and rethrown`() {
        assertThrows<NoSuchElementException> { service.signIn(Provider.GITHUB, mapOf("name" to "no id")) }

        assertThat(observations)
            .hasObservationWithNameEqualTo("auth.login")
            .that()
            .hasLowCardinalityKeyValue("provider", "github")
            .hasLowCardinalityKeyValue("outcome", "failed")
            .assertThatError()
            .isInstanceOf(NoSuchElementException::class.java)
    }
}
