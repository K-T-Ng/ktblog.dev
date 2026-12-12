package dev.ktblog.api.controller

import org.springframework.web.bind.annotation.RestControllerAdvice
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler

/** Renders every Spring MVC and [org.springframework.web.ErrorResponse] exception as RFC 9457 Problem Details. */
@RestControllerAdvice
class ProblemDetailsAdvice : ResponseEntityExceptionHandler()
