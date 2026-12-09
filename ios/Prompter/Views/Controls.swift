import SwiftUI

struct RoundButton: View {
    let icon: String
    var size: CGFloat = 54
    var isOn = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.system(size: size * 0.36, weight: .medium))
                .foregroundStyle(isOn ? .black : .white)
                .frame(width: size, height: size)
                .background(isOn ? AnyShapeStyle(Color.white) : AnyShapeStyle(Theme.glass), in: Circle())
        }
        .buttonStyle(PressStyle())
    }
}

struct RecordButton: View {
    let isRecording: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                Circle()
                    .fill(isRecording
                          ? AnyShapeStyle(Color.red)
                          : AnyShapeStyle(RadialGradient(colors: [Color(red: 0.43, green: 0.44, blue: 1), Theme.blue],
                                                         center: .init(x: 0.5, y: 0.4), startRadius: 0, endRadius: 50)))
                    .shadow(color: (isRecording ? Color.red : Theme.blue).opacity(0.7), radius: 18)
                RoundedRectangle(cornerRadius: isRecording ? 7 : 15, style: .continuous)
                    .fill(.white)
                    .frame(width: isRecording ? 26 : 30, height: isRecording ? 26 : 30)
            }
            .frame(width: 86, height: 86)
            .animation(.easeInOut(duration: 0.2), value: isRecording)
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(isRecording ? "Yazını dayandır" : "Yazmağa başla")
    }
}

struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.92 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

/// Circle with horizon marks; the centre bar turns yellow when the phone is level.
struct LevelDial: View {
    let roll: Double
    let isLevel: Bool

    var body: some View {
        GeometryReader { geo in
            let s = min(geo.size.width, geo.size.height)
            let r = s / 2
            let mark: Color = isLevel ? .yellow : .white.opacity(0.55)
            ZStack {
                Circle().stroke(Color.white.opacity(0.42), lineWidth: 1.2)
                Path { p in
                    p.move(to: CGPoint(x: 0, y: r))
                    p.addLine(to: CGPoint(x: r * 0.66, y: r))
                    p.move(to: CGPoint(x: s - r * 0.66, y: r))
                    p.addLine(to: CGPoint(x: s, y: r))
                }
                .stroke(mark, lineWidth: 1.4)
                Capsule()
                    .fill(isLevel ? Color.yellow : Color.white)
                    .frame(width: r * 0.68, height: 2.4)
                    .rotationEffect(.degrees(-roll))
            }
            .frame(width: s, height: s)
        }
    }
}

/// Right-edge wheel: drag (or tap the neighbours) to change the text size.
struct FontWheel: View {
    @Binding var fontSize: Double
    @State private var accumulated: CGFloat = 0
    static let range: ClosedRange<Double> = 14...44

    var body: some View {
        VStack(spacing: 18) {
            Text(fontSize + 2 <= Self.range.upperBound ? "\(Int(fontSize) + 2)" : " ")
                .font(.system(size: 14).monospacedDigit())
                .foregroundStyle(Theme.dim)
                .onTapGesture { change(by: 2) }
            Text("\(Int(fontSize))")
                .font(.system(size: 20, weight: .semibold).monospacedDigit())
            Text(fontSize - 2 >= Self.range.lowerBound ? "\(Int(fontSize) - 2)" : " ")
                .font(.system(size: 14).monospacedDigit())
                .foregroundStyle(Theme.dim)
                .onTapGesture { change(by: -2) }
        }
        .frame(width: 52)
        .padding(.vertical, 14)
        .background(Theme.glass, in: UnevenRoundedRectangle(topLeadingRadius: 18, bottomLeadingRadius: 18))
        .gesture(
            DragGesture(minimumDistance: 6)
                .onChanged { value in
                    let steps = Int((-value.translation.height - accumulated) / 22)
                    if steps != 0 {
                        accumulated += CGFloat(steps) * 22
                        change(by: Double(steps * 2))
                    }
                }
                .onEnded { _ in accumulated = 0 }
        )
    }

    private func change(by delta: Double) {
        fontSize = min(Self.range.upperBound, max(Self.range.lowerBound, fontSize + delta))
    }
}
