package dev.ktblog.api

import io.swagger.v3.oas.models.OpenAPI
import io.swagger.v3.oas.models.info.Info
import io.swagger.v3.oas.models.servers.Server
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration

@Configuration
class OpenApiConfig {
    // A relative server keeps the committed contract independent of the host/port it was generated on.
    @Bean
    fun openApi(): OpenAPI =
        OpenAPI()
            .info(Info().title("ktblog API").version("v1"))
            .addServersItem(Server().url("/"))
}
