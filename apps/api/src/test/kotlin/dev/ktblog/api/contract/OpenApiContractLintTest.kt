package dev.ktblog.api.contract

import io.swagger.v3.oas.annotations.Operation
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.core.annotation.AnnotatedElementUtils
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping

/**
 * Lints the operationIds declared on the API's handler methods, which end up in `api/openapi.yaml`.
 * It reads the declarations, not the generated spec: springdoc fills in a missing operationId from the
 * Kotlin method name and renames duplicates to `x_1`, so the spec can never show a missing or duplicate id.
 *
 * Ruleset:
 * 1. every handler method declares `@Operation(operationId = "...")`;
 * 2. operationIds are unique;
 * 3. an operationId is a verb from [VERBS] followed by a capitalised camelCase name (e.g. `listPosts`);
 * 4. an operationId does not end in a digit (no `list_1`, no `getPost2`).
 */
@SpringBootTest
class OpenApiContractLintTest(
    @Autowired @Qualifier("requestMappingHandlerMapping") private val handlerMapping: RequestMappingHandlerMapping,
) {
    private data class Endpoint(
        val handler: String,
        val operationId: String?,
    )

    private val endpoints: List<Endpoint> =
        handlerMapping.handlerMethods.values
            .filter { it.beanType.packageName.startsWith("dev.ktblog.api") }
            .map {
                val operation = AnnotatedElementUtils.findMergedAnnotation(it.method, Operation::class.java)
                Endpoint("${it.beanType.simpleName}.${it.method.name}", operation?.operationId?.ifBlank { null })
            }

    @Test
    fun `the API has endpoints to lint`() {
        assertThat(endpoints).isNotEmpty()
    }

    @Test
    fun `every handler declares an explicit operationId`() {
        assertThat(endpoints.filter { it.operationId == null }.map { it.handler }).isEmpty()
    }

    @Test
    fun `operationIds are unique`() {
        val duplicates =
            endpoints
                .mapNotNull { it.operationId }
                .groupingBy { it }
                .eachCount()
                .filterValues { it > 1 }
        assertThat(duplicates).isEmpty()
    }

    @Test
    fun `operationIds are a verb followed by a name and end without a digit`() {
        val offenders = endpoints.filter { it.operationId != null && !NAME_RULE.matches(it.operationId) }
        assertThat(offenders).isEmpty()
    }

    private companion object {
        const val VERBS = "list|get|create|update|delete|publish"
        val NAME_RULE = Regex("^($VERBS)[A-Z][A-Za-z0-9]*[A-Za-z]$")
    }
}
