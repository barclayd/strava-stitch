package com.barksoft.stitch

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import androidx.core.content.edit
import java.net.URI
import java.net.URLDecoder
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString

private val base64 = Base64.getUrlEncoder().withoutPadding()

private fun randomString() =
    base64.encodeToString(ByteArray(32).also { SecureRandom().nextBytes(it) })

@Serializable
data class SignIn(val state: String, val verifier: String, val expires: Long) {
    companion object {
        fun create() = SignIn(randomString(), randomString(), System.currentTimeMillis() + 600_000)
    }

    fun authorize(analytics: Boolean, source: String): String {
        require(source in setOf("header", "home", "example", "preview"))
        val challenge =
            base64.encodeToString(
                MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII))
            )
        return "$origin/mobile/v1/authorize?platform=android&state=$state&source=$source&challenge=$challenge&analytics=${if (analytics) 1 else 0}"
    }

    fun accept(url: String): String? = runCatching {
        if (url.length > 512) return null
        val uri = URI(url)
        if (
            uri.scheme != "com.barksoft.stitch" ||
                uri.rawAuthority != "auth" ||
                uri.rawPath != "/callback" ||
                uri.rawFragment != null ||
                expires <= System.currentTimeMillis()
        )
            return null
        val params =
            uri.rawQuery.split('&').map {
                URLDecoder.decode(it.substringBefore('='), "UTF-8") to
                    URLDecoder.decode(it.substringAfter('=', ""), "UTF-8")
            }
        if (
            params.size != 2 ||
                params.toMap().keys != setOf("code", "state") ||
                params.toMap()["state"] != state
        )
            return null
        params.toMap()["code"]?.takeIf { Regex("[a-zA-Z0-9_-]{43}").matches(it) }
    }
        .getOrNull()
}

// Persist the verifier across browser round trips, even when Android reclaims the app process.
// Key material never leaves Android Keystore. No credentials go into intents or saved UI state.
class Session(context: Context) {
    private val preferences = context.getSharedPreferences("stitch", Context.MODE_PRIVATE)
    var analytics: Boolean
        get() = preferences.getBoolean("analytics", !BuildConfig.DEBUG)
        set(value) {
            preferences.edit { putBoolean("analytics", value) }
        }

    private val alias = "stitch.session"

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return store.getKey(alias, null) as? SecretKey
            ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
                init(
                    KeyGenParameterSpec.Builder(
                            alias,
                            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
                        )
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                        .build()
                )
                generateKey()
            }
    }

    private fun save(name: String, data: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        cipher.updateAAD(name.toByteArray())
        val encoded = base64.encodeToString(cipher.iv + cipher.doFinal(data.toByteArray()))
        check(preferences.edit().putString(name, encoded).commit())
    }

    private inline fun <reified T> read(name: String): T? {
        val stored = preferences.getString(name, null) ?: return null
        return runCatching {
            val bytes = Base64.getUrlDecoder().decode(stored)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, 12))
            cipher.updateAAD(name.toByteArray())
            wire.decodeFromString<T>(
                String(cipher.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8)
            )
        }
            .getOrElse {
                preferences.edit { remove(name) }
                null
            }
    }

    fun begin(source: String): String =
        SignIn.create().let {
            save("pending", wire.encodeToString(it))
            it.authorize(analytics, source)
        }

    fun consume(url: String): Map<String, String>? {
        val pending = read<SignIn>("pending") ?: return null
        val code = pending.accept(url) ?: return null
        check(preferences.edit().remove("pending").commit())
        return mapOf("code" to code, "verifier" to pending.verifier)
    }

    fun credentials() =
        read<Credentials>("session")?.takeIf { it.expires > System.currentTimeMillis() }

    fun remember(value: Credentials) = save("session", wire.encodeToString(value))

    fun clear() {
        preferences.edit {
            remove("session")
            remove("pending")
        }
    }
}
