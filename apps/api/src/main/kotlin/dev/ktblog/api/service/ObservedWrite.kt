package dev.ktblog.api.service

/**
 * Observes a write transaction as [name]. Put it next to `@Transactional` and call the method from another bean;
 * [ObservedWriteAspect] does the rest.
 */
@Target(AnnotationTarget.FUNCTION)
@Retention(AnnotationRetention.RUNTIME)
annotation class ObservedWrite(
    val name: String,
)
