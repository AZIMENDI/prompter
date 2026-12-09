import SwiftUI

struct ScriptsView: View {
    @EnvironmentObject private var store: ScriptStore
    @Environment(\.dismiss) private var dismiss
    @State private var path: [UUID] = []

    var body: some View {
        NavigationStack(path: $path) {
            List {
                if store.scripts.isEmpty {
                    Text("Hələ ssenari yoxdur. Yuxarıdakı + ilə əlavə et.")
                        .foregroundStyle(.secondary)
                }
                ForEach(store.scripts) { script in
                    HStack {
                        Button {
                            store.activeID = script.id
                            dismiss()
                        } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(script.title).font(.headline).lineLimit(1)
                                Text("\(script.wordCount) söz · ~\(script.readingTimeText)")
                                    .font(.footnote).foregroundStyle(.secondary)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                        }
                        .buttonStyle(.plain)
                        if script.id == store.active?.id {
                            Image(systemName: "checkmark.circle.fill").foregroundStyle(Theme.blue)
                        }
                        Button("Redaktə") { path.append(script.id) }
                            .buttonStyle(.bordered)
                            .font(.footnote)
                    }
                }
                .onDelete { offsets in
                    offsets.map { store.scripts[$0].id }.forEach(store.delete)
                }
            }
            .navigationTitle("Ssenarilər")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { Button("Bağla") { dismiss() } }
                ToolbarItem(placement: .topBarTrailing) {
                    Button { path.append(store.create().id) } label: { Image(systemName: "plus") }
                }
            }
            .navigationDestination(for: UUID.self) { id in
                ScriptEditor(scriptID: id, onUse: { dismiss() })
            }
        }
        .presentationDragIndicator(.visible)
    }
}

struct ScriptEditor: View {
    let scriptID: UUID
    let onUse: () -> Void

    @EnvironmentObject private var store: ScriptStore
    @State private var title = ""
    @State private var body_ = ""
    @State private var loaded = false

    var body: some View {
        VStack(spacing: 10) {
            TextField("Başlıq", text: $title)
                .font(.headline)
                .padding(12)
                .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
            TextEditor(text: $body_)
                .font(.system(size: 15, design: .monospaced))
                .scrollContentBackground(.hidden)
                .padding(8)
                .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
            HStack {
                Button {
                    if let text = UIPasteboard.general.string {
                        body_ = body_.isEmpty ? text : body_ + "\n" + text
                    }
                } label: {
                    Label("Yapışdır", systemImage: "doc.on.clipboard").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                Button {
                    save()
                    store.activeID = scriptID
                    onUse()
                } label: {
                    Text("Bunu oxu").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .tint(Theme.blue)
            }
            .controlSize(.large)
        }
        .padding()
        .navigationTitle("Ssenari")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            guard !loaded, let script = store.scripts.first(where: { $0.id == scriptID }) else { return }
            title = script.title
            body_ = script.body
            loaded = true
        }
        .onDisappear(perform: save)
    }

    private func save() {
        guard loaded, var script = store.scripts.first(where: { $0.id == scriptID }) else { return }
        guard script.title != title || script.body != body_ else { return }
        script.title = title
        script.body = body_
        store.update(script)
    }
}
