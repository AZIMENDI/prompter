import AVFoundation
import SwiftUI

enum Theme {
    static let blue = Color(red: 0.31, green: 0.32, blue: 1.0)
    static let glass = Color(white: 0.11).opacity(0.72)
    static let dim = Color.white.opacity(0.42)
}

/// Settings keys shared by the views (UserDefaults via @AppStorage).
enum Pref {
    static let fontSize = "fontSize"
    static let speed = "speed"
    static let mirror = "mirror"
    static let countdown = "countdown"
    static let resolution = "resolution"
    static let fps = "fps"
    static let front = "frontCamera"
    static let sheetRatio = "sheetRatio"
    static let ringLight = "ringLight"
}

/// Dark reading area on top, rounded camera sheet below; the sheet handle resizes the split.
struct ContentView: View {
    @EnvironmentObject private var camera: CameraController
    @EnvironmentObject private var scripts: ScriptStore
    @EnvironmentObject private var scroller: Scroller
    @EnvironmentObject private var level: LevelMonitor

    @AppStorage(Pref.fontSize) private var fontSize: Double = 22
    @AppStorage(Pref.speed) private var speed: Int = 4
    @AppStorage(Pref.mirror) private var mirror = false
    @AppStorage(Pref.resolution) private var resolution = CameraController.Resolution.uhd4k.rawValue
    @AppStorage(Pref.fps) private var fps = 30
    @AppStorage(Pref.front) private var front = true
    @AppStorage(Pref.sheetRatio) private var sheetRatio: Double = 0.58
    @AppStorage(Pref.ringLight) private var ringLight = false

    var body: some View {
        GeometryReader { geo in
            let safeTop = geo.safeAreaInsets.top
            let safeBottom = max(geo.safeAreaInsets.bottom, 8)
            let total = geo.size.height + geo.safeAreaInsets.top + geo.safeAreaInsets.bottom
            let sheetHeight = total * sheetRatio

            ZStack(alignment: .top) {
                Color.black

                PrompterTextView(
                    paragraphs: scripts.active?.paragraphs ?? [],
                    fontSize: CGFloat(fontSize),
                    mirror: mirror,
                    topInset: safeTop,
                    isRecording: camera.isRecording
                )
                .frame(height: max(120, total - sheetHeight - safeBottom + 22))

                VStack(spacing: 0) {
                    Spacer(minLength: 0)
                    CameraSheetView(onResize: { y in
                        sheetRatio = min(0.8, max(0.3, (total - y) / total))
                    })
                    .frame(height: sheetHeight)
                    .clipShape(RoundedRectangle(cornerRadius: 40, style: .continuous))
                    .shadow(color: .black.opacity(0.6), radius: 20, y: -6)
                    .padding(.horizontal, 12)
                    .padding(.bottom, safeBottom)
                }

                if ringLight {
                    RoundedRectangle(cornerRadius: 46, style: .continuous)
                        .strokeBorder(Color.white, lineWidth: 18)
                        .shadow(color: .white.opacity(0.9), radius: 30)
                        .allowsHitTesting(false)
                        .transition(.opacity)
                }

                ToastView(text: $camera.message)
                    .padding(.top, safeTop + 8)
            }
            .ignoresSafeArea()
        }
        .onAppear(perform: boot)
        .onChange(of: speed) { _, _ in bindSpeed() }
        .onChange(of: fontSize) { _, _ in bindSpeed() }
        .onChange(of: front) { _, _ in reconfigureCamera() }
        .onChange(of: resolution) { _, _ in reconfigureCamera() }
        .onChange(of: fps) { _, _ in reconfigureCamera() }
        .onChange(of: scripts.activeID) { _, _ in scroller.reset() }
    }

    private var cameraResolution: CameraController.Resolution {
        CameraController.Resolution(rawValue: resolution) ?? .uhd4k
    }

    private func boot() {
        bindSpeed()
        level.start()
        camera.start(position: front ? .front : .back, resolution: cameraResolution, fps: fps)
    }

    private func bindSpeed() {
        let s = speed
        let f = CGFloat(fontSize)
        scroller.pointsPerSecond = { Scroller.speedPoints(speed: s, fontSize: f) }
    }

    private func reconfigureCamera() {
        camera.reconfigure(position: front ? .front : .back, resolution: cameraResolution, fps: fps)
    }
}

struct ToastView: View {
    @Binding var text: String?

    var body: some View {
        if let text {
            Text(text)
                .font(.system(size: 14, weight: .semibold))
                .padding(.horizontal, 16)
                .padding(.vertical, 10)
                .background(.ultraThinMaterial, in: Capsule())
                .transition(.move(edge: .top).combined(with: .opacity))
                .task(id: text) {
                    try? await Task.sleep(nanoseconds: 2_600_000_000)
                    withAnimation { self.text = nil }
                }
        }
    }
}
