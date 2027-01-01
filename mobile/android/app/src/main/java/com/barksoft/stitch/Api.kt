package com.barksoft.stitch

import java.io.IOException
import java.io.OutputStream
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import okio.BufferedSink

const val origin = "https://stravastitch.com"

class ApiError(val status: Int, val detail: String) : IOException()

// OkHttp can otherwise automatically follow a 503 with Retry-After: 0.
// Uploads must never be replayed, even when a connection breaks halfway through.
private class SingleUseBody(private val value: RequestBody) : RequestBody() {
    override fun contentType() = value.contentType()

    override fun contentLength() = value.contentLength()

    override fun isOneShot() = true

    override fun writeTo(sink: BufferedSink) = value.writeTo(sink)
}

class Api(
    private val analytics: () -> Boolean,
    client: OkHttpClient = OkHttpClient(),
    private val onRenewal: (Credentials) -> Unit = {},
) {
    private val http =
        client
            .newBuilder()
            .followRedirects(false)
            .followSslRedirects(false)
            .retryOnConnectionFailure(false)
            .readTimeout(45, TimeUnit.SECONDS)
            .connectTimeout(15, TimeUnit.SECONDS)
            .build()
    private val upload = http.newBuilder().readTimeout(5, TimeUnit.MINUTES).build()

    private suspend fun <T> request(
        path: String,
        token: String? = null,
        body: String? = null,
        public: Boolean = false,
        consume: (ResponseBody) -> T,
    ): T =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(origin + (if (public) "" else "/mobile/v1") + path)
                    .header("X-Stitch-Platform", "android")
                    .header("Cache-Control", "no-store")
                    .apply {
                        if (!analytics()) header("DNT", "1")
                        if (token != null) header("Authorization", "Bearer $token")
                        if (body != null)
                            post(
                                SingleUseBody(body.toRequestBody("application/json".toMediaType()))
                            )
                    }
                    .build()
            val client = if (path.endsWith("/upload")) upload else http
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    val error = runCatching {
                        wire.decodeFromString<Failure>(response.body.string()).error
                    }.getOrNull()
                    throw ApiError(
                        response.code,
                        error?.take(500) ?: "Stitch couldn’t complete the request.",
                    )
                }
                val expires = response.header("X-Stitch-Session-Expires")?.toLongOrNull()
                val now = System.currentTimeMillis()
                if (token != null && expires != null && expires in (now + 1)..(now + 91L * 86_400_000)) {
                    onRenewal(Credentials(token, expires))
                }
                consume(response.body)
            }
        }

    suspend fun exchange(payload: Map<String, String>) =
        request("/token", body = wire.encodeToString(payload)) {
            wire.decodeFromString<Credentials>(it.string())
        }

    suspend fun bikeTicket(
        token: String,
        id: String,
        signIn: SignIn,
        title: String,
        description: String,
    ): String {
        val body = mapOf(
            "state" to signIn.state, "challenge" to signIn.challenge,
            "title" to title, "description" to description,
        )
        return request("/previews/$id/bike-access", token, wire.encodeToString(body)) {
            wire.decodeFromString<BikeTicket>(it.string()).ticket
        }
    }

    suspend fun bikes(token: String, id: String, payload: Map<String, String>) =
        request("/previews/$id/bikes", token, wire.encodeToString(payload)) {
            wire.decodeFromString<BikeResponse>(it.string()).bikes
        }

    suspend fun workspace(token: String, page: Int) =
        request("/workspace?page=$page", token) { wire.decodeFromString<Workspace>(it.string()) }

    suspend fun create(token: String, chosen: List<Recording>) =
        request("/previews", token, wire.encodeToString(Parts(chosen.map { it.id.toString() }))) {
            wire.decodeFromString<Preview>(it.string())
        }

    suspend fun preview(token: String, id: String) =
        request("/previews/$id", token) { wire.decodeFromString<Preview>(it.string()) }

    suspend fun submit(token: String, id: String, form: Upload) =
        request("/previews/$id/upload", token, wire.encodeToString(form)) {
            wire.decodeFromString<Status>(it.string())
        }

    suspend fun status(token: String, id: String) =
        request("/previews/$id/status", token) { wire.decodeFromString<Status>(it.string()) }

    suspend fun download(token: String?, id: String?, backup: Boolean, output: OutputStream) {
        val path =
            if (id == null) "/example/download"
            else "/previews/$id/" + (if (backup) "backup" else "download")
        request(path, if (id == null) null else token, public = id == null) {
            require(it.contentType()?.subtype !in listOf("html", "json"))
            require(it.byteStream().copyTo(output) > 0)
        }
    }

    suspend fun photos(token: String, id: String) =
        request("/previews/$id/photos", token) { wire.decodeFromString<PhotoList>(it.string()) }

    suspend fun photo(token: String, id: String, key: String, remaining: Int): Photo =
        request("/previews/$id/photos/$key", token) {
            val ext =
                when (it.contentType()?.toString()?.substringBefore(';')) {
                    "image/jpeg" -> "jpg"
                    "image/png" -> "png"
                    "image/webp" -> "webp"
                    else -> throw IOException()
                }
            val maxBytes = minOf(remaining, 10 * 1024 * 1024)
            if (it.source().request(maxBytes.toLong() + 1)) throw IOException()
            val bytes = it.bytes()
            require(bytes.isNotEmpty())
            Photo(bytes, ext)
        }

    suspend fun endSession(token: String, disconnect: Boolean) {
        if (disconnect) request("/disconnect", token, """{"confirm":"disconnect"}""") {}
        else request("/logout", token, "{}") {}
    }

    suspend fun notice(): Notice? =
        request("/recent-stitch", public = true) { wire.decodeFromString<Notice?>(it.string()) }

    suspend fun track(event: Event) {
        if (analytics()) request("/analytics", body = wire.encodeToString(event)) {}
    }
}

class Photo(val bytes: ByteArray, val ext: String)
