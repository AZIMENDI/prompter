import Foundation

struct Script: Codable, Identifiable, Equatable {
    var id = UUID()
    var title: String
    var body: String
    var updatedAt = Date()

    var paragraphs: [String] {
        body.components(separatedBy: .newlines)
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
    }

    var wordCount: Int {
        body.split(whereSeparator: { $0.isWhitespace }).count
    }

    /// Rough reading time at ~140 words per minute.
    var readingTimeText: String {
        let seconds = Int((Double(wordCount) / 140.0 * 60).rounded())
        return String(format: "%02d:%02d", seconds / 60, seconds % 60)
    }
}

/// Scripts saved as JSON in the app's Documents folder.
final class ScriptStore: ObservableObject {
    @Published private(set) var scripts: [Script] = []
    @Published var activeID: UUID? {
        didSet { UserDefaults.standard.set(activeID?.uuidString, forKey: Self.activeKey) }
    }

    private static let activeKey = "activeScriptID"
    private let fileURL: URL = {
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return docs.appendingPathComponent("scripts.json")
    }()

    var active: Script? {
        scripts.first { $0.id == activeID } ?? scripts.first
    }

    init() {
        load()
        if scripts.isEmpty {
            let demo = Script(title: "Nümunə ssenari", body: Self.demoText)
            scripts = [demo]
            activeID = demo.id
            save()
        } else if let raw = UserDefaults.standard.string(forKey: Self.activeKey) {
            activeID = UUID(uuidString: raw)
        }
    }

    func create() -> Script {
        let script = Script(title: "Yeni ssenari", body: "")
        scripts = [script] + scripts
        save()
        return script
    }

    func update(_ script: Script) {
        var changed = script
        changed.updatedAt = Date()
        let trimmed = changed.title.trimmingCharacters(in: .whitespacesAndNewlines)
        changed.title = trimmed.isEmpty ? "Adsız ssenari" : String(trimmed.prefix(80))
        scripts = scripts.map { $0.id == changed.id ? changed : $0 }
        save()
    }

    func delete(_ id: UUID) {
        scripts = scripts.filter { $0.id != id }
        if activeID == id { activeID = scripts.first?.id }
        save()
    }

    private func load() {
        guard let data = try? Data(contentsOf: fileURL) else { return }
        do {
            scripts = try JSONDecoder().decode([Script].self, from: data)
        } catch {
            print("scripts.json could not be read: \(error)")
        }
    }

    private func save() {
        do {
            let data = try JSONEncoder().encode(scripts)
            try data.write(to: fileURL, options: .atomic)
        } catch {
            print("scripts.json could not be saved: \(error)")
        }
    }

    private static let demoText = """
    Salam, Azimandi Team! Bu, öz teleprompterimizdir.
    Mətn kameranın düz altında gedir, ona görə gözlərin linzaya yaxın qalır və tamaşaçı elə bilir ki, ona baxırsan.
    Mətnə bir dəfə toxun, sürüşməyə başlasın. Yenidən toxun, dayansın. Barmaqla yuxarı-aşağı çəkib istədiyin yerə qayıda bilərsən.
    Soldakı tutacaq sürəti, sağdakı təkər şrift ölçüsünü dəyişir. Kamera panelinin yuxarısındakı xətti çəkəndə mətn sahəsi böyüyür və ya kiçilir.
    Mavi düyməyə basanda 4K yazı başlayır və çəkiliş birbaşa Fotolara düşür.
    Azimandi Team həmişə 1 addım öndədir.
    """
}
