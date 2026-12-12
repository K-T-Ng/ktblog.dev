package dev.ktblog.api.controller

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.assertj.MockMvcTester

@SpringBootTest
@AutoConfigureMockMvc
class HealthControllerTest(
    @Autowired private val mvc: MockMvcTester,
) {
    @Test
    fun `GET api health reports UP with a reachable database`() {
        val response = mvc.get().uri("/api/health")

        assertThat(response).hasStatusOk()
        assertThat(response).bodyJson().extractingPath("$.status").isEqualTo("UP")
        assertThat(response).bodyJson().extractingPath("$.databaseReachable").isEqualTo(true)
    }
}
