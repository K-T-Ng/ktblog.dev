package dev.ktblog.api

import dev.ktblog.api.dto.ProblemResponse
import io.swagger.v3.core.converter.ModelConverters
import io.swagger.v3.oas.models.OpenAPI
import io.swagger.v3.oas.models.info.Info
import io.swagger.v3.oas.models.media.Content
import io.swagger.v3.oas.models.media.MediaType
import io.swagger.v3.oas.models.media.Schema
import io.swagger.v3.oas.models.responses.ApiResponse
import io.swagger.v3.oas.models.servers.Server
import org.springdoc.core.customizers.OpenApiCustomizer
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.MediaType.APPLICATION_PROBLEM_JSON_VALUE

@Configuration
class OpenApiConfig {
    // A relative server keeps the committed contract independent of the host/port it was generated on.
    @Bean
    fun openApi(): OpenAPI =
        OpenAPI()
            .info(Info().title("ktblog API").version("v1"))
            .addServersItem(Server().url("/"))

    // One `default` response per operation: the advice and the security filter chain can answer any of them.
    @Bean
    fun problemResponses(): OpenApiCustomizer =
        OpenApiCustomizer { api ->
            ModelConverters
                .getInstance(true)
                .readAll(ProblemResponse::class.java)
                .forEach { (name, schema) -> api.components.addSchemas(name, schema) }
            val problem = Schema<Any>().`$ref`("#/components/schemas/${ProblemResponse::class.simpleName}")
            val response =
                ApiResponse()
                    .description("Problem Details")
                    .content(Content().addMediaType(APPLICATION_PROBLEM_JSON_VALUE, MediaType().schema(problem)))
            api.paths.values
                .flatMap { it.readOperations() }
                .forEach { it.responses.addApiResponse("default", response) }
        }
}
