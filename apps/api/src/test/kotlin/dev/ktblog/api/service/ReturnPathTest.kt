package dev.ktblog.api.service

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.CsvSource

// Shares its case table with apps/web/lib/return-path.test.ts; keep the two in sync.
class ReturnPathTest {
    @ParameterizedTest(name = "[{index}] {0} -> {1}")
    @CsvSource(
        "/posts/hello-world, /posts/hello-world",
        "/posts?page=2, /posts?page=2",
        "//evil.example, /",
        "/\\evil.example, /",
        "https://evil.example, /",
        "posts, /",
        "/api/auth/me, /",
        "/api, /",
        "/login, /",
        "/login?next=/x, /",
        "/login#x, /",
        "/login/x, /",
        "/loginx, /loginx",
        "/loginx/y, /loginx/y",
        "/api/, /",
        "/apix, /apix",
        "/a:b, /a:b",
    )
    fun `validates a return path per the spec table`(
        raw: String,
        expected: String,
    ) = assertEquals(expected, ReturnPath.of(raw).value)

    @org.junit.jupiter.api.Test
    fun `missing, empty, control characters and over-long input become the root`() {
        assertEquals("/", ReturnPath.of(null).value)
        assertEquals("/", ReturnPath.of("").value)
        assertEquals("/", ReturnPath.of("/a\nb").value)
        assertEquals("/", ReturnPath.of("/a\u0000b").value)
        assertEquals("/", ReturnPath.of("/a\u0085b").value)
        assertEquals("/", ReturnPath.of("/" + "a".repeat(2048)).value)
        assertEquals("/" + "a".repeat(2047), ReturnPath.of("/" + "a".repeat(2047)).value)
    }
}
