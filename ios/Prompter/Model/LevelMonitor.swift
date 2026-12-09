import CoreMotion
import SwiftUI

/// Left/right tilt of the phone, for the level dial. 0 = upright.
final class LevelMonitor: ObservableObject {
    @Published private(set) var roll: Double = 0
    private let motion = CMMotionManager()

    var isLevel: Bool { abs(roll) <= 1.5 }

    func start() {
        guard motion.isDeviceMotionAvailable, !motion.isDeviceMotionActive else { return }
        motion.deviceMotionUpdateInterval = 1.0 / 30.0
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let self, let g = data?.gravity else { return }
            // Phone lying flat: the dial means nothing.
            guard abs(g.y) > 0.2 || abs(g.x) > 0.2 else { return }
            let degrees = atan2(g.x, abs(g.y)) * 180 / .pi
            self.roll = self.roll * 0.8 + degrees * 0.2
        }
    }

    func stop() {
        motion.stopDeviceMotionUpdates()
    }
}
