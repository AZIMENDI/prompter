import AVFoundation
import Photos
import UIKit

/// Owns the capture session: 4K camera, microphone, movie recording, saving to Photos.
final class CameraController: NSObject, ObservableObject {
    enum Resolution: String, CaseIterable, Identifiable {
        case hd1080 = "1080p"
        case uhd4k = "4K"
        var id: String { rawValue }
        var size: (width: Int32, height: Int32) {
            self == .uhd4k ? (3840, 2160) : (1920, 1080)
        }
    }

    let session = AVCaptureSession()

    @Published private(set) var isRecording = false
    @Published private(set) var isLowLight = false
    @Published private(set) var canZoom = false
    @Published private(set) var zoom: CGFloat = 1
    @Published private(set) var recordStart = Date()
    @Published private(set) var activeFormatText = ""
    @Published var errorText: String?
    @Published var message: String?

    private let queue = DispatchQueue(label: "prompter.camera")
    private let movieOutput = AVCaptureMovieFileOutput()
    private var videoInput: AVCaptureDeviceInput?
    private var audioInput: AVCaptureDeviceInput?
    private weak var previewLayer: AVCaptureVideoPreviewLayer?
    private var rotationCoordinator: AVCaptureDevice.RotationCoordinator?
    private var rotationObservation: NSKeyValueObservation?
    private var lightTimer: Timer?

    private(set) var position: AVCaptureDevice.Position = .front
    private var resolution: Resolution = .uhd4k
    private var fps = 30

    // MARK: - Setup

    func attach(previewLayer layer: AVCaptureVideoPreviewLayer) {
        previewLayer = layer
        if let device = videoInput?.device { makeRotationCoordinator(for: device) }
    }

    func start(position: AVCaptureDevice.Position, resolution: Resolution, fps: Int) {
        self.position = position
        self.resolution = resolution
        self.fps = fps
        requestAccess { [weak self] granted in
            guard let self else { return }
            guard granted else {
                self.publishError("Kameraya və ya mikrofona icazə yoxdur. Ayarlar → Prompter → icazə ver.")
                return
            }
            self.queue.async { self.configure() }
        }
    }

    func reconfigure(position: AVCaptureDevice.Position, resolution: Resolution, fps: Int) {
        guard !movieOutput.isRecording else { return }
        self.position = position
        self.resolution = resolution
        self.fps = fps
        queue.async { self.configure() }
    }

    func stop() {
        queue.async {
            if self.session.isRunning { self.session.stopRunning() }
        }
        lightTimer?.invalidate()
    }

    private func requestAccess(_ done: @escaping (Bool) -> Void) {
        AVCaptureDevice.requestAccess(for: .video) { video in
            AVCaptureDevice.requestAccess(for: .audio) { audio in
                DispatchQueue.main.async { done(video && audio) }
            }
        }
    }

    private func configure() {
        session.beginConfiguration()
        session.sessionPreset = .inputPriority

        if let old = videoInput {
            session.removeInput(old)
            videoInput = nil
        }
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position) else {
            session.commitConfiguration()
            publishError("Kamera tapılmadı.")
            return
        }
        do {
            let input = try AVCaptureDeviceInput(device: device)
            if session.canAddInput(input) {
                session.addInput(input)
                videoInput = input
            }
        } catch {
            session.commitConfiguration()
            publishError("Kamera açılmadı: \(error.localizedDescription)")
            return
        }

        if audioInput == nil, let mic = AVCaptureDevice.default(for: .audio),
           let micInput = try? AVCaptureDeviceInput(device: mic), session.canAddInput(micInput) {
            session.addInput(micInput)
            audioInput = micInput
        }
        if !session.outputs.contains(movieOutput), session.canAddOutput(movieOutput) {
            session.addOutput(movieOutput)
        }

        let formatText = applyBestFormat(to: device)
        if let connection = movieOutput.connection(with: .video), connection.isVideoStabilizationSupported {
            connection.preferredVideoStabilizationMode = .auto
        }
        session.commitConfiguration()
        if !session.isRunning { session.startRunning() }

