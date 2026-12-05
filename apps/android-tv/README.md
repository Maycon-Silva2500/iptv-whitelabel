# Android Mobile + Android TV / Fire TV (APK)

Este módulo gera um **APK universal** que funciona em celulares Android (toque + retrato/paisagem), Android TV, Google TV e Amazon Fire TV usando **Jetpack Media3 (ExoPlayer)** e **Android Keystore (AES-256 GCM)**.

## 1. Atualizar interface web dentro do APK
Na raiz do monorepo, rode:
```powershell
npm run build
npm run prepare:android
```
Isso copia o build de `apps/web-tv/dist` para `apps/android-tv/app/src/main/assets/www/`.

## 2. Gerar o arquivo `.apk`
1. Instale o **Android Studio** (inclui JDK 17 + Android SDK + Gradle).
2. Abra a pasta `apps/android-tv` no Android Studio.
3. Aguarde a sincronização do Gradle.
4. No menu superior, clique em **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
5. O arquivo `.apk` será gerado em:
   `apps/android-tv/app/build/outputs/apk/debug/app-debug.apk`
6. Envie o `.apk` para o celular (USB, WhatsApp, Drive) e instale.
