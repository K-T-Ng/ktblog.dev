package dev.ktblog.api.service

import dev.ktblog.api.domain.SignedInUser
import dev.ktblog.api.dto.Commenter
import dev.ktblog.api.entity.User
import org.springframework.stereotype.Component

/** What a reader of comments learns about who wrote them. */
@Component
class CommenterDescriptions(
    private val adminAllowlist: AdminAllowlist,
    private val banService: BanService,
) {
    /** By user id. Only the admin gets the ids and who is banned, so only for them are the bans looked up. */
    fun describe(
        users: List<User>,
        viewer: SignedInUser?,
    ): Map<Long, Commenter> {
        val byId = users.associateBy { checkNotNull(it.id) }
        val bannedIds = viewer?.takeIf { it.admin }?.let { banService.bannedAmong(byId.keys) }
        return byId.mapValues { (id, user) ->
            Commenter(
                displayName = user.displayName,
                avatarUrl = user.avatarUrl,
                admin = adminAllowlist.isAdmin(user.provider, user.providerUserId),
                userId = id.takeIf { bannedIds != null },
                banned = bannedIds?.contains(id),
            )
        }
    }
}
