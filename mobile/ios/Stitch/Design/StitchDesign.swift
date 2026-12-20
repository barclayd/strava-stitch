// Generated from the web theme. Run node mobile/design/generate.ts to refresh.
import SwiftUI
import UIKit

enum StitchDesign {
    private static func rgb(_ hex: Int) -> Color {
        Color(.sRGB, red: Double((hex >> 16) & 255) / 255,
              green: Double((hex >> 8) & 255) / 255, blue: Double(hex & 255) / 255)
    }

    static let ink = rgb(0x242923)
    static let muted = rgb(0x777D75)
    static let line = rgb(0xE6E9E3)
    static let green = rgb(0x345E51)
    static let orange = rgb(0xD74B14)
    static let paper = rgb(0xFFFFFF)
    static let brand = rgb(0x385849)
    static let selected = rgb(0xF6F8F2)
    static let selectedBorder = rgb(0xDFE6D5)
    static let unavailable = rgb(0x707572)
    static let disabled = rgb(0xEFF1EC)
    static let disabledText = rgb(0x93998E)
    static let border = rgb(0xDCE0D8)
    static let soft = rgb(0xF4F6F0)
    static let body = rgb(0x53604C)
    static let label = rgb(0x63745A)
    static let map = rgb(0xF2F4EF)
    static let mapBorder = rgb(0xE9ECE5)
    static let danger = rgb(0x876236)
    static let warning = rgb(0xFFF8EF)
    static let warningBorder = rgb(0xEDDFC9)
    static let success = rgb(0x557D48)
    static let white = rgb(0xFFFFFF)
    static let accent = rgb(0x6E8166)
    static let intro = rgb(0x6B7562)
    static let step = rgb(0x5C6855)
    static let stepBorder = rgb(0xDCE3D7)
    static let stepBackground = rgb(0xE8EFE2)
    static let check = rgb(0x5A7650)
    static let checkboxBorder = rgb(0xD7DED0)
    static let caption = rgb(0x6B7562)
    static let stats = rgb(0x647058)
    static let reason = rgb(0x586354)
    static let finish = rgb(0xFBFCF9)
    static let badge = rgb(0xF0F2EC)
    static let note = rgb(0xEEF3E7)
    static let demoBackground = rgb(0xFAFBF8)
    static let demoBorder = rgb(0xEDF0E8)
    static let search = rgb(0xF7F8F5)
    static let fieldBorder = rgb(0xDFDFE8)
    static let toast = rgb(0xFCFDF8)
    static let toastBorder = rgb(0xDCE4D9)
    static let toastTime = rgb(0x566551)
    static let dot = rgb(0x829978)
    static let stitching = rgb(0xB9D1B7)

    static let routes = [rgb(0x345E51), rgb(0xE18C52), rgb(0x776596), rgb(0x4B7E96), rgb(0x9A7439), rgb(0x9A596C), rgb(0x55758A), rgb(0x888B41)]
    static let labels = [rgb(0x345E51), rgb(0xA25726), rgb(0x776596), rgb(0x376680), rgb(0x805D2B), rgb(0x9A596C), rgb(0x55758A), rgb(0x666A2C)]

    static let gutter: CGFloat = 18
    static let buttonRadius: CGFloat = 7
    static let buttonHeight: CGFloat = 46
    static let panelRadius: CGFloat = 10
    static let searchRadius: CGFloat = 6
    static let fieldRadius: CGFloat = 4
    static let rowRadius: CGFloat = 6
    static let mapHeight: CGFloat = 300
    static let reviewMapHeight: CGFloat = 310
    static let rowPadding: CGFloat = 18
    static let headerHeight: CGFloat = 80
    static let stepSize: CGFloat = 24
    static let stepGap: CGFloat = 12
    static let toastRadius: CGFloat = 18
    static let patchSize: CGFloat = 43
    static let patchRadius: CGFloat = 13
    static let brandSize: CGFloat = 27
    static let heroSize: CGFloat = 39
    static let introSize: CGFloat = 12
    static let stepFontSize: CGFloat = 12
    static let buttonSize: CGFloat = 13
    static let statisticSize: CGFloat = 27
    static let reviewStatisticSize: CGFloat = 23
    static let rowTitleSize: CGFloat = 15
    static let headingSize: CGFloat = 16
    static let reviewSize: CGFloat = 31
    static let ease = Animation.timingCurve(0.23, 1, 0.32, 1, duration: 0.14)
    static let toastIn = Animation.timingCurve(0.2, 0.86, 0.22, 1, duration: 0.38)
    static let toastOut = Animation.timingCurve(0.4, 0, 0.65, 1, duration: 0.22)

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