        let zoomable = device.maxAvailableVideoZoomFactor >= 1.5
        DispatchQueue.main.async {
            self.errorText = nil
            self.activeFormatText = formatText
            self.canZoom = zoomable
            self.zoom = 1
            self.makeRotationCoordinator(for: device)
            self.startLightMonitor()
        }
    }

    /// Picks the requested size/fps; falls back to the closest the device supports.
    private func applyBestFormat(to device: AVCaptureDevice) -> String {
        let wanted = resolution.size
        let matches: (AVCaptureDevice.Format, Int32, Int32) -> Bool = { format, w, h in
            let d = CMVideoFormatDescriptionGetDimensions(format.formatDescription)
            return d.width == w && d.height == h
        }
        let sized = device.formats.filter { matches($0, wanted.width, wanted.height) }
        let withFps = sized.filter { f in f.videoSupportedFrameRateRanges.contains { $0.maxFrameRate >= Double(fps) } }
        let isVideoRange: (AVCaptureDevice.Format) -> Bool = {
            CMFormatDescriptionGetMediaSubType($0.formatDescription) == kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange
        }
        let fallback1080 = device.formats.filter { matches($0, 1920, 1080) }
        guard let format = withFps.first(where: isVideoRange) ?? withFps.first
                ?? sized.first(where: isVideoRange) ?? sized.first
                ?? fallback1080.first(where: isVideoRange) ?? fallback1080.first else {
            return "standart"
        }
        let maxRate = format.videoSupportedFrameRateRanges.map(\.maxFrameRate).max() ?? 30
        let rate = Int32(min(Double(fps), maxRate))
        do {
            try device.lockForConfiguration()
            device.activeFormat = format
            let duration = CMTime(value: 1, timescale: rate)
            device.activeVideoMinFrameDuration = duration
            device.activeVideoMaxFrameDuration = duration
            device.unlockForConfiguration()
        } catch {
            return "standart"
        }
        let d = CMVideoFormatDescriptionGetDimensions(format.formatDescription)
        let label = d.width >= 3840 ? "4K" : "\(min(d.width, d.height))p"
        return "\(label) · \(rate) fps"
    }

    private func makeRotationCoordinator(for device: AVCaptureDevice) {
        rotationObservation = nil
        let coordinator = AVCaptureDevice.RotationCoordinator(device: device, previewLayer: previewLayer)
        rotationCoordinator = coordinator
        rotationObservation = coordinator.observe(\.videoRotationAngleForHorizonLevelPreview, options: [.initial, .new]) { [weak self] coord, _ in
            let angle = coord.videoRotationAngleForHorizonLevelPreview
            DispatchQueue.main.async {
                guard let connection = self?.previewLayer?.connection,
                      connection.isVideoRotationAngleSupported(angle) else { return }
                connection.videoRotationAngle = angle
            }
        }
    }

    // MARK: - Low light

    private func startLightMonitor() {
        lightTimer?.invalidate()
        lightTimer = Timer.scheduledTimer(withTimeInterval: 1.2, repeats: true) { [weak self] _ in
            guard let self, let device = self.videoInput?.device else { return }
            let maxISO = device.activeFormat.maxISO
            let slowShutter = CMTimeGetSeconds(device.exposureDuration) >= 1.0 / 45.0
            let low = device.iso >= maxISO * 0.6 || (slowShutter && device.iso >= maxISO * 0.35)
            if low != self.isLowLight { self.isLowLight = low }
        }
    }

    // MARK: - Zoom

    func setZoom(_ factor: CGFloat) {
        queue.async {
            guard let device = self.videoInput?.device else { return }
            let value = min(max(factor, device.minAvailableVideoZoomFactor), device.maxAvailableVideoZoomFactor)
            do {
                try device.lockForConfiguration()
                device.ramp(toVideoZoomFactor: value, withRate: 8)
                device.unlockForConfiguration()
                DispatchQueue.main.async { self.zoom = factor }
            } catch {
                DispatchQueue.main.async { self.message = "Zoom alınmadı." }
            }
        }
    }

    // MARK: - Recording

    func startRecording() {
        let angle = rotationCoordinator?.videoRotationAngleForHorizonLevelCapture ?? 90
        queue.async {
            guard !self.movieOutput.isRecording, self.session.isRunning else { return }
            if let connection = self.movieOutput.connection(with: .video) {
                if connection.isVideoRotationAngleSupported(angle) { connection.videoRotationAngle = angle }
                if self.movieOutput.availableVideoCodecTypes.contains(.hevc) {
                    self.movieOutput.setOutputSettings([AVVideoCodecKey: AVVideoCodecType.hevc], for: connection)
                }
            }
            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent("prompter-\(UUID().uuidString)")
                .appendingPathExtension("mov")
            self.movieOutput.startRecording(to: url, recordingDelegate: self)
        }
    }

    func stopRecording() {
        queue.async {
            if self.movieOutput.isRecording { self.movieOutput.stopRecording() }
        }
    }

    private func publishError(_ text: String) {
        DispatchQueue.main.async { self.errorText = text }
    }

    private func saveToPhotos(_ url: URL) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                DispatchQueue.main.async {
                    self.message = "Fotolara icazə yoxdur. Ayarlar → Prompter → Şəkillər."
                }
                return
            }
            PHPhotoLibrary.shared().performChanges({
                let request = PHAssetCreationRequest.forAsset()
                request.addResource(with: .video, fileURL: url, options: nil)
            }, completionHandler: { ok, error in
                try? FileManager.default.removeItem(at: url)
                DispatchQueue.main.async {
                    self.message = ok ? "Çəkiliş Fotolara saxlandı" : "Saxlamaq alınmadı: \(error?.localizedDescription ?? "")"
                }
            })
        }
    }
}

extension CameraController: AVCaptureFileOutputRecordingDelegate {
    func fileOutput(_ output: AVCaptureFileOutput, didStartRecordingTo fileURL: URL, from connections: [AVCaptureConnection]) {
        DispatchQueue.main.async {
            self.recordStart = Date()
            self.isRecording = true
        }
    }

    func fileOutput(_ output: AVCaptureFileOutput, didFinishRecordingTo outputFileURL: URL,
                    from connections: [AVCaptureConnection], error: Error?) {
        DispatchQueue.main.async { self.isRecording = false }
        if let error {
            let finished = (error as NSError).userInfo[AVErrorRecordingSuccessfullyFinishedKey] as? Bool ?? false
            guard finished else {
                DispatchQueue.main.async { self.message = "Yazı xətası: \(error.localizedDescription)" }
                return
            }
        }
        saveToPhotos(outputFileURL)
    }
}
