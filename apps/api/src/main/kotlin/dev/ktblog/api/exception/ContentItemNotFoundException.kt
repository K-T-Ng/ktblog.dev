package dev.ktblog.api.exception

import dev.ktblog.api.domain.ProblemCode
import org.springframework.http.HttpStatus

class ContentItemNotFoundException(
    itemId: Long,
) : ApiException(HttpStatus.NOT_FOUND, "No content item with id $itemId", code = ProblemCode.ITEM_NOT_FOUND)
