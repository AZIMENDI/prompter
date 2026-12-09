import QuartzCore
import SwiftUI

/// Moves the script upward at a steady speed using the display refresh.
final class Scroller: NSObject, ObservableObject {
    static let speedRange = 1...10

    @Published private(set) var offset: CGFloat = 0
    @Published private(set) var isPlaying = false

    var maxOffset: CGFloat = 0
    var pointsPerSecond: () -> CGFloat = { 20 }

    private var link: CADisplayLink?
    private var lastTimestamp: CFTimeInterval = 0

    static func speedPoints(speed: Int, fontSize: CGFloat) -> CGFloat {
        let level = min(max(speed, speedRange.lowerBound), speedRange.upperBound)
        let linesPerSecond = 0.15 + Double(level - 1) * 0.11
        return CGFloat(linesPerSecond) * fontSize * 1.45
    }

    func play() {
        guard !isPlaying else { return }
        if offset >= maxOffset { offset = 0 }
        isPlaying = true
        lastTimestamp = 0
        let displayLink = CADisplayLink(target: self, selector: #selector(tick(_:)))
        displayLink.add(to: .main, forMode: .common)
        link = displayLink
    }

    func pause() {
        isPlaying = false
        link?.invalidate()
        link = nil
    }

    func toggle() {
        isPlaying ? pause() : play()
    }

    func set(_ value: CGFloat) {
        offset = min(max(0, value), maxOffset)
    }

    func reset() {
        pause()
        offset = 0
    }

    @objc private func tick(_ displayLink: CADisplayLink) {
        let now = displayLink.timestamp
        let dt = lastTimestamp == 0 ? 0 : min(0.1, now - lastTimestamp)
        lastTimestamp = now
        set(offset + pointsPerSecond() * CGFloat(dt))
        if offset >= maxOffset { pause() }
    }
}
