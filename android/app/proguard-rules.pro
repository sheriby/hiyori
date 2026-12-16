# Hiyori Android R8 / ProGuard keep rules

# Keep Hiyori custom Capacitor plugins, activity, and foreground media service
-keep class app.hiyori.study.** { *; }

# Keep Capacitor bridge, plugin annotations, and reflected @PluginMethod / @JavascriptInterface members
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Keep Capacitor official plugins loaded via reflection
-keep class com.capacitorjs.plugins.** { *; }
