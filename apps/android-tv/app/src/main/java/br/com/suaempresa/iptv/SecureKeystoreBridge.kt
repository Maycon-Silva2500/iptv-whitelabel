package br.com.suaempresa.iptv

import android.content.Context
import android.webkit.JavascriptInterface
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/**
 * Ponte de armazenamento seguro usando Android Keystore (AES-256 GCM).
 * Nunca grava credenciais em texto puro ou Logcat.
 */
class SecureKeystoreBridge(context: Context) {

    private val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    private val prefs = EncryptedSharedPreferences.create(
        context,
        "iptv_whitelabel_secure_prefs",
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
    )

    @JavascriptInterface
    fun saveSecureItem(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }

    @JavascriptInterface
    fun getSecureItem(key: String): String? {
        return prefs.getString(key, null)
    }

    @JavascriptInterface
    fun removeSecureItem(key: String) {
        prefs.edit().remove(key).apply()
    }
}
