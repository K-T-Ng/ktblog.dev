package dev.ktblog.api.entity

import dev.ktblog.api.domain.ContentKind
import jakarta.persistence.AttributeConverter
import jakarta.persistence.Converter

/** Stores a [ContentKind] as its lowercase name, matching `content_items.kind`. */
@Converter
class ContentKindConverter : AttributeConverter<ContentKind, String> {
    override fun convertToDatabaseColumn(attribute: ContentKind): String = attribute.value

    override fun convertToEntityAttribute(dbData: String): ContentKind =
        requireNotNull(ContentKind.entries.firstOrNull { it.value == dbData }) { "Unknown content kind '$dbData'" }
}
