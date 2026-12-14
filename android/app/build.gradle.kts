plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
/* SANTA_BUNDLE=1 builds the side-by-side test app: its own id and name, with the page of this branch packed inside. */
val bundled = System.getenv("SANTA_BUNDLE") == "1"
android {
    namespace = "app.cheekysanta"
    compileSdk = 35
    defaultConfig {
        applicationId = "app.cheekysanta"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "0." + (System.getenv("GITHUB_RUN_NUMBER") ?: "1")
        ndk { abiFilters += listOf("arm64-v8a") }
        if (bundled) applicationIdSuffix = ".v8"
        resValue("string", "app_name", if (bundled) "Cheeky Santa V8" else "Cheeky Santa")
        resValue("string", "test_name", if (bundled) "Santa Line Test V8" else "Santa Line Test")
        buildConfigField("boolean", "BUNDLED", bundled.toString())
    }
    signingConfigs {
        /* A fixed sideload key so each new build installs over the last one. Not a Play Store key. */
        create("sideload") {
            storeFile = file("../sideload.keystore")
            storePassword = "android"
            keyAlias = "sideload"
            keyPassword = "android"
        }
    }
    buildTypes {
        debug { signingConfig = signingConfigs.getByName("sideload") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { buildConfig = true }
    lint { abortOnError = false; checkReleaseBuilds = false }
}
dependencies {
    implementation("io.elevenlabs:elevenlabs-android:0.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("androidx.webkit:webkit:1.12.1")
}
