import SwiftUI

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @AppStorage(Pref.speed) private var speed: Int = 4
    @AppStorage(Pref.fontSize) private var fontSize: Double = 22
    @AppStorage(Pref.mirror) private var mirror = false
    @AppStorage(Pref.countdown) private var countdown = true
    @AppStorage(Pref.resolution) private var resolution = CameraController.Resolution.uhd4k.rawValue
    @AppStorage(Pref.fps) private var fps = 30

    var body: some View {
        NavigationStack {
            Form {
                Section("Mətn") {
                    Stepper("Sürət: \(speed)", value: $speed, in: Scroller.speedRange)
                    Stepper("Şrift: \(Int(fontSize))", value: $fontSize, in: FontWheel.range, step: 2)
                    Toggle("Güzgü rejimi", isOn: $mirror)
                }
                Section {
                    Picker("Keyfiyyət", selection: $resolution) {
                        ForEach(CameraController.Resolution.allCases) { Text($0.rawValue).tag($0.rawValue) }
                    }
                    Picker("Kadr sürəti", selection: $fps) {
                        Text("30 fps").tag(30)
                        Text("60 fps").tag(60)
                    }
                    Toggle("3 saniyə geri sayım", isOn: $countdown)
                } header: {
                    Text("Video")
                } footer: {
                    Text("4K 60 fps fayllar böyük olur: 1 dəqiqə ≈ 400 MB. Çəkilişlər birbaşa Fotolara düşür.")
                }
                Section {
                    Text("Mətnə toxun: başlayır və ya dayanır. Barmaqla sürüşdür: geri-irəli gedir. Kamera panelinin yuxarısındakı xətti çək: mətn sahəsi böyüyür və ya kiçilir.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                } header: {
                    Text("İdarə")
                }
            }
            .navigationTitle("Ayarlar")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) { Button("Hazır") { dismiss() } }
            }
        }
        .presentationDetents([.medium, .large])
    }
}
