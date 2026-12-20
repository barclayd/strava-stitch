package com.barksoft.stitch

import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import androidx.core.net.toUri
import com.barksoft.stitch.StitchDesign as D

fun Context.browse(url: String) {
    try {
        startActivity(
            Intent(Intent.ACTION_VIEW, url.toUri()).addCategory(Intent.CATEGORY_BROWSABLE)
        )
    } catch (_: Exception) {
        Toast.makeText(this, "Open a browser to continue.", Toast.LENGTH_SHORT).show()
    }
}

@Composable fun Space(h: Int) = Spacer(Modifier.height(h.dp))

@Composable fun Rule() = HorizontalDivider(color = D.line)

@Composable
fun Copy(
    value: String,
    size: Int = 13,
    color: Color = D.caption,
    weight: Int = 400,
    line: Float = size * 1.55f,
    tracking: Float = 0f,
    modifier: Modifier = Modifier,
    align: TextAlign = TextAlign.Start,
    lines: Int = Int.MAX_VALUE,
) =
    Text(
        value,
        modifier,
        color,
        fontSize = size.sp,
        fontWeight = FontWeight(weight),
        fontFamily = D.font,
        lineHeight = line.sp,
        letterSpacing = tracking.sp,
        textAlign = align,
        maxLines = lines,
        overflow = TextOverflow.Ellipsis,
    )

@Composable
fun Heading(value: String, size: Int = 18) =
    Copy(value, size, D.ink, 600, size * 1.27f, -size * 0.025f, Modifier.semantics { heading() })

@Composable
fun Link(value: String, modifier: Modifier = Modifier, color: Color = D.green, onTap: () -> Unit) {
    Box(
        modifier.heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onTap),
        contentAlignment = Alignment.CenterStart,
    ) {
        Text(
            value,
            color = color,
            fontFamily = D.font,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            lineHeight = 19.sp,
            textDecoration = TextDecoration.Underline,
        )
    }
}

