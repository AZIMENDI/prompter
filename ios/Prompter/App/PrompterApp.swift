import SwiftUI

@main
struct PrompterApp: App {
    @StateObject private var camera = CameraController()
    @StateObject private var scripts = ScriptStore()
    @StateObject private var scroller = Scroller()
    @StateObject private var level = LevelMonitor()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(camera)
                .environmentObject(scripts)
                .environmentObject(scroller)
                .environmentObject(level)
                .preferredColorScheme(.dark)
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
                .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        }
    }
}
