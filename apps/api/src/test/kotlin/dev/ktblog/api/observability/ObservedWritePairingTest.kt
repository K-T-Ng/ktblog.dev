package dev.ktblog.api.observability

import dev.ktblog.api.KtblogApiApplication
import dev.ktblog.api.service.ObservedWrite
import dev.ktblog.api.service.SignInService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.core.annotation.AnnotatedElementUtils
import org.springframework.transaction.annotation.Transactional
import java.io.File
import java.lang.reflect.Method

/** A write without its observation goes unnoticed, and an observation without its transaction reports too early. */
class ObservedWritePairingTest {
    @Test
    fun `every write transaction in a service is observed, and every observed write is a transaction`() {
        // SignInService observes inside its transaction.
        // CODING_STANDARDS.md (Observability) names it the one exception.
        val unpaired = productionClasses().filter { it != SignInService::class.java }.flatMap { unpairedMethods(it) }

        assertThat(unpaired).isEmpty()
    }

    @Test
    fun `the rule names each method that has only half of the pair`() {
        assertThat(unpairedMethods(Halves::class.java, isService = true))
            .containsExactlyInAnyOrder("Halves.unobserved", "Halves.withoutTransaction", "Halves.readOnly")
        assertThat(unpairedMethods(ClassLevel::class.java, isService = true)).containsExactly("ClassLevel.write")
    }

    private class Halves {
        @ObservedWrite("a.paired")
        @Transactional
        fun paired() = Unit

        @Transactional(readOnly = true)
        fun read() = Unit

        @Transactional
        fun unobserved() = Unit

        @ObservedWrite("a.alone")
        fun withoutTransaction() = Unit

        @ObservedWrite("a.read")
        @Transactional(readOnly = true)
        fun readOnly() = Unit
    }

    @Transactional
    private class ClassLevel {
        fun write() = Unit
    }

    private fun productionClasses(): List<Class<*>> {
        val root =
            File(
                KtblogApiApplication::class.java.protectionDomain.codeSource.location
                    .toURI(),
            )
        return root
            .walk()
            .filter { it.extension == "class" }
            .map {
                it
                    .relativeTo(root)
                    .path
                    .removeSuffix(".class")
                    .replace(File.separatorChar, '.')
            }.map { Class.forName(it, false, javaClass.classLoader) }
            .toList()
            .also { classes -> assertThat(classes).contains(SignInService::class.java) }
    }

    /** Only services must observe their writes; an observed write needs its transaction wherever it is. */
    private fun unpairedMethods(
        type: Class<*>,
        isService: Boolean = type.packageName.startsWith(SignInService::class.java.packageName),
    ): List<String> =
        type.declaredMethods
            .filterNot { it.isSynthetic }
            .filter { method ->
                val observed = method.isAnnotationPresent(ObservedWrite::class.java)
                observed != isWriteTransaction(type, method) && (observed || isService)
            }.map { "${type.simpleName}.${it.name}" }

    private fun isWriteTransaction(
        type: Class<*>,
        method: Method,
    ): Boolean {
        val transaction =
            AnnotatedElementUtils.findMergedAnnotation(method, Transactional::class.java)
                ?: AnnotatedElementUtils.findMergedAnnotation(type, Transactional::class.java)
        return transaction != null && !transaction.readOnly
    }
}
