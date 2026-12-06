package br.com.suaempresa.iptv

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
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

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var playerView: PlayerView
    private lateinit var exoPlayer: ExoPlayer
    private lateinit var trackSelector: DefaultTrackSelector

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
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        webView.isVerticalScrollBarEnabled = false
        webView.isHorizontalScrollBarEnabled = false
        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.webViewClient = WebViewClient()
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

        // Carrega o bundle compilado de apps/web-tv/dist copiado para app/src/main/assets/www/
        webView.loadUrl("file:///android_asset/www/index.html")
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
            webView.evaluateJavascript(script, null)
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
                webView.evaluateJavascript(
                    "document.documentElement.classList.remove('native-player-active');document.body.classList.remove('native-player-active');document.documentElement.style.background='';document.body.style.background='';",
                    null
                )
            }
        }
    }
}
