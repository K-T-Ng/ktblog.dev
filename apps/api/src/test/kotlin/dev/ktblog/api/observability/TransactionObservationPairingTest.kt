package dev.ktblog.api.observability

import dev.ktblog.api.KtblogApiApplication
import dev.ktblog.api.service.ObservedRead
import dev.ktblog.api.service.ObservedWrite
import dev.ktblog.api.service.SignInService
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.core.annotation.AnnotatedElementUtils
import org.springframework.transaction.annotation.Transactional
import java.io.File
import java.lang.reflect.Method

/** An unobserved transaction goes unnoticed, and an observation on the wrong kind of transaction misleads. */
class TransactionObservationPairingTest {
    @Test
    fun `every transaction in a service is observed, and every observed method has its kind of transaction`() {
        // SignInService observes inside its transaction.
        // CODING_STANDARDS.md (Observability) names it the one exception.
        val unpaired = productionClasses().filter { it != SignInService::class.java }.flatMap { unpairedMethods(it) }

        assertThat(unpaired).isEmpty()
    }

    @Test
    fun `the rule names each method that has only half of the pair`() {
        assertThat(unpairedMethods(Halves::class.java, isService = true))
            .containsExactlyInAnyOrder(
                "Halves.unobserved",
                "Halves.withoutTransaction",
                "Halves.readOnly",
                "Halves.unobservedRead",
                "Halves.readWithoutTransaction",
                "Halves.writingRead",
            )
        assertThat(unpairedMethods(ClassLevel::class.java, isService = true)).containsExactly("ClassLevel.write")
    }

    private class Halves {
        @ObservedWrite("a.paired")
        @Transactional
        fun paired() = Unit

        @ObservedRead("a.paired.read")
        @Transactional(readOnly = true)
        fun pairedRead() = Unit

        @Transactional
        fun unobserved() = Unit

        @Transactional(readOnly = true)
        fun unobservedRead() = Unit

        @ObservedRead("a.alone.read")
        fun readWithoutTransaction() = Unit

        @ObservedRead("a.write")
        @Transactional
        fun writingRead() = Unit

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

    /** Only services must observe their transactions; an observed method needs its transaction wherever it is. */
    private fun unpairedMethods(
        type: Class<*>,
        isService: Boolean = type.packageName.startsWith(SignInService::class.java.packageName),
    ): List<String> =
        type.declaredMethods
            .filterNot { it.isSynthetic }
            .filter { method ->
                val transaction = transactionOf(type, method)
                val observedWrite = method.isAnnotationPresent(ObservedWrite::class.java)
                val observedRead = method.isAnnotationPresent(ObservedRead::class.java)
                val wrongWrite = observedWrite != (transaction?.readOnly == false)
                val wrongRead = observedRead != (transaction?.readOnly == true)
                (wrongWrite && (observedWrite || isService)) || (wrongRead && (observedRead || isService))
            }.map { "${type.simpleName}.${it.name}" }

    private fun transactionOf(
        type: Class<*>,
        method: Method,
    ): Transactional? =
        AnnotatedElementUtils.findMergedAnnotation(method, Transactional::class.java)
            ?: AnnotatedElementUtils.findMergedAnnotation(type, Transactional::class.java)
}
