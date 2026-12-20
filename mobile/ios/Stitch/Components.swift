import SwiftUI

typealias D = StitchDesign

struct ActionButton: View {
    let title: String
    var icon = ""
    var outline = false
    var pending = false
    var disabled = false
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            HStack(spacing: 9) {
                if pending { ProgressView().tint(.white) }
                Text(title).font(D.font(17, 650)).multilineTextAlignment(.center).fixedSize(
                    horizontal: false, vertical: true)
                if !pending && !icon.isEmpty { Image(systemName: icon).font(.subheadline.weight(.semibold)) }
            }
            .foregroundStyle(disabled ? D.body : outline ? D.green : D.white)
            .padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, minHeight: 54)
            .background(disabled ? D.disabled : outline ? D.white : D.green, in: Capsule())
            .overlay(Capsule().strokeBorder(outline ? D.border : .clear))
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
        Text(text).font(D.font(15)).foregroundStyle(D.body).lineSpacing(3)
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
        }.buttonStyle(.plain).accessibilityLabel("Connect with Strava").disabled(
            model.busy || model.sending || model.mergingSample)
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
                Image(systemName: checked ? "checkmark.circle.fill" : "circle").font(.system(size: 22))
                    .foregroundStyle(checked ? D.green : D.unavailable)
                Text(label).font(D.font(15, 500)).lineSpacing(3).multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true).foregroundStyle(D.body)
            }.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).contentShape(Rectangle())
        }.buttonStyle(Press()).accessibilityValue(checked ? "Checked" : "Unchecked")
    }
}

struct ActionDock<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        VStack(spacing: 12) { content }
            .fixedSize(horizontal: false, vertical: true)
            .dynamicTypeSize(...DynamicTypeSize.accessibility1)
            .frame(maxWidth: 620)
            .padding(.horizontal, 20).padding(.vertical, 12)
            .frame(maxWidth: .infinity)
            .background(.background)
            .overlay(alignment: .top) { Divider() }
    }
}

struct DemoTag: View {
    var body: some View {
        Text("Sample").font(D.font(13, 650)).fixedSize().padding(.horizontal, 11).padding(.vertical, 5)
            .dynamicTypeSize(...DynamicTypeSize.xxLarge)
            .foregroundStyle(D.green).background(D.green.opacity(0.1), in: Capsule())
    }
}

struct SportIcon: View {
    let activity: Activity
    var colour = D.green
    var body: some View {
        Image(systemName: activity.symbol)
            .font(.system(size: 20, weight: .medium)).foregroundStyle(colour)
            .frame(width: 42, height: 42).background(colour.opacity(0.10), in: Circle())
            .accessibilityHidden(true)
    }
}
