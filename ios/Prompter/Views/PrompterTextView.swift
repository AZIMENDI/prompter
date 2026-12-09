import SwiftUI

private struct ContentHeightKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() }
}

private struct LastParagraphHeightKey: PreferenceKey {
    static var defaultValue: CGFloat = 0
    static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = max(value, nextValue()) }
}

/// The dark reading area: script text right under the front camera, scrolling upward.
struct PrompterTextView: View {
    let paragraphs: [String]
    let fontSize: CGFloat
    let mirror: Bool
    let topInset: CGFloat
    let isRecording: Bool

    @EnvironmentObject private var scroller: Scroller
    @AppStorage(Pref.speed) private var speed: Int = 4
    @State private var dragStart: CGFloat?
    @State private var resumeAfterDrag = false
    @State private var lastParagraphHeight: CGFloat = 0
    @State private var hasPlayed = false

    private var topPadding: CGFloat { topInset + 34 }

    var body: some View {
        ZStack(alignment: .top) {
            glow

            textColumn
                .scaleEffect(x: mirror ? -1 : 1, y: 1)
                .offset(y: -scroller.offset)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                .mask(fadeMask)

            HStack {
                SpeedHandle(speed: $speed)
                Spacer()
            }
            .frame(maxHeight: .infinity)

            if !hasPlayed && !scroller.isPlaying {
                Text("Toxun, başlasın")
                    .font(.system(size: 12, weight: .medium))
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                    .background(Theme.glass, in: Capsule())
                    .frame(maxHeight: .infinity, alignment: .bottom)
                    .padding(.bottom, 44)
                    .allowsHitTesting(false)
            }
        }
        .clipped()
        .contentShape(Rectangle())
        .onTapGesture {
            scroller.toggle()
            hasPlayed = true
        }
        .gesture(scrub)
        .onPreferenceChange(ContentHeightKey.self) { height in
            scroller.maxOffset = max(0, height - topPadding - max(lastParagraphHeight, fontSize * 1.6))
        }
        .onPreferenceChange(LastParagraphHeightKey.self) { lastParagraphHeight = $0 }
    }

    private var glow: some View {
        let tint = isRecording ? Color.red : Theme.blue
        return Ellipse()
            .fill(RadialGradient(colors: [tint.opacity(0.55), tint.opacity(0.15), .clear],
                                 center: .center, startRadius: 0, endRadius: 170))
            .frame(width: 340, height: 240)
            .blur(radius: 8)
            .offset(y: -120)
            .allowsHitTesting(false)
            .animation(.easeInOut(duration: 0.4), value: isRecording)
    }

    private var textColumn: some View {
        VStack(spacing: fontSize * 0.9) {
            if paragraphs.isEmpty {
                Text("Ssenari boşdur. Aşağıdakı sənəd düyməsinə bas və mətnini yapışdır.")
                    .font(.system(size: 16))
                    .foregroundStyle(Theme.dim)
                    .multilineTextAlignment(.center)
            }
            ForEach(Array(paragraphs.enumerated()), id: \.offset) { index, text in
                Text(text)
                    .font(.system(size: fontSize, weight: .medium, design: .monospaced))
                    .foregroundStyle(.white)
                    .multilineTextAlignment(.center)
                    .lineSpacing(fontSize * 0.45)
                    .frame(maxWidth: .infinity)
                    .background(GeometryReader { g in
                        Color.clear.preference(key: LastParagraphHeightKey.self,
                                               value: index == paragraphs.count - 1 ? g.size.height : 0)
                    })
            }
        }
        .padding(.horizontal, 46)
        .padding(.top, topPadding)
        .background(GeometryReader { g in
            Color.clear.preference(key: ContentHeightKey.self, value: g.size.height)
        })
    }

    private var fadeMask: some View {
        LinearGradient(stops: [
            .init(color: .clear, location: 0),
            .init(color: .black, location: 0.07),
            .init(color: .black, location: 0.80),
            .init(color: .clear, location: 0.96),
        ], startPoint: .top, endPoint: .bottom)
    }

    private var scrub: some Gesture {
        DragGesture(minimumDistance: 10)
            .onChanged { value in
                if dragStart == nil {
                    dragStart = scroller.offset
                    resumeAfterDrag = scroller.isPlaying
                    scroller.pause()
                }
                scroller.set((dragStart ?? 0) - value.translation.height)
            }
            .onEnded { _ in
                dragStart = nil
                if resumeAfterDrag { scroller.play() }
            }
    }
}

/// Left-edge handle: drag up/down to change the scroll speed.
struct SpeedHandle: View {
    @Binding var speed: Int
    @State private var accumulated: CGFloat = 0
    @State private var active = false

    var body: some View {
        VStack(spacing: 4) {
            Text("SÜRƏT")
                .font(.system(size: 8, weight: .semibold))
                .foregroundStyle(Theme.dim)
                .fixedSize()
                .rotationEffect(.degrees(-90))
                .frame(height: 34)
            Text("\(speed)")
                .font(.system(size: 17, weight: .bold))
        }
        .frame(width: 38)
        .padding(.vertical, 10)
        .background(Theme.glass, in: UnevenRoundedRectangle(bottomTrailingRadius: 16, topTrailingRadius: 16))
        .opacity(active ? 1 : 0.6)
        .gesture(
            DragGesture(minimumDistance: 0)
                .onChanged { value in
                    active = true
                    let steps = Int((-value.translation.height - accumulated) / 18)
                    if steps != 0 {
                        accumulated += CGFloat(steps) * 18
                        speed = min(Scroller.speedRange.upperBound, max(Scroller.speedRange.lowerBound, speed + steps))
                    }
                }
                .onEnded { _ in
                    accumulated = 0
                    active = false
                }
        )
    }
}
