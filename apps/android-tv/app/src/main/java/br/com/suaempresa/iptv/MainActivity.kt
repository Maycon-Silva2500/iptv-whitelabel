package br.com.suaempresa.iptv

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import androidx.media3.ui.PlayerView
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

        initExoPlayer()
        initWebView()
        mainHandler.postDelayed(progressTicker, 1000L)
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
        }

        webView.addJavascriptInterface(AndroidPlayerBridge(), "AndroidTvPlayer")
        webView.addJavascriptInterface(SecureKeystoreBridge(this), "AndroidTvBridge")

        // Carrega o bundle compilado de apps/web-tv/dist copiado para app/src/main/assets/www/
        webView.loadUrl("file:///android_asset/www/index.html")
    }

    private fun dispatchPlayerEvent(payload: JSONObject) {
        val script = "window.__onAndroidPlayerEvent && window.__onAndroidPlayerEvent($payload);"
        mainHandler.post {
            webView.evaluateJavascript(script, null)
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK && event.action == KeyEvent.ACTION_DOWN) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27 }));",
                null
            )
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onStop() {
        super.onStop()
        exoPlayer.pause()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(progressTicker)
        exoPlayer.release()
        webView.destroy()
        super.onDestroy()
    }

    private fun setImmersiveFullscreen(enabled: Boolean) {
        WindowCompat.setDecorFitsSystemWindows(window, !enabled)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        if (enabled) {
            controller.hide(WindowInsetsCompat.Type.systemBars())
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        } else {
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
                    "document.documentElement.style.background='transparent';document.body.style.background='transparent';",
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
            mainHandler.post { exoPlayer.seekTo(positionMs.coerceAtLeast(0L)) }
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
                    "document.documentElement.style.background='';document.body.style.background='';",
                    null
                )
            }
        }
    }
}
