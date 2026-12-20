import SwiftUI

extension Color {
    static let stitchPaper = Color(red: 246 / 255, green: 247 / 255, blue: 243 / 255)
    static let stitchInk = Color(red: 32 / 255, green: 45 / 255, blue: 38 / 255)
    static let stitchText = Color(red: 83 / 255, green: 99 / 255, blue: 89 / 255)
    static let sprig = Color(red: 227 / 255, green: 238 / 255, blue: 228 / 255)
    static let contour = Color(red: 190 / 255, green: 206 / 255, blue: 188 / 255)
}

struct Wordmark: View {
    var body: some View {
        HStack(spacing: 6) {
            Image("StitchMark").resizable().scaledToFit().frame(width: 21, height: 28)
            Text("stitch").font(D.font(27, 700)).tracking(-1.6)
        }.foregroundStyle(D.green).fixedSize().dynamicTypeSize(.large)
            .accessibilityElement(children: .ignore).accessibilityLabel("Stitch")
    }
}

/// An illustration of the two example rides. Real previews always use their own coordinates.
struct SampleRoute: View {
    var cover = false
    var complete = false

    var body: some View {
        GeometryReader { proxy in
            let width = proxy.size.width
            let height = proxy.size.height
            let scale = cover ? min(width / 360, height / 255) : min(width, height) / 268
            let position = CGPoint(x: width / 2 - 180 * scale, y: height / 2 - (cover ? 127.5 : 132) * scale)
            ZStack {
                Color.sprig
                if cover { terrain }
                ForEach(Self.paths.indices, id: \.self) { i in
                    let line = Self.paths[i].applying(
                        CGAffineTransform(a: scale, b: 0, c: 0, d: scale, tx: position.x, ty: position.y))
                    line.stroke(
                        D.routes[i],
                        style: StrokeStyle(lineWidth: 7 * scale, lineCap: .round, lineJoin: .round))
                }
                Circle().fill(.white).overlay(Circle().stroke(D.green, lineWidth: 4 * scale))
                    .frame(width: 14 * scale, height: 14 * scale)
                    .position(x: position.x + 169 * scale, y: position.y + 224 * scale)
                Circle().fill(D.routes[1]).overlay(Circle().stroke(.white, lineWidth: 3 * scale))
                    .frame(width: 14 * scale, height: 14 * scale)
                    .position(x: position.x + 195 * scale, y: position.y + 44 * scale)
                if cover {
                    callout(0).scaleEffect(scale, anchor: .leading).frame(
                        maxWidth: .infinity, alignment: .leading
                    )
                    .padding(.leading, 14 * scale).offset(y: -height * 0.19)
                    callout(1).scaleEffect(scale, anchor: .trailing).frame(
                        maxWidth: .infinity, alignment: .trailing
                    )
                    .padding(.trailing, 14 * scale).offset(y: height * 0.24)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: cover ? 26 : width / 2))
            .overlay(alignment: .bottomTrailing) {
                if complete { SuccessSeal() }
            }
        }.accessibilityHidden(true)
    }

    private func callout(_ index: Int) -> some View {
        HStack(spacing: 6) {
            Text("\(index+1)").font(D.font(14, 700)).foregroundStyle(.white)
                .frame(width: 24, height: 24).background(D.labels[index], in: Circle())
            Text("\(km(Preview.demo.activities[index].distance)) km")
                .font(D.font(14, 650)).tracking(-0.3)
        }.dynamicTypeSize(.large).padding(7).padding(.trailing, 3)
            .background(.white, in: Capsule()).shadow(color: .black.opacity(0.05), radius: 9, y: 4)
    }

    private static let paths: [Path] = [
        [
            (168, 224), (168, 215), (168, 205), (164, 195), (160, 184), (150, 175), (140, 166), (133, 155),
            (126, 145), (119, 132), (112, 119), (116, 103), (121, 86), (123, 75), (126, 65), (133, 57),
            (139, 50), (151, 43), (164, 35), (180, 40), (194, 43),
        ],
        [
            (196, 44), (202, 53), (208, 63), (213, 69), (217, 75), (223, 90), (229, 105), (237, 115),
            (246, 126), (247, 136), (248, 147), (246, 157), (243, 168), (240, 177), (238, 187), (232, 199),
            (226, 212), (213, 220), (200, 229), (184, 226), (170, 225),
        ],
    ].map { coordinates in
        var path = Path()
        path.addLines(coordinates.map { CGPoint(x: $0.0, y: $0.1) })
        return path
    }

    private var terrain: some View {
        Canvas { ctx, size in
            ctx.scaleBy(x: size.width / 360, y: size.height / 255)
            func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x, y: y) }
            var fill = Path()
            fill.move(to: .zero)
            fill.addLine(to: p(118, 0))
            fill.addCurve(to: p(0, 114), control1: p(90, 62), control2: p(17, 35))
            fill.closeSubpath()
            fill.move(to: p(360, 130))
            fill.addLine(to: p(360, 255))
            fill.addLine(to: p(210, 255))
            fill.addCurve(to: p(311, 200), control1: p(279, 249), control2: p(242, 215))
            fill.addCurve(to: p(360, 130), control1: p(380, 185), control2: p(315, 138))
            fill.closeSubpath()
            ctx.fill(fill, with: .color(Color(red: 210 / 255, green: 227 / 255, blue: 211 / 255)))
            var lines = Path()
            lines.move(to: p(-25, 133))
            lines.addCurve(to: p(73, 56), control1: p(51, 119), control2: p(38, 77))
            lines.addCurve(to: p(110, -46), control1: p(108, 35), control2: p(173, -3))
            lines.move(to: p(182, 287))
            lines.addCurve(to: p(103, 194), control1: p(107, 240), control2: p(74, 268))
            lines.addCurve(to: p(-32, 150), control1: p(132, 120), control2: p(38, 179))
            lines.move(to: p(373, -14))
            lines.addCurve(to: p(258, 78), control1: p(265, -13), control2: p(311, 59))
            lines.addCurve(to: p(390, 118), control1: p(205, 97), control2: p(340, 167))
            lines.move(to: p(273, 283))
            lines.addCurve(to: p(345, 210), control1: p(267, 217), control2: p(339, 284))
            lines.addCurve(to: p(415, 109), control1: p(351, 136), control2: p(410, 164))
            for i in -5...3 {
                let step = CGFloat(i)
                let path = lines.applying(.init(translationX: step * (step > 0 ? 9 : 8), y: step * 7))
                ctx.stroke(path, with: .color(.contour.opacity(0.85)), lineWidth: 0.9)
            }
        }
    }
}

struct SuccessSeal: View {
    var body: some View {
        Image(systemName: "checkmark").font(.system(size: 19, weight: .bold)).foregroundStyle(.white)
            .frame(width: 40, height: 40).background(D.green, in: Circle())
            .overlay(Circle().stroke(Color.stitchPaper, lineWidth: 4)).padding(4)
    }
}
