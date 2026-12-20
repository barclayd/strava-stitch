// Generated from the web theme. Run node mobile/design/generate.ts to refresh.
package com.barksoft.stitch

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object StitchDesign {
    val ink = Color(0xFF242923)
    val muted = Color(0xFF777D75)
    val line = Color(0xFFE6E9E3)
    val green = Color(0xFF345E51)
    val orange = Color(0xFFD74B14)
    val paper = Color(0xFFFFFFFF)
    val brand = Color(0xFF385849)
    val selected = Color(0xFFF6F8F2)
    val selectedBorder = Color(0xFFDFE6D5)
    val unavailable = Color(0xFF707572)
    val disabled = Color(0xFFEFF1EC)
    val disabledText = Color(0xFF93998E)
    val border = Color(0xFFDCE0D8)
    val soft = Color(0xFFF4F6F0)
    val body = Color(0xFF53604C)
    val label = Color(0xFF63745A)
    val map = Color(0xFFF2F4EF)
    val mapBorder = Color(0xFFE9ECE5)
    val danger = Color(0xFF876236)
    val warning = Color(0xFFFFF8EF)
    val warningBorder = Color(0xFFEDDFC9)
    val success = Color(0xFF557D48)
    val white = Color(0xFFFFFFFF)
    val accent = Color(0xFF6E8166)
    val intro = Color(0xFF6B7562)
    val step = Color(0xFF5C6855)
    val stepBorder = Color(0xFFDCE3D7)
    val stepBackground = Color(0xFFE8EFE2)
    val check = Color(0xFF5A7650)
    val checkboxBorder = Color(0xFFD7DED0)
    val caption = Color(0xFF6B7562)
    val stats = Color(0xFF647058)
    val reason = Color(0xFF586354)
    val finish = Color(0xFFFBFCF9)
    val badge = Color(0xFFF0F2EC)
    val note = Color(0xFFEEF3E7)
    val demoBackground = Color(0xFFFAFBF8)
    val demoBorder = Color(0xFFEDF0E8)
    val search = Color(0xFFF7F8F5)
    val fieldBorder = Color(0xFFDFDFE8)
    val toast = Color(0xFFFCFDF8)
    val toastBorder = Color(0xFFDCE4D9)
    val toastTime = Color(0xFF566551)
    val dot = Color(0xFF829978)
    val stitching = Color(0xFFB9D1B7)

    val routes = listOf(Color(0xFF345E51), Color(0xFFE18C52), Color(0xFF776596), Color(0xFF4B7E96), Color(0xFF9A7439), Color(0xFF9A596C), Color(0xFF55758A), Color(0xFF888B41))
    val labels = listOf(Color(0xFF345E51), Color(0xFFA25726), Color(0xFF776596), Color(0xFF376680), Color(0xFF805D2B), Color(0xFF9A596C), Color(0xFF55758A), Color(0xFF666A2C))

    val gutter = 18.dp
    val buttonRadius = 7.dp
    val buttonHeight = 46.dp
    val panelRadius = 10.dp
    val searchRadius = 6.dp
    val fieldRadius = 4.dp
    val rowRadius = 6.dp
    val mapHeight = 300.dp
    val reviewMapHeight = 310.dp
    val rowPadding = 18.dp
    val headerHeight = 80.dp
    val stepSize = 24.dp
    val stepGap = 12.dp
    val toastRadius = 18.dp
    val patchSize = 43.dp
    val patchRadius = 13.dp
    val brandSize = 27.sp
    val heroSize = 39.sp
    val introSize = 12.sp
    val stepFontSize = 12.sp
    val buttonSize = 13.sp
    val statisticSize = 27.sp
    val reviewStatisticSize = 23.sp
    val rowTitleSize = 15.sp
    val headingSize = 16.sp
    val reviewSize = 31.sp

    const val pressMillis = 140
    val ease = CubicBezierEasing(0.23f, 1f, 0.32f, 1f)
    const val toastInMillis = 380
    val toastIn = CubicBezierEasing(0.2f, 0.86f, 0.22f, 1f)
    const val toastOutMillis = 220
    val toastOut = CubicBezierEasing(0.4f, 0f, 0.65f, 1f)

    @OptIn(ExperimentalTextApi::class)
    val font = FontFamily(listOf(400, 450, 480, 500, 550, 560, 600, 650, 700, 750).map { weight ->
        Font(
            R.font.dm_sans,
            weight = FontWeight(weight),
            variationSettings = FontVariation.Settings(FontVariation.weight(weight))
        )
    })
}
