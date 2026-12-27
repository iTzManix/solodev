import java.util.Properties

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.compose.compiler)
  alias(libs.plugins.kotlin.serialization)
}

val localProps = Properties().apply {
  val f = rootProject.file("local.properties")
  if (f.exists()) f.inputStream().use { load(it) }
}

fun localProp(key: String, fallback: String = ""): String =
  (localProps.getProperty(key) ?: System.getenv(key) ?: fallback)
    .replace("\\", "\\\\")
    .replace("\"", "\\\"")

android {
  namespace = "com.solodev.app"
  compileSdk = 37
  defaultConfig {
    applicationId = "com.solodev.app"
    minSdk = 26
    targetSdk = 37
    versionCode = 1
    versionName = "1.0"

    buildConfigField("String", "AMPLIFY_BACKEND_URL", "\"${localProp("AMPLIFY_BACKEND_URL")}\"")
    buildConfigField("String", "AMPLIFY_BACKEND_PUBLISHABLE_KEY", "\"${localProp("AMPLIFY_BACKEND_PUBLISHABLE_KEY")}\"")
    buildConfigField("String", "SOLODEV_WEB_URL", "\"${localProp("SOLODEV_WEB_URL", "https://solodev.amplify.app")}\"")
  }

  val releaseStoreFile = localProp("RELEASE_STORE_FILE").takeIf { it.isNotBlank() }?.let { path ->
    val f = file(path)
    if (f.exists()) f else rootProject.file(path).takeIf { it.exists() }
  }

  signingConfigs {
    if (releaseStoreFile != null) {
      create("release") {
        storeFile = releaseStoreFile
        storePassword = localProp("RELEASE_STORE_PASSWORD")
        keyAlias = localProp("RELEASE_KEY_ALIAS")
        keyPassword = localProp("RELEASE_KEY_PASSWORD")
      }
    }
  }

  buildTypes {
    release {
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      if (releaseStoreFile != null) {
        signingConfig = signingConfigs.getByName("release")
      }
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
  }
  buildFeatures {
    compose = true
    aidl = false
    buildConfig = true
    shaders = false
  }

  packaging {
    resources {
      excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
  }
}

kotlin {
  jvmToolchain(17)
}

dependencies {
  val composeBom = platform(libs.androidx.compose.bom)
  implementation(composeBom)
  androidTestImplementation(composeBom)

  // Core Android dependencies
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.activity.compose)

  // Arch Components
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.viewmodel.compose)

  // Compose
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.material.icons.extended)

  // Networking & Serialization
  implementation(libs.okhttp)
  implementation(libs.kotlinx.serialization.json)

  // CameraX & ML Kit Barcode Scanning (Fase A4: Nutrición)
  implementation(libs.androidx.camera.core)
  implementation(libs.androidx.camera.camera2)
  implementation(libs.androidx.camera.lifecycle)
  implementation(libs.androidx.camera.view)
  implementation(libs.mlkit.barcode.scanning)

  // Biometric & Jetpack Glance (Fase A5)
  implementation(libs.androidx.biometric)
  implementation(libs.androidx.glance.appwidget)
  implementation(libs.androidx.glance.material3)
  // Tooling
  debugImplementation(libs.androidx.compose.ui.tooling)
  // Instrumented tests
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  debugImplementation(libs.androidx.compose.ui.test.manifest)

  // Local tests: jUnit, coroutines, Android runner
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)

  // Instrumented tests: jUnit rules and runners
  androidTestImplementation(libs.androidx.test.core)
  androidTestImplementation(libs.androidx.test.ext.junit)
  androidTestImplementation(libs.androidx.test.runner)
  androidTestImplementation(libs.androidx.test.espresso.core)

  // Navigation
  implementation(libs.androidx.navigation3.ui)
  implementation(libs.androidx.navigation3.runtime)
  implementation(libs.androidx.lifecycle.viewmodel.navigation3)
}
