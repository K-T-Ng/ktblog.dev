package dev.ktblog.api.exception

import org.springframework.http.HttpStatus

class ContentItemNotFoundException(
    itemId: Long,
) : ApiException(HttpStatus.NOT_FOUND, "No content item with id $itemId", code = "item_not_found")
