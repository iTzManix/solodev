# Keep kotlinx.serialization runtime & generated serializers
-keepattributes *Annotation*, InnerClasses, Signature
-dontnote kotlinx.serialization.AnnotationsKt

-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}

-keep,includedescriptorclasses class com.solodev.app.**$$serializer { *; }
-keepclassmembers class com.solodev.app.** {
    *** Companion;
}
-keepclasseswithmembers class com.solodev.app.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep class com.solodev.app.feature.** { *; }

# Optional TLS/compression dependencies referenced by OkHttp/Okio
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-dontwarn javax.annotation.**
