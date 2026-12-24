package dev.ktblog.api.service

import java.net.URI
import java.net.URISyntaxException

private val WEB_SCHEMES = setOf("http", "https")

/** `host[:port]`, where the host is a name (of any script) or an IPv6 address in brackets. */
private val HOST_AND_PORT =
    Regex("""(?<host>\[[0-9A-Fa-f:.]+]|[\p{L}\p{M}\p{N}_-]+(\.[\p{L}\p{M}\p{N}_-]+)*\.?)(:(?<port>\d*))?""")

private const val MAX_PORT = 65_535
private const val MAX_IPV4_PART = 255
private const val IPV4_PARTS = 4

/** Whether [link] is an absolute `http` or `https` URL that a browser can open. */
internal fun isWebUrl(link: String): Boolean {
    val uri =
        try {
            URI(link)
        } catch (_: URISyntaxException) {
            null
        }
    // The raw authority, because `URI.host` is null for host names beyond ASCII.
    val authority = uri?.rawAuthority.orEmpty().substringAfterLast('@')
    val parts = HOST_AND_PORT.matchEntire(authority)?.groups ?: return false
    val port = parts["port"]?.value.orEmpty()
    return uri?.scheme?.lowercase() in WEB_SCHEMES &&
        (port.isEmpty() || port.toIntOrNull()?.let { it <= MAX_PORT } == true) &&
        isNameOrIpv4(checkNotNull(parts["host"]).value)
}

/** Browsers read a host that ends in a number as an IPv4 address. */
private fun isNameOrIpv4(host: String): Boolean {
    val labels = host.removeSuffix(".").split('.')
    if (labels.last().toBigIntegerOrNull() == null) return true
    return labels.size == IPV4_PARTS && labels.all { label -> label.toIntOrNull()?.let { it <= MAX_IPV4_PART } == true }
}
