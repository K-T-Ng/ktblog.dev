package dev.ktblog.api.testsupport

import com.jayway.jsonpath.JsonPath
import org.assertj.core.api.Assertions.assertThat
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.assertj.MvcTestResult

fun <T> MvcTestResult.read(path: String): T = JsonPath.read(response.contentAsString, path)

fun assertProblem(
    response: MvcTestResult,
    status: HttpStatus,
    code: String,
) {
    assertThat(response).hasStatus(status).hasContentType(MediaType.APPLICATION_PROBLEM_JSON)
    assertThat(response).bodyJson().extractingPath("$.status").isEqualTo(status.value())
    assertThat(response).bodyJson().extractingPath("$.code").isEqualTo(code)
}
