package dev.ktblog.api.contract

import com.jayway.jsonpath.JsonPath
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester

/** The generated contract describes the Problem Details that every operation can answer with. */
@SpringBootTest
@AutoConfigureMockMvc
class OpenApiProblemContractTest(
    @Autowired private val mvc: MockMvcTester,
) {
    private val spec by lazy {
        JsonPath.parse(
            mvc
                .get()
                .uri("/v3/api-docs")
                .exchange()
                .response.contentAsString,
        )
    }

    private fun <T> read(path: String): T = spec.read<T>(path)

    @Test
    fun `every operation answers errors with the problem schema`() {
        val operations =
            read<Map<String, Map<String, Map<String, Any>>>>("$.paths")
                .flatMap { (path, verbs) -> verbs.map { (verb, operation) -> "$verb $path" to operation } }

        assertThat(operations).isNotEmpty()
        operations.forEach { (name, operation) ->
            val schema =
                JsonPath.read<String>(
                    operation,
                    "$.responses.default.content['application/problem+json'].schema['\$ref']",
                )
            assertThat(schema).describedAs(name).isEqualTo("#/components/schemas/ProblemResponse")
        }
    }

    @Test
    fun `the problem schema lists the known codes`() {
        assertThat(read<List<String>>("$.components.schemas.ProblemResponse.properties.code.enum"))
            .containsExactlyInAnyOrder(
                "action_not_allowed",
                "admin_protected",
                "ban_not_found",
                "ban_target_not_found",
                "comment_not_found",
                "comments_paused",
                "edit_lock_held",
                "edit_lock_lost",
                "item_not_found",
                "not_commenter",
                "post_not_found",
                "provider_not_found",
                "publish_invalid",
                "rate_limited",
                "revision_conflict",
                "slug_taken",
                "user_banned",
                "user_not_found",
            )
    }

    @Test
    fun `the problem schema requires only what every problem carries`() {
        assertThat(read<List<String>>("$.components.schemas.ProblemResponse.required"))
            .containsExactlyInAnyOrder("title", "status", "detail")
        assertThat(read<String>("$.components.schemas.ProblemResponse.properties.errors.items['\$ref']"))
            .isEqualTo("#/components/schemas/FieldError")
        assertThat(read<List<String>>("$.components.schemas.FieldError.required"))
            .containsExactlyInAnyOrder("field", "message")
    }
}
