package dev.ktblog.api.entity

import dev.ktblog.api.domain.Provider
import jakarta.persistence.AttributeConverter
import jakarta.persistence.Converter

/** Stores a [Provider] as its lowercase registration id (`github`, `google`), matching `users.provider`. */
@Converter
class ProviderConverter : AttributeConverter<Provider, String> {
    override fun convertToDatabaseColumn(attribute: Provider): String = attribute.registrationId

    override fun convertToEntityAttribute(dbData: String): Provider =
        requireNotNull(Provider.fromRegistrationId(dbData)) { "Unknown provider '$dbData'" }
}
