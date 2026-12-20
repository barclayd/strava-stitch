package com.barksoft.stitch

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.runtime.*
import com.barksoft.stitch.StitchDesign as D
import kotlin.math.roundToInt

@Composable
fun LocalFiles(model: StitchModel, save: (Save) -> Unit) {
    val picker =
        rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { files
            ->
            if (files.isNotEmpty()) model.files(files)
        }
    var options by remember { mutableStateOf(false) }
    Space(16)
    Link("← Return to Stitch") { if (!model.busy) model.openFiles(false) }
    Space(18)
    Heading("Merge GPX files on your device", 31)
    Space(15)
    Copy(
        "Combine two to eight GPX tracks privately. Your files stay on this device. We preserve timestamps, coordinates, elevation and track boundaries."
    )
    Space(24)
    Panel {
        Heading("Choose your recordings")
        Space(16)
        Copy("Sport", 12, D.ink, 600)
        Space(8)
        Box {
            Action(sportLabel(model.sport) + "    ▾", outline = true, enabled = !model.busy) {
                options = true
            }
            DropdownMenu(expanded = options, onDismissRequest = { options = false }) {
                LocalGpx.sports.forEach { item ->
                    DropdownMenuItem(
                        text = { Copy(sportLabel(item), 14, D.ink) },
                        onClick = {
                            options = false
                            model.sport(item)
                        },
                    )
                }
            }
        }
        Space(18)
        Action("Choose GPX files", outline = true, enabled = !model.busy) {
            picker.launch(arrayOf("*/*"))
        }
        Space(10)
        Copy(
            if (model.localFiles.isEmpty())
                "Select all the parts together. Stitch puts them in time order."
            else "${model.localFiles.size} files selected."
        )
        Space(18)
        model.error?.let { Banner(it, true) }
        model.message?.let { Banner(it) }
        val result = model.merged
        if (result != null) {
            Heading("${km(result.distance)} km · ${result.segments.size} segments")
            Space(6)
            Copy("${result.count} points in time order. Check the gaps before saving.")
            result.gaps.forEachIndexed { i, gap ->
                Space(10)
                Copy(
                    "Parts ${i+1} and ${i+2} · ${gap.seconds} s apart · ${gap.metres!!.roundToInt()} m unrecorded",
                    12,
                    D.green,
                    500,
                )
            }
            Space(18)
            Action("Download merged GPX   ↓", enabled = !model.busy) { save(Save.Local) }
        } else
            Action(
                if (model.busy) "Checking files…" else "Preview merge   →",
                enabled = model.localFiles.isNotEmpty(),
                loading = model.busy,
            ) {
                model.combine()
            }
    }
    Space(16)
    Copy(
        "Up to 24 MB or 200,000 recorded points in total. Sensor extensions, photos and personal metadata are excluded from this local export.",
        12,
    )
}
