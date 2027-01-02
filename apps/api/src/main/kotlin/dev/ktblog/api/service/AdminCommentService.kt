package dev.ktblog.api.service

import dev.ktblog.api.dto.AdminCommentPage
import dev.ktblog.api.dto.AdminCommentPost
import dev.ktblog.api.dto.AdminCommentResponse
import dev.ktblog.api.dto.AdminCommenter
import dev.ktblog.api.repository.AdminCommentRepository
import dev.ktblog.api.repository.AdminCommentState
import org.springframework.data.domain.PageRequest
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/** The comments of the whole site, for the admin to moderate. */
@Service
class AdminCommentService(
    private val adminCommentRepository: AdminCommentRepository,
    private val adminAllowlist: AdminAllowlist,
) {
    @ObservedRead("comments.admin.list")
    @Transactional(readOnly = true)
    fun list(
        page: Int,
        size: Int,
    ): AdminCommentPage {
        val result = adminCommentRepository.findNewest(PageRequest.of(page, size))
        return AdminCommentPage(
            items = result.content.map(::response),
            page = result.number,
            size = result.size,
            totalItems = result.totalElements,
            totalPages = result.totalPages,
        )
    }

    private fun response(comment: AdminCommentState) =
        AdminCommentResponse(
            id = comment.id,
            body = comment.body,
            createdAt = comment.createdAt,
            editedAt = comment.editedAt,
            post = AdminCommentPost(comment.postSlug, comment.postTitle, comment.postVisible),
            commenter =
                AdminCommenter(
                    userId = comment.userId,
                    displayName = comment.displayName,
                    avatarUrl = comment.avatarUrl,
                    provider = comment.provider,
                    admin = adminAllowlist.isAdmin(comment.provider, comment.providerUserId),
                    banned = comment.banned,
                ),
        )
}
