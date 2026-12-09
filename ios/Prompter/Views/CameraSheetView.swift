import SwiftUI
import UIKit

/// The rounded camera panel: live preview, controls, level dial and the record dock.
struct CameraSheetView: View {
    /// Called with the finger's y position (screen coordinates) while dragging the top handle.
    let onResize: (CGFloat) -> Void

    @EnvironmentObject private var camera: CameraController
    @EnvironmentObject private var scroller: Scroller
    @EnvironmentObject private var level: LevelMonitor

    @AppStorage(Pref.fontSize) private var fontSize: Double = 22
    @AppStorage(Pref.mirror) private var mirror = false
    @AppStorage(Pref.countdown) private var countdownOn = true
    @AppStorage(Pref.front) private var front = true
    @AppStorage(Pref.ringLight) private var ringLight = false

    @State private var countdown: Int?
    @State private var showScripts = false
    @State private var showSettings = false

    var body: some View {
        ZStack {
            CameraPreview(camera: camera)
            LinearGradient(colors: [.black.opacity(0.35), .clear, .clear, .black.opacity(0.45)],
                           startPoint: .top, endPoint: .bottom)
                .allowsHitTesting(false)

            if let error = camera.errorText {
                Text(error)
                    .font(.system(size: 14))
                    .multilineTextAlignment(.center)
                    .padding(14)
                    .background(Theme.glass, in: RoundedRectangle(cornerRadius: 18))
                    .padding(.horizontal, 80)
            } else {
                LevelDial(roll: level.roll, isLevel: level.isLevel)
                    .frame(width: 210, height: 210)
                    .opacity(camera.isRecording ? 0.25 : 1)
                    .offset(y: -30)
                    .allowsHitTesting(false)
            }

            VStack(spacing: 0) {
                handle
                topBar
                Spacer()
                if camera.canZoom && !camera.isRecording { zoomPills.padding(.bottom, 14) }
                dock
            }

            HStack {
                Spacer()
                FontWheel(fontSize: $fontSize)
            }

            if let countdown {
                Text("\(countdown)")
                    .font(.system(size: 120, weight: .bold))
                    .shadow(radius: 20)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color.black.opacity(0.25))
                    .allowsHitTesting(false)
            }
        }
        .background(Color(white: 0.05))
        .sheet(isPresented: $showScripts) { ScriptsView() }
        .sheet(isPresented: $showSettings) { SettingsView() }
    }

    // MARK: - Pieces

    private var handle: some View {
        Capsule()
            .fill(Color.white.opacity(0.45))
            .frame(width: 40, height: 5)
            .frame(width: 140, height: 30)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(coordinateSpace: .global)
                    .onChanged { onResize($0.location.y) }
            )
    }

    private var topBar: some View {
        HStack(alignment: .top) {
            VStack(spacing: 14) {
                RoundButton(icon: "sun.max", isOn: ringLight) { withAnimation { ringLight.toggle() } }
                RoundButton(icon: "gearshape") { showSettings = true }
            }
            Spacer()
            statusPill
            Spacer()
            VStack(spacing: 14) {
                RoundButton(icon: "arrow.left.and.right.righttriangle.left.righttriangle.right", isOn: mirror) { mirror.toggle() }
                RoundButton(icon: "arrow.triangle.2.circlepath") {
                    if camera.isRecording {
                        camera.message = "Yazı gedərkən kamera çevrilmir."
                    } else {
                        front.toggle()
                    }
                }
            }
        }
        .padding(.horizontal, 18)
    }

    @ViewBuilder
    private var statusPill: some View {
        if camera.isRecording {
            TimelineView(.periodic(from: .now, by: 0.5)) { context in
                HStack(spacing: 8) {
                    Circle().fill(.white).frame(width: 8, height: 8)
                    Text(clock(context.date.timeIntervalSince(camera.recordStart)))
                        .font(.system(size: 15, weight: .bold).monospacedDigit())
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .background(Color.red, in: Capsule())
            }
            .padding(.top, 8)
        } else if camera.isLowLight {
            Label("Az işıq", systemImage: "sun.max")
                .font(.system(size: 15, weight: .semibold))
                .foregroundStyle(.yellow)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(Color(white: 0.09).opacity(0.88), in: Capsule())
                .padding(.top, 8)
        } else if !camera.activeFormatText.isEmpty {
            Text(camera.activeFormatText)
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(Theme.dim)
                .padding(.top, 14)
        }
    }

    private var zoomPills: some View {
        HStack(spacing: 2) {
            ForEach([CGFloat(1), 1.5], id: \.self) { factor in
                Button(factor == 1 ? "1×" : "1.5×") { camera.setZoom(factor) }
                    .font(.system(size: 15, weight: .semibold))
                    .frame(minWidth: 58, minHeight: 36)
                    .foregroundStyle(camera.zoom == factor ? .black : .white)
                    .background(camera.zoom == factor ? Color.white : Color.clear, in: Capsule())
            }
        }
        .padding(4)
        .background(Theme.glass, in: Capsule())
    }

    private var dock: some View {
        HStack {
            RoundButton(icon: "arrow.up", size: 58) { scroller.reset() }
            Spacer()
            RecordButton(isRecording: camera.isRecording, action: toggleRecording)
            Spacer()
            RoundButton(icon: "doc.text", size: 58) { showScripts = true }
            RoundButton(icon: "photo.on.rectangle", size: 58) { openPhotos() }
                .padding(.leading, 12)
        }
        .padding(.horizontal, 20)
        .frame(height: 96)
        .background(Theme.glass, in: Capsule())
        .padding(.horizontal, 14)
        .padding(.bottom, 14)
    }

    // MARK: - Actions

    private func toggleRecording() {
        guard countdown == nil else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        if camera.isRecording {
            camera.stopRecording()
            scroller.pause()
            return
        }
        Task { @MainActor in
            if countdownOn {
                for n in [3, 2, 1] {
                    countdown = n
                    try? await Task.sleep(nanoseconds: 1_000_000_000)
                }
                countdown = nil
            }
            camera.startRecording()
            scroller.play()
        }
    }

    private func openPhotos() {
        guard let url = URL(string: "photos-redirect://") else { return }
        UIApplication.shared.open(url)
    }

    private func clock(_ seconds: TimeInterval) -> String {
        let s = max(0, Int(seconds))
        return String(format: "%02d:%02d", s / 60, s % 60)
    }
}
