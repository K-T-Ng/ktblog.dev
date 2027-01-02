package dev.ktblog.api.security

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.config.BeanPostProcessor
import org.springframework.core.NestedExceptionUtils
import org.springframework.core.convert.ConversionException
import org.springframework.session.FindByIndexNameSessionRepository
import org.springframework.session.Session
import org.springframework.session.SessionRepository
import org.springframework.stereotype.Component

/**
 * A stored session can outlive the classes it was written with. One that can no longer be deserialized is
 * deleted and reported as absent, so its reader is signed out instead of failing on every request.
 */
@Component
class UnreadableSessionPostProcessor : BeanPostProcessor {
    // Spring Boot only configures JDBC sessions while there is no other SessionRepository bean, so wrap its own.
    override fun postProcessAfterInitialization(
        bean: Any,
        beanName: String,
    ): Any =
        when (bean) {
            // The wrapper keeps the lookup by principal name, which ending all sessions of a user needs.
            is FindByIndexNameSessionRepository<*> -> ReadableIndexedSessionRepository(bean)

            is SessionRepository<*> -> ReadableSessionRepository(bean)

            else -> bean
        }
}

private class ReadableIndexedSessionRepository<S : Session>(
    private val delegate: FindByIndexNameSessionRepository<S>,
) : FindByIndexNameSessionRepository<S>,
    SessionRepository<S> by ReadableSessionRepository(delegate) {
    override fun findByIndexNameAndIndexValue(
        indexName: String,
        indexValue: String,
    ): Map<String, S> = delegate.findByIndexNameAndIndexValue(indexName, indexValue)
}

private class ReadableSessionRepository<S : Session>(
    private val delegate: SessionRepository<S>,
) : SessionRepository<S> by delegate {
    private val log = LoggerFactory.getLogger(UnreadableSessionPostProcessor::class.java)

    override fun findById(id: String): S? {
        val session = delegate.findById(id) ?: return null
        return try {
            // Spring Session deserializes an attribute only when it is first read; read them all here.
            session.attributeNames.forEach { session.getAttribute<Any>(it) }
            session
        } catch (exception: ConversionException) {
            // Only the class of the cause: messages may quote stored data.
            val cause = NestedExceptionUtils.getMostSpecificCause(exception)
            log.warn("Discarded an unreadable session: {}", cause.javaClass.simpleName)
            delegate.deleteById(id)
            null
        }
    }
}
