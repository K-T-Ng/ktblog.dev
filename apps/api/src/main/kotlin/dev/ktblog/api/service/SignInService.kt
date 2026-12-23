package dev.ktblog.api.service

import dev.ktblog.api.domain.Provider
import dev.ktblog.api.domain.SignInFailure
import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.repository.UserRepository
import io.micrometer.observation.Observation
import io.micrometer.observation.ObservationRegistry
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class SignInService(
    private val userRepository: UserRepository,
    @Value("\${ktblog.auth.admin-github-user-ids}") private val adminGithubUserIds: Set<String>,
    private val observationRegistry: ObservationRegistry,
) {
    private val log = LoggerFactory.getLogger(SignInService::class.java)

    /** Stores the reader from the provider's [attributes] and decides whether they are admin. */
    @Transactional
    fun signIn(
        provider: Provider,
        attributes: Map<String, Any?>,
    ): SignedInUser =
        observationRegistry.observeTaggedOperation("auth.login") { observation ->
            observation.lowCardinalityKeyValue("provider", provider.registrationId)
            try {
                completeSignIn(observation, provider, attributes)
            } catch (
                @Suppress("TooGenericExceptionCaught") exception: RuntimeException,
            ) {
                observation.lowCardinalityKeyValue("outcome", SignInFailure.FAILED.outcome)
                throw exception
            }
        }

    /** Records a sign-in that ended before a user was stored; [provider] is null when it cannot be told. */
    fun recordFailure(
        provider: Provider?,
        failure: SignInFailure,
    ) {
        observationRegistry.observeTaggedOperation("auth.login") {
            it.lowCardinalityKeyValue("provider", provider?.registrationId ?: "unknown")
            it.lowCardinalityKeyValue("outcome", failure.outcome)
        }
    }

    private fun completeSignIn(
        observation: Observation,
        provider: Provider,
        attributes: Map<String, Any?>,
    ): SignedInUser {
        val profile = profileOf(provider, attributes)
        val userId =
            userRepository.upsert(
                provider,
                profile.providerUserId,
                profile.displayName,
                profile.avatarUrl,
            )
        val admin = provider == Provider.GITHUB && profile.providerUserId in adminGithubUserIds
        observation.lowCardinalityKeyValue("outcome", "success")
        observation.highCardinalityKeyValue("user.id", userId.toString())
        log.atInfo().addKeyValue("user.id", userId).log("User signed in")
        return SignedInUser(userId, provider, admin)
    }

    private fun profileOf(
        provider: Provider,
        attributes: Map<String, Any?>,
    ): Profile =
        when (provider) {
            Provider.GITHUB -> {
                Profile(
                    providerUserId = attributes.getValue("id").toString(),
                    displayName = text(attributes, "name") ?: text(attributes, "login") ?: "GitHub user",
                    avatarUrl = text(attributes, "avatar_url"),
                )
            }

            Provider.GOOGLE -> {
                Profile(
                    providerUserId = attributes.getValue("sub").toString(),
                    displayName = text(attributes, "name") ?: "Google user",
                    avatarUrl = text(attributes, "picture"),
                )
            }
        }

    private fun text(
        attributes: Map<String, Any?>,
        key: String,
    ): String? = (attributes[key] as? String)?.takeIf { it.isNotBlank() }

    private class Profile(
        val providerUserId: String,
        val displayName: String,
        val avatarUrl: String?,
    )
}
