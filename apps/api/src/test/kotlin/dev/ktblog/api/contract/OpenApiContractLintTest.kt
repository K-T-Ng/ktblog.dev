package dev.ktblog.api.contract

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper

/**
 * Lints the contract the API publishes (the source of `api/openapi.yaml`).
 *
 * Ruleset:
 * 1. every operation declares an operationId;
 * 2. operationIds are unique;
 * 3. operationIds are verbNoun camelCase (e.g. `listPosts`), so generated client names are meaningful;
 * 4. operationIds carry no auto-generated numeric suffix (e.g. `list_1`).
 */
@SpringBootTest
@AutoConfigureMockMvc
class OpenApiContractLintTest(
    @Autowired private val mvc: MockMvcTester,
) {
    private val httpMethods = setOf("get", "put", "post", "delete", "options", "head", "patch", "trace")

    private fun operationIds(): List<Pair<String, String?>> {
        val body =
            mvc
                .get()
                .uri("/v3/api-docs")
                .exchange()
                .response.contentAsString
        val paths: JsonNode = JsonMapper().readTree(body).path("paths")
        return paths.properties().flatMap { (path, item) ->
            item.properties().filter { it.key in httpMethods }.map { (method, op) ->
                "${method.uppercase()} $path" to op.path("operationId").asString(null)
            }
        }
    }

    @Test
    fun `every operation declares an operationId`() {
        assertThat(operationIds().filter { it.second == null }.map { it.first }).isEmpty()
    }

    @Test
    fun `operationIds are unique`() {
        val duplicates =
            operationIds()
                .mapNotNull { it.second }
                .groupingBy { it }
                .eachCount()
                .filterValues { it > 1 }
        assertThat(duplicates).isEmpty()
    }

    @Test
    fun `operationIds are verbNoun camelCase without numeric suffix`() {
        val offenders =
            operationIds().filter { (_, id) -> id != null && !Regex("^[a-z]+([A-Z][a-z0-9]*)+$").matches(id) }
        assertThat(offenders).isEmpty()
    }
}