@Composable
fun Action(
    value: String,
    enabled: Boolean = true,
    outline: Boolean = false,
    loading: Boolean = false,
    onTap: () -> Unit,
) {
    val active = enabled && !loading
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val scale by
        animateFloatAsState(if (pressed) .98f else 1f, tween(D.pressMillis, easing = D.ease))
    val shape = RoundedCornerShape(D.buttonRadius)
    val tint =
        when {
            !active -> D.disabledText
            outline -> D.ink
            else -> D.white
        }
    Row(
        Modifier.fillMaxWidth()
            .scale(scale)
            .clip(shape)
            .background(
                when {
                    !active -> D.disabled
                    outline -> D.paper
                    else -> D.ink
                }
            )
            .then(if (outline && active) Modifier.border(1.dp, D.border, shape) else Modifier)
            .clickable(
                interactionSource = source,
                indication = null,
                enabled = active,
                role = Role.Button,
                onClick = onTap,
            )
            .heightIn(min = D.buttonHeight)
            .padding(horizontal = 18.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (loading)
            CircularProgressIndicator(Modifier.size(16.dp), color = tint, strokeWidth = 2.dp)
        if (value.endsWith("→") && !outline) {
            Copy(
                value.dropLast(1).trimEnd(),
                D.buttonSize.value.toInt(),
                tint,
                600,
                18.2f,
                modifier = Modifier.weight(1f),
            )
            Copy("→", 16, tint, 500, 18.2f)
        } else Copy(value, D.buttonSize.value.toInt(), tint, 600, 18.2f, align = TextAlign.Center)
    }
}

@Composable
fun Connect(model: StitchModel, placement: String) {
    val context = LocalContext.current
    BoxWithConstraints(
        Modifier.heightIn(min = 48.dp).clickable(role = Role.Button, enabled = !model.busy) {
            model.connect(placement, context::browse)
        },
        contentAlignment = Alignment.Center,
    ) {
        val screen = LocalWindowInfo.current.containerSize.width / LocalDensity.current.density
        val width = if (placement == "header") (screen * .48f).coerceIn(156f, 208f).dp else 237.dp
        Image(
            painterResource(R.drawable.strava_connect),
            "Connect with Strava",
            Modifier.width(minOf(width, maxWidth)).aspectRatio(237f / 48),
        )
    }
}

@Composable
fun Panel(
    color: Color = D.paper,
    border: Color = D.line,
    inset: Int = 20,
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(D.panelRadius)
    Column(
        Modifier.fillMaxWidth()
            .clip(shape)
            .background(color)
            .border(1.dp, border, shape)
            .padding(inset.dp),
        content = content,
    )
}

@Composable
fun Banner(value: String, problem: Boolean = false) {
    val shape = RoundedCornerShape(D.buttonRadius)
    Copy(
        value,
        13,
        if (problem) D.danger else D.green,
        500,
        20f,
        modifier =
            Modifier.fillMaxWidth()
                .semantics { liveRegion = LiveRegionMode.Polite }
                .background(if (problem) D.warning else D.note, shape)
                .border(1.dp, if (problem) D.warningBorder else D.selectedBorder, shape)
                .padding(14.dp),
    )
    Space(14)
}

@Composable
fun Input(
    text: String,
    label: String,
    placeholder: String = "",
    multiline: Boolean = false,
    enabled: Boolean = true,
    edit: (String) -> Unit,
) {
    val shape = RoundedCornerShape(if (placeholder.isEmpty()) D.fieldRadius else D.searchRadius)
    if (placeholder.isEmpty()) {
        Copy(label, 12, D.ink, 600)
        Space(7)
    }
    BasicTextField(
        text,
        edit,
        Modifier.fillMaxWidth()
            .semantics { contentDescription = label }
            .background(if (placeholder.isEmpty()) D.paper else D.search, shape)
            .border(1.dp, D.fieldBorder, shape)
            .padding(horizontal = 13.dp, vertical = 12.dp),
        enabled = enabled,
        singleLine = !multiline,
        minLines = if (multiline) 4 else 1,
        textStyle =
            TextStyle(color = D.ink, fontFamily = D.font, fontSize = 14.sp, lineHeight = 21.sp),
        cursorBrush = SolidColor(D.green),
        decorationBox = { inner ->
            Box {
                if (text.isEmpty()) Copy(placeholder, 13)
                inner()
            }
        },
    )
}

@Composable
fun Tick(on: Boolean, locked: Boolean = false) {
    Canvas(Modifier.size(17.dp)) {
        val stroke = Stroke(width = 1.5.dp.toPx())
        if (locked) {
            drawArc(
                D.unavailable,
                180f,
                180f,
                false,
                Offset(5.dp.toPx(), 2.dp.toPx()),
                Size(7.dp.toPx(), 10.dp.toPx()),
                style = stroke,
            )
            drawRoundRect(
                D.unavailable,
                Offset(3.dp.toPx(), 7.dp.toPx()),
                Size(11.dp.toPx(), 8.dp.toPx()),
                CornerRadius(2.dp.toPx()),
                style = stroke,
            )
        } else {
            drawRoundRect(
                if (on) D.check else D.checkboxBorder,
                cornerRadius = CornerRadius(4.dp.toPx()),
                style = if (on) androidx.compose.ui.graphics.drawscope.Fill else Stroke(1.dp.toPx()),
            )
            if (on) {
                val path =
                    Path().apply {
                        moveTo(4.dp.toPx(), 8.dp.toPx())
                        lineTo(7.dp.toPx(), 11.dp.toPx())
                        lineTo(13.dp.toPx(), 5.dp.toPx())
                    }
                drawPath(
                    path,
                    D.white,
                    style = Stroke(1.6.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
                )
            }
        }
    }
}

@Composable
fun Check(value: Boolean, label: String, enabled: Boolean = true, change: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth()
            .heightIn(min = 48.dp)
            .semantics(mergeDescendants = true) {
                toggleableState = androidx.compose.ui.state.ToggleableState(value)
            }
            .clickable(enabled = enabled, role = Role.Checkbox) { change(!value) }
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(11.dp),
    ) {
        Tick(value)
        Copy(label, 12, D.body)
    }
}

@Composable
fun Ribbon() {
    Box(Modifier.size(184.dp).clipToBounds()) {
        Column(
            Modifier.requiredWidth(310.dp)
                .offset(x = 24.dp, y = 93.dp)
                .height(57.dp)
                .rotate(-45f)
                .shadow(4.dp)
                .background(D.green)
                .drawBehind {
                    val style = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 3.dp.toPx()))
                    listOf(7.dp.toPx(), size.height - 7.dp.toPx()).forEach {
                        drawLine(
                            D.note.copy(alpha = .8f),
                            Offset(0f, it),
                            Offset(size.width, it),
                            1.dp.toPx(),
                            pathEffect = style,
                        )
                    }
                },
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Copy("Free merging. Forever.", 14, D.white, 650, 16f, -.2f)
            Space(3)
            Copy("Merge in seconds", 11, D.note, 500, 13f, .6f)
        }
    }
}

@Composable
fun NoticeCard(age: String, dismiss: () -> Unit) {
    val shape = RoundedCornerShape(D.toastRadius)
    Row(
        Modifier.padding(12.dp)
            .widthIn(max = 390.dp)
            .fillMaxWidth()
            .shadow(8.dp, shape)
            .background(D.toast, shape)
            .border(1.dp, D.toastBorder, shape)
            .padding(start = 14.dp, end = 6.dp, top = 10.dp, bottom = 10.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Image(painterResource(R.drawable.toast_patch), null, Modifier.size(D.patchSize).rotate(-5f))
        Column(Modifier.weight(1f).padding(start = 10.dp)) {
            Copy("Someone stitched a route", 14, D.green, 750)
            Copy(age, 12, D.toastTime, 480)
        }
        Box(
            Modifier.size(44.dp)
                .clickable(
                    role = Role.Button,
                    onClickLabel = "Dismiss notification",
                    onClick = dismiss,
                ),
            contentAlignment = Alignment.Center,
        ) {
            Copy("×", 21, D.green)
        }
    }
}
