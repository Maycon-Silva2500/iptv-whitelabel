package br.com.suaempresa.iptv

import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : AppCompatActivity() {

    companion object {
        private val OTA_URL = "https://maycon-silva2500.github.io/iptv-whitelabel/?device=${BuildConfig.DEVICE_MODE}"
        private val LOCAL_ASSET_URL = "file:///android_asset/www/index.html?device=${BuildConfig.DEVICE_MODE}"
    }

    private lateinit var webView: WebView
    private lateinit var playerView: PlayerView
    private lateinit var exoPlayer: ExoPlayer
    private lateinit var trackSelector: DefaultTrackSelector

    private var hasFallenBackToLocal = false
    private val isDownloadingUpdate = AtomicBoolean(false)

    private val mainHandler = Handler(Looper.getMainLooper())
    private val progressTicker = object : Runnable {
        override fun run() {
            if (::exoPlayer.isInitialized && exoPlayer.isPlaying) {
                val posSec = exoPlayer.currentPosition / 1000.0
                val durSec = if (exoPlayer.duration > 0) exoPlayer.duration / 1000.0 else 0.0
                val bufPct = exoPlayer.bufferedPercentage
                dispatchPlayerEvent(
                    JSONObject()
                        .put("type", "progress")
                        .put("currentTime", posSec)
                        .put("duration", durSec)
                        .put("bufferedPercent", bufPct)
                )
            }
            mainHandler.postDelayed(this, 1000L)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        playerView = findViewById(R.id.playerView)
        webView = findViewById(R.id.tvWebView)

        configureSystemBars()
        initExoPlayer()
        initWebView()
        setupBackHandling()
        mainHandler.postDelayed(progressTicker, 1000L)
    }

    @Suppress("DEPRECATION")
    private fun configureSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.parseColor("#090B10")
        window.navigationBarColor = Color.parseColor("#111622")
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.isAppearanceLightStatusBars = false
        controller.isAppearanceLightNavigationBars = false
    }

    private fun initExoPlayer() {
        trackSelector = DefaultTrackSelector(this)
        exoPlayer = ExoPlayer.Builder(this)
            .setTrackSelector(trackSelector)
            .build()

        playerView.player = exoPlayer

        exoPlayer.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(playbackState: Int) {
                val status = when (playbackState) {
                    Player.STATE_BUFFERING -> "buffering"
                    Player.STATE_READY -> if (exoPlayer.playWhenReady) "playing" else "paused"
                    Player.STATE_ENDED -> "ended"
                    else -> "idle"
                }
                dispatchPlayerEvent(JSONObject().put("type", "state").put("status", status))
                if (playbackState == Player.STATE_READY) {
                    emitProgressNow()
                    emitCurrentTracks()
                }
            }

            override fun onTracksChanged(tracks: Tracks) {
                emitCurrentTracks()
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                val status = if (isPlaying) "playing" else "paused"
                dispatchPlayerEvent(JSONObject().put("type", "state").put("status", status))
            }

            override fun onPlayerError(error: PlaybackException) {
                // Nunca expor URL/credenciais no erro enviado para a UI
                dispatchPlayerEvent(
                    JSONObject()
                        .put("type", "error")
                        .put("errorMessage", "Erro Media3 (${error.errorCodeName})")
                )
            }
        })
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    private fun initWebView() {
        webView.setBackgroundColor(Color.TRANSPARENT)
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        webView.isVerticalScrollBarEnabled = false
        webView.isHorizontalScrollBarEnabled = false
        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.webViewClient = object : WebViewClient() {
            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true &&
                    !hasFallenBackToLocal &&
                    request.url.toString().startsWith(OTA_URL)
                ) {
                    hasFallenBackToLocal = true
                    view?.loadUrl(LOCAL_ASSET_URL)
                }
            }

            override fun onReceivedHttpError(
                view: WebView?,
                request: WebResourceRequest?,
                errorResponse: WebResourceResponse?
            ) {
                super.onReceivedHttpError(view, request, errorResponse)
                if (request?.isForMainFrame == true &&
                    !hasFallenBackToLocal &&
                    request.url.toString().startsWith(OTA_URL) &&
                    (errorResponse?.statusCode ?: 500) >= 400
                ) {
                    hasFallenBackToLocal = true
                    view?.loadUrl(LOCAL_ASSET_URL)
                }
            }
        }
        webView.webChromeClient = WebChromeClient()
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            allowFileAccessFromFileURLs = true
            allowUniversalAccessFromFileURLs = true
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true
            textZoom = 100
        }

        webView.addJavascriptInterface(AndroidPlayerBridge(), "AndroidTvPlayer")
        webView.addJavascriptInterface(SecureKeystoreBridge(this), "AndroidTvBridge")
        webView.addJavascriptInterface(AndroidHttpBridge(), "AndroidTvHttp")
        webView.addJavascriptInterface(AndroidUpdaterBridge(), "AndroidTvUpdater")

        // Carrega UI OTA hospedada (com fallback instantâneo para bundle local em assets/www)
        webView.loadUrl(OTA_URL)
    }

    private fun emitProgressNow() {
        if (!::exoPlayer.isInitialized) return
        val posSec = exoPlayer.currentPosition.coerceAtLeast(0L) / 1000.0
        val durSec = if (exoPlayer.duration > 0) exoPlayer.duration / 1000.0 else 0.0
        val bufPct = exoPlayer.bufferedPercentage
        dispatchPlayerEvent(
            JSONObject()
                .put("type", "progress")
                .put("currentTime", posSec)
                .put("duration", durSec)
                .put("bufferedPercent", bufPct)
        )
    }

    private fun emitCurrentTracks() {
        if (!::exoPlayer.isInitialized) return
        val audioArray = JSONArray()
        val subtitleArray = JSONArray()
        var audioIndex = 0
        var subIndex = 0
        var anySubSelected = false

        for (group in exoPlayer.currentTracks.groups) {
            when (group.type) {
                C.TRACK_TYPE_AUDIO -> {
                    for (i in 0 until group.length) {
                        val fmt = group.getTrackFormat(i)
                        val label = fmt.label ?: fmt.language?.uppercase() ?: "Áudio ${audioIndex + 1}"
                        audioArray.put(
                            JSONObject()
                                .put("id", audioIndex)
                                .put("label", label)
                                .put("language", fmt.language ?: "")
                                .put("active", group.isTrackSelected(i))
                        )
                        audioIndex += 1
                    }
                }
                C.TRACK_TYPE_TEXT -> {
                    for (i in 0 until group.length) {
                        val fmt = group.getTrackFormat(i)
                        val selected = group.isTrackSelected(i)
                        if (selected) anySubSelected = true
                        val label = fmt.label ?: fmt.language?.uppercase() ?: "Legenda ${subIndex + 1}"
                        subtitleArray.put(
                            JSONObject()
                                .put("id", subIndex)
                                .put("label", label)
                                .put("language", fmt.language ?: "")
                                .put("active", selected)
                        )
                        subIndex += 1
                    }
                }
            }
        }

        val finalSubtitles = JSONArray()
        if (subtitleArray.length() > 0) {
            finalSubtitles.put(
                JSONObject()
                    .put("id", -1)
                    .put("label", "Desativada")
                    .put("active", !anySubSelected)
            )
            for (i in 0 until subtitleArray.length()) {
                finalSubtitles.put(subtitleArray.getJSONObject(i))
            }
        }

        dispatchPlayerEvent(
            JSONObject()
                .put("type", "tracks")
                .put("audioTracks", audioArray)
                .put("subtitleTracks", finalSubtitles)
        )
    }

    private fun dispatchPlayerEvent(payload: JSONObject) {
        val script = "window.__onAndroidPlayerEvent && window.__onAndroidPlayerEvent($payload);"
        mainHandler.post {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(script, null)
            }
        }
    }

    private fun dispatchUpdateEvent(payload: JSONObject) {
        val script = "window.__onAndroidUpdateEvent && window.__onAndroidUpdateEvent($payload);"
        mainHandler.post {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(script, null)
            }
        }
    }

    private fun setupBackHandling() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!::webView.isInitialized) {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    return
                }
                webView.evaluateJavascript(
                    "(function(){var e=new KeyboardEvent('keydown',{key:'Escape',keyCode:27,cancelable:true});return !window.dispatchEvent(e);})()"
                ) { handled ->
                    if (handled != "true") {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })
    }

    override fun onStop() {
        super.onStop()
        if (::exoPlayer.isInitialized) {
            exoPlayer.pause()
        }
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(progressTicker)
        if (::exoPlayer.isInitialized) {
            exoPlayer.release()
        }
        if (::webView.isInitialized) {
            webView.destroy()
        }
        super.onDestroy()
    }

    private fun setImmersiveFullscreen(enabled: Boolean) {
        WindowCompat.setDecorFitsSystemWindows(window, !enabled)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        if (enabled) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            controller.hide(WindowInsetsCompat.Type.systemBars())
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            controller.show(WindowInsetsCompat.Type.systemBars())
        }
    }

    inner class AndroidPlayerBridge {
        @JavascriptInterface
        fun load(url: String, _title: String, isLive: Boolean, startPositionMs: Long) {
            mainHandler.post {
                if (BuildConfig.DEVICE_MODE == "mobile") {
                    requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                }
                setImmersiveFullscreen(true)
                playerView.visibility = View.VISIBLE
                webView.evaluateJavascript(
                    "document.documentElement.classList.add('native-player-active');document.body.classList.add('native-player-active');document.documentElement.style.background='transparent';document.body.style.background='transparent';",
                    null
                )
                val mediaItem = MediaItem.fromUri(url)
                exoPlayer.setMediaItem(mediaItem)
                exoPlayer.prepare()
                if (!isLive && startPositionMs > 0) {
                    exoPlayer.seekTo(startPositionMs)
                }
                exoPlayer.playWhenReady = true
            }
        }

        @JavascriptInterface
        fun play() {
            mainHandler.post { exoPlayer.play() }
        }

        @JavascriptInterface
        fun pause() {
            mainHandler.post { exoPlayer.pause() }
        }

        @JavascriptInterface
        fun seekTo(positionMs: Long) {
            mainHandler.post {
                exoPlayer.seekTo(positionMs.coerceAtLeast(0L))
                emitProgressNow()
            }
        }

        @JavascriptInterface
        fun setPlaybackRate(rate: Float) {
            mainHandler.post {
                exoPlayer.setPlaybackSpeed(rate.coerceIn(0.5f, 2.0f))
            }
        }

        @JavascriptInterface
        @OptIn(UnstableApi::class)
        fun setAspectMode(mode: String) {
            mainHandler.post {
                playerView.resizeMode = when (mode) {
                    "cover" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
                    "fill" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
                    else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
                }
            }
        }

        @JavascriptInterface
        fun setMuted(muted: Boolean) {
            mainHandler.post { exoPlayer.volume = if (muted) 0f else 1f }
        }

        @JavascriptInterface
        fun setAudioTrack(trackIndex: Int) {
            mainHandler.post {
                trackSelector.parameters = trackSelector.buildUponParameters()
                    .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, trackIndex < 0)
                    .build()
            }
        }

        @JavascriptInterface
        fun setSubtitleTrack(trackIndex: Int) {
            mainHandler.post {
                trackSelector.parameters = trackSelector.buildUponParameters()
                    .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, trackIndex < 0)
                    .build()
            }
        }

        @JavascriptInterface
        fun stop() {
            mainHandler.post {
                exoPlayer.stop()
                exoPlayer.clearMediaItems()
                playerView.visibility = View.GONE
                setImmersiveFullscreen(false)
                if (BuildConfig.DEVICE_MODE == "mobile") {
                    requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                }
                webView.evaluateJavascript(
                    "document.documentElement.classList.remove('native-player-active');document.body.classList.remove('native-player-active');document.documentElement.style.background='';document.body.style.background='';",
                    null
                )
            }
        }
    }

    inner class AndroidHttpBridge {
        @JavascriptInterface
        fun get(url: String, timeoutMs: Int): String {
            val trimmed = url.trim()
            if (!trimmed.startsWith("http://", ignoreCase = true) &&
                !trimmed.startsWith("https://", ignoreCase = true)
            ) {
                return JSONObject()
                    .put("ok", false)
                    .put("status", 0)
                    .put("body", "")
                    .put("error", "Protocolo HTTP/HTTPS inválido.")
                    .toString()
            }

            val safeTimeout = timeoutMs.coerceIn(3000, 30000)
            var connection: HttpURLConnection? = null
            return try {
                connection = (URL(trimmed).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = safeTimeout
                    readTimeout = safeTimeout
                    instanceFollowRedirects = true
                    setRequestProperty("Accept", "application/json")
                }

                val status = connection.responseCode
                val ok = status in 200..299
                val stream = if (ok) connection.inputStream else connection.errorStream
                val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""

                JSONObject()
                    .put("ok", ok)
                    .put("status", status)
                    .put("body", body)
                    .put("error", if (ok) "" else "Servidor retornou HTTP $status")
                    .toString()
            } catch (_: Exception) {
                // Nunca expor URL ou credenciais em mensagens de erro
                JSONObject()
                    .put("ok", false)
                    .put("status", 0)
                    .put("body", "")
                    .put("error", "Falha na comunicação com o servidor Xtream Codes.")
                    .toString()
            } finally {
                connection?.disconnect()
            }
        }
    }

    inner class AndroidUpdaterBridge {
        @JavascriptInterface
        fun getVersionCode(): Int {
            return try {
                val info = packageManager.getPackageInfo(packageName, 0)
                PackageInfoCompat.getLongVersionCode(info).toInt()
            } catch (_: Exception) {
                1
            }
        }

        @JavascriptInterface
        fun getVersionName(): String {
            return try {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
            } catch (_: Exception) {
                "1.0.0"
            }
        }

        @JavascriptInterface
        fun getDeviceMode(): String = BuildConfig.DEVICE_MODE

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String) {
            val trimmed = apkUrl.trim()
            if (!trimmed.startsWith("https://", ignoreCase = true)) {
                dispatchUpdateEvent(
                    JSONObject()
                        .put("type", "error")
                        .put("message", "Endereço de atualização inválido.")
                )
                return
            }

            if (!isDownloadingUpdate.compareAndSet(false, true)) {
                return
            }

            Thread {
                var connection: HttpURLConnection? = null
                try {
                    dispatchUpdateEvent(JSONObject().put("type", "progress").put("percent", 0))

                    connection = (URL(trimmed).openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 15000
                        readTimeout = 30000
                        instanceFollowRedirects = true
                    }

                    val status = connection.responseCode
                    if (status !in 200..299) {
                        throw IllegalStateException("HTTP $status")
                    }

                    val totalBytes = connection.contentLengthLong
                    val apkFile = File(cacheDir, "vortex-update.apk")
                    var downloaded = 0L
                    var lastPercent = 0

                    BufferedInputStream(connection.inputStream).use { input ->
                        FileOutputStream(apkFile).use { output ->
                            val buffer = ByteArray(16 * 1024)
                            while (true) {
                                val read = input.read(buffer)
                                if (read == -1) break
                                output.write(buffer, 0, read)
                                downloaded += read
                                if (totalBytes > 0) {
                                    val percent = ((downloaded * 100) / totalBytes).toInt().coerceIn(0, 99)
                                    if (percent > lastPercent) {
                                        lastPercent = percent
                                        dispatchUpdateEvent(
                                            JSONObject()
                                                .put("type", "progress")
                                                .put("percent", percent)
                                        )
                                    }
                                }
                            }
                            output.flush()
                        }
                    }

                    dispatchUpdateEvent(JSONObject().put("type", "progress").put("percent", 100))

                    mainHandler.post {
                        try {
                            val uri = FileProvider.getUriForFile(
                                this@MainActivity,
                                "$packageName.fileprovider",
                                apkFile
                            )
                            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                                setDataAndType(uri, "application/vnd.android.package-archive")
                                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                            }
                            startActivity(installIntent)
                            dispatchUpdateEvent(JSONObject().put("type", "ready"))
                        } catch (_: Exception) {
                            dispatchUpdateEvent(
                                JSONObject()
                                    .put("type", "error")
                                    .put("message", "Não foi possível abrir o instalador do APK.")
                            )
                        }
                    }
                } catch (_: Exception) {
                    dispatchUpdateEvent(
                        JSONObject()
                            .put("type", "error")
                            .put("message", "Falha ao baixar a atualização. Tente novamente.")
                    )
                } finally {
                    connection?.disconnect()
                    isDownloadingUpdate.set(false)
                }
            }.start()
        }
    }
}
