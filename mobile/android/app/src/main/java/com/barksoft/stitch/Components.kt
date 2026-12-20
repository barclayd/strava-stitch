package com.barksoft.stitch

import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.animation.*
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.*
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.TextStyle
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

@Composable
fun compactHeight() =
    LocalWindowInfo.current.containerSize.height / LocalDensity.current.density < 785f

@Composable fun Space(h: Int) = Spacer(Modifier.height(h.dp))

@Composable fun Rule() = HorizontalDivider(color = D.line)

@Composable
fun Copy(
    value: String,
    size: Int = 14,
    color: Color = D.reason,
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
    TextButton(
        onTap,
        modifier,
        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 8.dp),
    ) {
        Copy(value, 14, color, 650)
    }
}

@Composable
fun Action(
    value: String,
    enabled: Boolean = true,
    outline: Boolean = false,
    loading: Boolean = false,
    icon: ImageVector? = null,
    onTap: () -> Unit,
) {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val scale by animateFloatAsState(if (pressed) .975f else 1f, tween(135, easing = D.ease))
    val modifier =
        Modifier.fillMaxWidth()
            .heightIn(min = if (outline || compactHeight()) 48.dp else 56.dp)
            .scale(scale)
    val content: @Composable RowScope.() -> Unit = {
        if (loading) {
            CircularProgressIndicator(
                Modifier.size(18.dp),
                strokeWidth = 2.dp,
                color = LocalContentColor.current,
            )
            Spacer(Modifier.width(10.dp))
        }
        Copy(
            value,
            if (outline) 14 else 16,
            LocalContentColor.current,
            650,
            21f,
            align = TextAlign.Center,
            modifier = Modifier.weight(1f, false),
        )
        if (icon != null && !loading) {
            Spacer(Modifier.width(10.dp))
            Icon(icon, null, Modifier.size(21.dp))
        }
    }
    if (outline)
        OutlinedButton(
            onTap,
            modifier,
            enabled && !loading,
            interactionSource = source,
            content = content,
        )
    else
        Button(
            onTap,
            modifier,
            enabled && !loading,
            colors =
                ButtonDefaults.buttonColors(
                    disabledContainerColor = D.line,
                    disabledContentColor = D.reason,
                ),
            interactionSource = source,
            content = content,
        )
}

@Composable
fun Connect(model: StitchModel, placement: String) {
    val context = LocalContext.current
    Box(
        Modifier.widthIn(max = if (compactHeight()) 290.dp else 336.dp)
            .padding(horizontal = 8.dp)
            .heightIn(min = 48.dp)
            .clickable(role = Role.Button, enabled = !model.busy) {
                model.connect(placement, context::browse)
            },
        contentAlignment = Alignment.Center,
    ) {
        Image(
            painterResource(R.drawable.strava_connect),
            "Connect with Strava",
            Modifier.fillMaxWidth().aspectRatio(237f / 48),
        )
    }
}

@Composable
fun Panel(color: Color = D.soft, inset: Int = 18, content: @Composable ColumnScope.() -> Unit) {
    Surface(color = color, shape = RoundedCornerShape(22.dp), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(inset.dp), content = content)
    }
}

@Composable
fun Banner(value: String, problem: Boolean = false) {
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = if (problem) D.warning else D.note,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            Modifier.padding(14.dp).semantics(mergeDescendants = true) {
                liveRegion = LiveRegionMode.Polite
            },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            val color = if (problem) D.danger else D.green
            Icon(
                if (problem) Icons.Rounded.ErrorOutline else Icons.Rounded.Info,
                null,
                Modifier.size(21.dp),
                color,
            )
            Copy(value, 14, color, 500, 20f)
        }
    }
    Space(12)
}

@Composable
fun Input(
    text: String,
    label: String,
    multiline: Boolean = false,
    enabled: Boolean = true,
    edit: (String) -> Unit,
) {
    OutlinedTextField(
        text,
        edit,
        Modifier.fillMaxWidth(),
        enabled = enabled,
        singleLine = !multiline,
        minLines = if (multiline) 4 else 1,
        textStyle = TextStyle(fontFamily = D.font, fontSize = 16.sp, color = D.ink),
        shape = RoundedCornerShape(7.dp),
        label = { Copy(label, 14, D.reason, 500) },
    )
}

@Composable
fun Check(value: Boolean, label: String, enabled: Boolean = true, change: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth()
            .heightIn(min = 48.dp)
            .toggleable(value, enabled, Role.Checkbox, onValueChange = change)
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(value, null, enabled = enabled)
        Copy(label, 14, D.ink)
    }
}

@Composable
fun PartNumber(part: Int) {
    Box(
        Modifier.size(maxOf(26.dp, with(LocalDensity.current) { 22.sp.toDp() }))
            .background(D.labels[part], RoundedCornerShape(7.dp))
            .semantics { contentDescription = "Part ${part+1}" },
        contentAlignment = Alignment.Center,
    ) {
        Copy("${part+1}", 14, D.white, 700, 18f, modifier = Modifier.clearAndSetSemantics {})
    }
}

@Composable
fun DemoBadge() {
    Copy(
        "Sample",
        13,
        D.green,
        650,
        18f,
        modifier =
            Modifier.background(sampleGreen, RoundedCornerShape(9.dp))
                .padding(horizontal = 12.dp, vertical = 5.dp),
    )
}

@Composable
fun Dock(paper: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    Surface(
        color = if (paper) D.paper else surface,
        shadowElevation = 0.dp,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            Modifier.navigationBarsPadding()
                .imePadding()
                .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal)),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(
                Modifier.widthIn(max = 640.dp)
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = if (compactHeight()) 8.dp else 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                content = content,
            )
        }
    }
}

@Composable
fun Loading(text: String) {
    Row(
        Modifier.padding(20.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(15.dp),
    ) {
        CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
        Copy(text)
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
