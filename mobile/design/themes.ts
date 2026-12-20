import { palette, sizes, typography, motion, routes, labels, weights } from './tokens.ts'

const header = '// Generated from the web theme. Run node mobile/design/generate.ts to refresh.'
const map = (
  object: Record<string, string | number>,
  render: (name: string, value: string) => string,
) =>
  Object.entries(object)
    .map(([name, value]) => '    ' + render(name, String(value)))
    .join('\n')
const hex = (colour: string) => colour.slice(1).toUpperCase()
const swiftColour = (value: string) => `rgb(0x${hex(value)})`
const composeColour = (value: string) => `Color(0xFF${hex(value)})`

export const swift = `${header}
import SwiftUI
import UIKit

enum StitchDesign {
    private static func rgb(_ hex: Int) -> Color {
        Color(.sRGB, red: Double((hex >> 16) & 255) / 255,
              green: Double((hex >> 8) & 255) / 255, blue: Double(hex & 255) / 255)
    }

${map(palette, (name, value) => `static let ${name} = ${swiftColour(value)}`)}

    static let routes = [${routes.map(swiftColour).join(', ')}]
    static let labels = [${labels.map(swiftColour).join(', ')}]

${map({ ...sizes, ...typography }, (name, value) => `static let ${name}: CGFloat = ${value}`)}
    static let ease = Animation.timingCurve(${motion.ease.join(', ')}, duration: ${motion.duration / 1000})
    static let toastIn = Animation.timingCurve(${motion.toastIn.ease.join(', ')}, duration: ${motion.toastIn.duration / 1000})
    static let toastOut = Animation.timingCurve(${motion.toastOut.ease.join(', ')}, duration: ${motion.toastOut.duration / 1000})

    // Match the website's variable wght axis, including intermediate weights like 650.
    static func font(_ size: CGFloat, _ weight: Int = 400) -> Font {
        let attributes: [UIFontDescriptor.AttributeName: Any] = [
            .name: "DMSans9pt-Regular",
            UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): [0x77676874: weight]
        ]
        let typeface = UIFont(descriptor: UIFontDescriptor(fontAttributes: attributes), size: size)
        return Font(UIFontMetrics.default.scaledFont(for: typeface))
    }
}
`
export const kotlin = `${header}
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
${map(palette, (name, value) => `val ${name} = ${composeColour(value)}`)}

    val routes = listOf(${routes.map(composeColour).join(', ')})
    val labels = listOf(${labels.map(composeColour).join(', ')})

${map(sizes, (name, value) => `val ${name} = ${value}.dp`)}
${map(typography, (name, value) => `val ${name} = ${value}.sp`)}

    const val pressMillis = ${motion.duration}
    val ease = CubicBezierEasing(${motion.ease.map((v) => v + 'f').join(', ')})
    const val toastInMillis = ${motion.toastIn.duration}
    val toastIn = CubicBezierEasing(${motion.toastIn.ease.map((v) => v + 'f').join(', ')})
    const val toastOutMillis = ${motion.toastOut.duration}
    val toastOut = CubicBezierEasing(${motion.toastOut.ease.map((v) => v + 'f').join(', ')})

    @OptIn(ExperimentalTextApi::class)
    val font = FontFamily(listOf(${weights.join(', ')}).map { weight ->
        Font(
            R.font.dm_sans,
            weight = FontWeight(weight),
            variationSettings = FontVariation.Settings(FontVariation.weight(weight))
        )
    })
}
`
