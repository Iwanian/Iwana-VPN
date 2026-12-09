plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "ir.iwana.vpn"
    compileSdk = 34

    defaultConfig {
        applicationId = "ir.iwana.vpn"
        minSdk = 23
        targetSdk = 33
        versionCode = 2
        versionName = "1.0.1"
    }

    signingConfigs {
        create("iwana") {
            // پیش‌فرض: کلید داخل ریپو (android/iwana-dev.keystore)؛ با Secrets گیت‌هاب می‌شود کلید خودتان را گذاشت (راهنما در BUILD-ANDROID-FA.md)
            enableV1Signing = true
            enableV2Signing = true
            storeFile = file(System.getenv("KS_PATH") ?: "../iwana-dev.keystore")
            storePassword = System.getenv("KS_PASS") ?: "iwana-dev-pass"
            keyAlias = System.getenv("KS_ALIAS") ?: "iwana"
            keyPassword = System.getenv("KS_PASS") ?: "iwana-dev-pass"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.getByName("iwana")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }

    // هسته‌های کمکی (lib*.so اجرایی) باید روی دیسک استخراج و دست‌نخورده بمانند
    // فقط یک فایل یونیورسال (همهٔ معماری‌ها)
    splits {
        abi {
            isEnable = true
            reset()
            include("arm64-v8a", "armeabi-v7a")
            isUniversalApk = true
        }
    }

    packaging {
        jniLibs {
            useLegacyPackaging = true
            keepDebugSymbols += listOf("**/libmasterdns.so", "**/libcottendns.so", "**/libstormdns.so", "**/libsoar.so", "**/libsingbox.so")
        }
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core-ktx:1.13.1")
    // هستهٔ Xray (خروجی gomobile از android/core)؛ ورکفلو آن را می‌سازد
    implementation(files("libs/iwanacore.aar"))
    // کتابخانهٔ رسمی سایفون (gomobile با نام‌های جابه‌جاشده تا با Xray تداخل نکند)؛ ورک‌فلو دانلودش می‌کند
}
