package dev.ktblog.api.service

/**
 * Observes a read-only transaction as [name]. Put it next to `@Transactional(readOnly = true)` and call the method
 * from another bean; [ObservedReadAspect] does the rest.
 */
@Target(AnnotationTarget.FUNCTION)
@Retention(AnnotationRetention.RUNTIME)
annotation class ObservedRead(
    val name: String,
)
