# Preserva métodos @JavascriptInterface no build Release (R8/ProGuard)
-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class br.com.suaempresa.iptv.SecureKeystoreBridge { *; }
-keep class br.com.suaempresa.iptv.MainActivity$AndroidPlayerBridge { *; }
-keep class br.com.suaempresa.iptv.MainActivity$AndroidHttpBridge { *; }
-keep class br.com.suaempresa.iptv.MainActivity$AndroidUpdaterBridge { *; }
