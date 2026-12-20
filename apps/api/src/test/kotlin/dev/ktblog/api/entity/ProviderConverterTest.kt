package dev.ktblog.api.entity

import dev.ktblog.api.domain.Provider
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import kotlin.test.assertEquals

class ProviderConverterTest {
    private val converter = ProviderConverter()

    @Test
    fun `a provider is stored as its lowercase registration id and read back`() {
        assertEquals("github", converter.convertToDatabaseColumn(Provider.GITHUB))
        assertEquals("google", converter.convertToDatabaseColumn(Provider.GOOGLE))
        assertEquals(Provider.GITHUB, converter.convertToEntityAttribute("github"))
        assertEquals(Provider.GOOGLE, converter.convertToEntityAttribute("google"))
    }

    @Test
    fun `an unknown stored value is rejected`() {
        assertThrows<IllegalArgumentException> { converter.convertToEntityAttribute("gitlab") }
    }
}
