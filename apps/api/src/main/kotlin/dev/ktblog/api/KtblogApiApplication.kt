package dev.ktblog.api

import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.runApplication
import org.springframework.scheduling.annotation.EnableScheduling
import org.springframework.transaction.annotation.EnableTransactionManagement
import org.springframework.transaction.annotation.RollbackOn

@SpringBootApplication
@EnableScheduling
// Kotlin does not make callers handle checked exceptions, so they must not commit by surprise.
@EnableTransactionManagement(rollbackOn = RollbackOn.ALL_EXCEPTIONS)
class KtblogApiApplication

fun main(args: Array<String>) {
    runApplication<KtblogApiApplication>(*args)
}
