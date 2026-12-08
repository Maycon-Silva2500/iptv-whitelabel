plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "br.com.suaempresa.iptv"
    compileSdk = 35

    defaultConfig {
        applicationId = "br.com.suaempresa.iptv"
        minSdk = 24
        targetSdk = 35
        versionCode = 5
        versionName = "1.3.0"
    }

    buildFeatures {
        buildConfig = true
    }

    flavorDimensions += "device"
    productFlavors {
        create("tv") {
            dimension = "device"
            applicationIdSuffix = ".tv"
            resValue("string", "app_name", "VORTEX STREAM TV")
            buildConfigField("String", "DEVICE_MODE", "\"tv\"")
        }
        create("mobile") {
            dimension = "device"
            resValue("string", "app_name", "VORTEX STREAM")
            buildConfigField("String", "DEVICE_MODE", "\"mobile\"")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.leanback:leanback:1.0.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")

    // Jetpack Media3 / ExoPlayer com suporte nativo a HLS, TS, MP4 e MKV
    val media3Version = "1.5.0"
    implementation("androidx.media3:media3-exoplayer:$media3Version")
    implementation("androidx.media3:media3-exoplayer-hls:$media3Version")
    implementation("androidx.media3:media3-ui:$media3Version")
}
