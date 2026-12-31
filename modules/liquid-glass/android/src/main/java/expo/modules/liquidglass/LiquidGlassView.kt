package expo.modules.liquidglass

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView
import kotlin.math.max
import kotlin.math.min

/**
 * Small native glass highlight. Background refraction is handled by BlurView;
 * this view adds restrained tint, a diagonal sheen and a fine rounded rim.
 */
class LiquidGlassView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  var intensity: Float = 0.45f
    set(value) {
      field = clamp(value)
      invalidate()
    }

  var cornerRadius: Float = 20f
    set(value) {
      field = max(0f, value) * resources.displayMetrics.density
      invalidate()
    }

  var chromatic: Float = 0.28f
    set(value) {
      field = clamp(value)
      invalidate()
    }

  var tint: FloatArray = floatArrayOf(0.91f, 0.78f, 0.48f)
    set(value) {
      field = normalize(value, field)
      invalidate()
    }

  var highlight: FloatArray = floatArrayOf(1f, 1f, 1f)
    set(value) {
      field = normalize(value, field)
      invalidate()
    }

  private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG)
  private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    style = Paint.Style.STROKE
    strokeWidth = resources.displayMetrics.density
  }
  private val rect = RectF()
  private val clipPath = Path()

  init {
    setWillNotDraw(false)
    setLayerType(LAYER_TYPE_HARDWARE, null)
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (width <= 0 || height <= 0) return

    rect.set(0f, 0f, width.toFloat(), height.toFloat())
    val radius = min(cornerRadius, min(width, height) * 0.5f)
    clipPath.reset()
    clipPath.addRoundRect(rect, radius, radius, Path.Direction.CW)

    val save = canvas.save()
    canvas.clipPath(clipPath)

    val base = toColor(tint, (0.075f + intensity * 0.075f))
    val glow = blend(base, toColor(highlight, 0.22f), 0.28f + intensity * 0.12f)
    val low = toColor(tint, 0.035f)
    fillPaint.shader = LinearGradient(
      0f, 0f, width.toFloat(), height.toFloat(),
      intArrayOf(glow, base, low),
      floatArrayOf(0f, 0.48f, 1f),
      Shader.TileMode.CLAMP
    )
    canvas.drawRoundRect(rect, radius, radius, fillPaint)
    fillPaint.shader = null

    // A very fine diagonal reflection, not a bright neon streak.
    val sheenAlpha = (10 + intensity * 22).toInt().coerceIn(0, 40)
    rimPaint.shader = LinearGradient(
      0f, 0f, width.toFloat(), min(height.toFloat(), width.toFloat() * 0.28f),
      intArrayOf(
        Color.argb(sheenAlpha, channel(highlight[0]), channel(highlight[1]), channel(highlight[2])),
        Color.argb(0, channel(highlight[0]), channel(highlight[1]), channel(highlight[2]))
      ),
      null,
      Shader.TileMode.CLAMP
    )
    val sheenY = resources.displayMetrics.density * 1.4f
    canvas.drawLine(radius, sheenY, width - radius, sheenY, rimPaint)
    rimPaint.shader = null

    val rimAlpha = (26 + intensity * 26).toInt().coerceIn(20, 58)
    rimPaint.color = Color.argb(rimAlpha, channel(highlight[0]), channel(highlight[1]), channel(highlight[2]))
    canvas.drawRoundRect(
      rect.left + 0.5f,
      rect.top + 0.5f,
      rect.right - 0.5f,
      rect.bottom - 0.5f,
      radius,
      radius,
      rimPaint
    )
    canvas.restoreToCount(save)
  }

  private fun clamp(value: Float): Float = min(1f, max(0f, if (value.isFinite()) value else 0f))

  private fun normalize(value: FloatArray, fallback: FloatArray): FloatArray =
    if (value.size >= 3) FloatArray(3) { i -> clamp(value[i]) } else fallback

  private fun channel(value: Float): Int = (clamp(value) * 255f).toInt().coerceIn(0, 255)

  private fun toColor(rgb: FloatArray, alpha: Float): Int =
    Color.argb(channel(alpha), channel(rgb[0]), channel(rgb[1]), channel(rgb[2]))

  private fun blend(from: Int, to: Int, amount: Float): Int {
    val t = clamp(amount)
    val inverse = 1f - t
    return Color.argb(
      (Color.alpha(from) * inverse + Color.alpha(to) * t).toInt(),
      (Color.red(from) * inverse + Color.red(to) * t).toInt(),
      (Color.green(from) * inverse + Color.green(to) * t).toInt(),
      (Color.blue(from) * inverse + Color.blue(to) * t).toInt()
    )
  }
}
