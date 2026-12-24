package dev.ktblog.api.security

import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpMethod
import org.springframework.security.config.Customizer
import org.springframework.security.config.annotation.web.builders.HttpSecurity
import org.springframework.security.web.SecurityFilterChain
import org.springframework.security.web.csrf.CookieCsrfTokenRepository
import tools.jackson.databind.json.JsonMapper

@Configuration
class SecurityConfig {
    @Bean
    fun securityFilterChain(
        http: HttpSecurity,
        jsonMapper: JsonMapper,
        signInSecurity: SignInSecurity,
    ): SecurityFilterChain {
        val problemHandlers = ProblemDetailsSecurityHandlers(jsonMapper)
        http
            .authorizeHttpRequests {
                it
                    .requestMatchers(HttpMethod.GET, "/api/about", "/api/posts/**", "/api/projects/**", "/api/health")
                    .permitAll()
                    .requestMatchers(
                        HttpMethod.GET,
                        "/api/auth/csrf",
                        "/v3/api-docs",
                        "/v3/api-docs.yaml",
                        "/v3/api-docs/**",
                    ).permitAll()
                    .requestMatchers(HttpMethod.POST, "/api/auth/logout")
                    .permitAll()
                    .requestMatchers("${AuthPaths.LOGIN_BASE}/**", "${AuthPaths.CALLBACK_BASE}/**")
                    .permitAll()
                    .requestMatchers("/api/admin/**")
                    .hasRole("ADMIN")
                    .anyRequest()
                    .authenticated()
            }.csrf {
                it
                    .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                    .csrfTokenRequestHandler(SpaCsrfTokenRequestHandler())
            }.exceptionHandling {
                it
                    .authenticationEntryPoint(problemHandlers)
                    .accessDeniedHandler(problemHandlers)
            }.with(signInSecurity, Customizer.withDefaults())
            .httpBasic { it.disable() }
            .formLogin { it.disable() }
            .logout { it.disable() }
            .requestCache { it.disable() }
        return http.build()
    }
}
