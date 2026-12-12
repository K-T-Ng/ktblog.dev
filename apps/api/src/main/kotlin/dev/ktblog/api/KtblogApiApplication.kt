package dev.ktblog.api

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication

@SpringBootApplication
class KtblogApiApplication

fun main(args: Array<String>) {
    runApplication<KtblogApiApplication>(*args)
}
