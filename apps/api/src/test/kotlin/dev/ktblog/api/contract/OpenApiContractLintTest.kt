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
 * 3. an operationId is a verb from [VERBS] followed by one or more capitalised words (e.g. `listPosts`);
 * 4. an operationId does not end in a digit (no `list_1`, no `getPost2`);
 * 5. a handler maps exactly one path and one HTTP method, because springdoc renames an operationId that
 *    appears on more than one operation to `x_1`.
 */
@SpringBootTest
class OpenApiContractLintTest(
    @Autowired @Qualifier("requestMappingHandlerMapping") private val handlerMapping: RequestMappingHandlerMapping,
) {
    private data class Endpoint(
        val handler: String,
        val operationId: String?,
        val operations: Int,
    )

    private val endpoints: List<Endpoint> =
        handlerMapping.handlerMethods.entries
            .filter {
                it.value.beanType.packageName
                    .startsWith("dev.ktblog.api")
            }.map { (mapping, method) ->
                val operation = AnnotatedElementUtils.findMergedAnnotation(method.method, Operation::class.java)
                val paths = mapping.pathPatternsCondition?.patterns?.size ?: 0
                val verbs = mapping.methodsCondition.methods.size
                Endpoint(
                    "${method.beanType.simpleName}.${method.method.name}",
                    operation?.operationId?.ifBlank { null },
                    paths * verbs,
                )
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

    @Test
    fun `every handler maps exactly one path and one HTTP method`() {
        assertThat(endpoints.filter { it.operations != 1 }.map { it.handler }).isEmpty()
    }

    private companion object {
        const val VERBS = "list|get|create|update|delete|publish|unpublish|discard"
        val NAME_RULE = Regex("^($VERBS)([A-Z][a-z0-9]*)+(?<!\\d)$")
    }
}
