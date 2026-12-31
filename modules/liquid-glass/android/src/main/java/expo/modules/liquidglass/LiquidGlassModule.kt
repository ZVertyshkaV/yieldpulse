package expo.modules.liquidglass

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Local Expo module used by True Yieldi's glass surface.
 *
 * The actual background blur is provided by expo-blur. This module supplies
 * a lightweight native edge/highlight layer and reads Android 12+ dynamic
 * system colors. No external storage, network or account permissions needed.
 */
class LiquidGlassModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LiquidGlass")

    AsyncFunction("getMaterialYouColors") {
      val context = appContext.reactContext
      if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        unavailablePalette()
      } else {
        readMaterialYouColors(context)
      }
    }

    View(LiquidGlassView::class) {
      Prop("intensity") { view: LiquidGlassView, value: Double ->
        view.intensity = value.toFloat()
      }
      Prop("radius") { view: LiquidGlassView, value: Double ->
        view.cornerRadius = value.toFloat()
      }
      Prop("chromatic") { view: LiquidGlassView, value: Double ->
        view.chromatic = value.toFloat()
      }
      Prop("tint") { view: LiquidGlassView, value: List<Double> ->
        view.tint = value.map { it.toFloat() }.toFloatArray()
      }
      Prop("highlight") { view: LiquidGlassView, value: List<Double> ->
        view.highlight = value.map { it.toFloat() }.toFloatArray()
      }
    }
  }

  private fun unavailablePalette(): Map<String, Any> = mapOf(
    "available" to false,
    "dark" to false,
    "accent" to "#E8C77A",
    "accentContainer" to "#3A3323",
    "accent2" to "#5AD6A5",
    "neutral" to "#A5B6AA",
    "onAccent" to "#101812"
  )

  private fun readMaterialYouColors(context: Context): Map<String, Any> {
    val resources = context.resources
    val isDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
      Configuration.UI_MODE_NIGHT_YES

    @Suppress("DEPRECATION")
    fun systemColor(name: String): Int? {
      val id = resources.getIdentifier(name, "color", "android")
      if (id == 0) return null
      return try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) context.getColor(id)
        else resources.getColor(id)
      } catch (_: Exception) {
        null
      }
    }

    val accent = systemColor("system_accent1_600") ?: systemColor("system_accent1_500")
    val container = systemColor(if (isDark) "system_accent1_200" else "system_accent1_100")
      ?: systemColor("system_accent1_300")
    val accent2 = systemColor("system_accent2_600") ?: accent
    val neutral = systemColor(if (isDark) "system_neutral1_900" else "system_neutral1_50")
      ?: systemColor("system_neutral1_800")

    if (accent == null || container == null) return unavailablePalette()

    val onAccent = if (Color.luminance(accent) > 0.43f) Color.BLACK else Color.WHITE
    return mapOf(
      "available" to true,
      "dark" to isDark,
      "accent" to colorHex(accent),
      "accentContainer" to colorHex(container),
      "accent2" to colorHex(accent2 ?: accent),
      "neutral" to colorHex(neutral ?: container),
      "onAccent" to colorHex(onAccent)
    )
  }

  private fun colorHex(color: Int): String =
    String.format("#%06X", 0xFFFFFF and color)
}
