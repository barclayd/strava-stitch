import SwiftUI

typealias D = StitchDesign

struct ActionButton: View {
    let title: String
    var icon = "arrow.right"
    var outline = false
    var pending = false
    var disabled = false
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                if pending { ProgressView().controlSize(.small) }
                Text(title).font(D.font(D.buttonSize, 600)).multilineTextAlignment(.leading)
                Spacer()
                Image(systemName: icon).font(.footnote)
            }
            .foregroundStyle(disabled ? D.disabledText : outline ? D.ink : D.white)
            .padding(.horizontal, 20).padding(.vertical, 10).frame(minHeight: D.buttonHeight)
            .background(disabled ? D.disabled : outline ? D.white : D.ink)
            .clipShape(RoundedRectangle(cornerRadius: D.buttonRadius))
            .overlay(RoundedRectangle(cornerRadius: D.buttonRadius).strokeBorder(outline ? D.border : .clear))
        }.buttonStyle(Press()).disabled(disabled || pending)
    }
}

struct Press: ButtonStyle {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.scaleEffect(configuration.isPressed && !reduceMotion ? 0.98 : 1)
            .opacity(configuration.isPressed ? 0.84 : 1)
            .animation(reduceMotion ? nil : D.ease, value: configuration.isPressed)
    }
}

struct Heading: View {
    let text: String
    var size: CGFloat = 21
    var body: some View {
        Text(text).font(D.font(size, 600)).tracking(-0.55).fixedSize(horizontal: false, vertical: true)
            .accessibilityAddTraits(.isHeader)
    }
}
struct Copy: View {
    let text: String
    var body: some View {
        Text(text).font(D.font(13)).foregroundStyle(D.body).lineSpacing(4)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
    }
}
struct Warning: View {
    let message: String
    var body: some View {
        Text(message).font(D.font(13, 500)).lineSpacing(4).foregroundStyle(D.danger)
            .fixedSize(horizontal: false, vertical: true).padding(14).frame(
                maxWidth: .infinity, alignment: .leading
            )
            .background(D.warning, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).strokeBorder(D.warningBorder))
    }
}

extension View {
    func entryField() -> some View {
        self.padding(12).frame(maxWidth: .infinity, alignment: .leading)
            .background(D.white, in: RoundedRectangle(cornerRadius: D.fieldRadius))
            .overlay(RoundedRectangle(cornerRadius: D.fieldRadius).strokeBorder(D.fieldBorder))
    }
    func panel(background: Color = D.white, padding: CGFloat = 20) -> some View {
        self.padding(padding).frame(maxWidth: .infinity, alignment: .leading)
            .background(background, in: RoundedRectangle(cornerRadius: D.panelRadius))
            .overlay(RoundedRectangle(cornerRadius: D.panelRadius).strokeBorder(D.line))
    }
}

struct Connect: View {
    @EnvironmentObject private var model: StitchModel
    let source: StitchAPI.Placement
    var width: CGFloat = 237
    var body: some View {
        Button {
            Task { await model.connect(source) }
        } label: {
            Image("StravaConnect").resizable().scaledToFit().frame(width: width).frame(minHeight: 44)
        }.buttonStyle(Press()).accessibilityLabel("Connect with Strava").disabled(model.busy)
    }
}

struct Checkmark: View {
    let checked: Bool
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 4).fill(checked ? D.check : D.white)
                .overlay(RoundedRectangle(cornerRadius: 4).strokeBorder(checked ? D.check : D.checkboxBorder))
            if checked {
                Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(.white)
            }
        }.frame(width: 17, height: 17)
    }
}

struct Consent: View {
    let label: String
    @Binding var checked: Bool
    var body: some View {
        Button {
            checked.toggle()
        } label: {
            HStack(alignment: .top, spacing: 10) {
                Checkmark(checked: checked)
                Text(label).font(D.font(12, 500)).lineSpacing(4).multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true).foregroundStyle(D.body)
            }.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).contentShape(Rectangle())
        }.buttonStyle(Press()).accessibilityValue(checked ? "Checked" : "Unchecked")
    }
}

struct Totals: View {
    let distance: Double
    let moving: Double
    var elapsed: Double?
    var elevation: Double?
    var body: some View {
        Grid(alignment: .leading, horizontalSpacing: 15, verticalSpacing: 22) {
            GridRow {
                metric(km(distance), "km", "Combined distance")
                metric(duration(moving), "", "Moving time")
            }
            if let elapsed, let elevation {
                GridRow {
                    metric(duration(elapsed), "", "Elapsed time")
                    metric(String(Int(elevation.rounded())), "m", "Climbing")
                }
            }
        }.padding(.horizontal, 3)
    }
    private func metric(_ value: String, _ units: String, _ label: String) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(value).font(D.font(elapsed == nil ? D.statisticSize : D.reviewStatisticSize, 500))
                    .tracking(-1).monospacedDigit()
                    .lineLimit(1).minimumScaleFactor(0.65)
                if !units.isEmpty { Text(units).font(D.font(12)).foregroundStyle(D.stats) }
            }
            Text(label).font(D.font(10)).foregroundStyle(D.caption)
        }.frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
    }
}
