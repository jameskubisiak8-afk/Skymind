import UIKit
import Speech
import AVFoundation
import WebKit
import EventKitUI
import MessageUI

@main
final class SkyMind: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    let phone = PhoneController()
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let screen = UIWindow(frame: UIScreen.main.bounds)
        screen.rootViewController = phone
        screen.overrideUserInterfaceStyle = .dark
        screen.makeKeyAndVisible()
        window = screen
        if let url = options?[.url] as? URL { _ = phone.receive(url) }
        return true
    }
    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        phone.receive(url)
    }
}

final class PhoneController: UIViewController, AVSpeechSynthesizerDelegate, WKScriptMessageHandler, WKNavigationDelegate,
    EKEventEditViewDelegate, MFMessageComposeViewControllerDelegate, MFMailComposeViewControllerDelegate {
    private let store = EKEventStore()
    private var web: WKWebView!
    private var pending: String?
    private var ready = false


    // A fresh identifier isolates permission callbacks and speech results from later drafts.
    private let engine = AVAudioEngine()
    private var recognition: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var listening: Int?
    private var transcript = ""
    private var tapped = false
    private let speaker = AVSpeechSynthesizer()
    private var spoken: AVSpeechUtterance?
    private var reading: Int?

    private func beginVoice(_ id: Int) {
        cancelVoice()
        listening = id
        transcript = ""
        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            DispatchQueue.main.async {
                guard let self, self.listening == id else { return }
                guard status == .authorized else {
                    self.finishVoice("Allow speech recognition in Settings or type instead.")
                    return
                }
                AVAudioApplication.requestRecordPermission { [weak self] granted in
                    DispatchQueue.main.async {
                        guard let self, self.listening == id else { return }
                        guard granted else {
                            self.finishVoice("Allow microphone access in Settings or type instead.")
                            return
                        }
                        self.capture(id)
                    }
                }
            }
        }
    }
    private func capture(_ id: Int) {
        guard let service = SFSpeechRecognizer(locale: Locale.current), service.isAvailable else {
            finishVoice("Speech recognition is unavailable for this language. Try keyboard dictation.")
            return
        }
        recognizer = service
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement)
            try session.setActive(true)
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else {
                finishVoice("Microphone unavailable.")
                return
            }
            let audio = SFSpeechAudioBufferRecognitionRequest()
            request = audio
            audio.shouldReportPartialResults = true
            if service.supportsOnDeviceRecognition { audio.requiresOnDeviceRecognition = true }
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in audio.append(buffer) }
            tapped = true
            recognition = service.recognitionTask(with: audio) { [weak self] result, error in
                DispatchQueue.main.async {
                    guard let self, self.listening == id else { return }
                    if let result { self.transcript = result.bestTranscription.formattedString }
                    if result?.isFinal == true || error != nil {
                        self.finishVoice(self.transcript.isEmpty ? "No speech detected. Try again." : "")
                    } else {
                        self.reportVoice(id, "", false)
                    }
                }
            }
            engine.prepare()
            try engine.start()
            DispatchQueue.main.asyncAfter(deadline: .now() + 45) { [weak self] in
                if self?.listening == id { self?.finishVoice("") }
            }
        } catch { finishVoice("Unable to start the microphone. Try again.") }
    }
    private func reportVoice(_ id: Int, _ error: String, _ final: Bool) {
        web.callAsyncJavaScript("window.skyTranscript(id,text,error,done)", arguments: [
            "id": id, "text": transcript, "error": error, "done": final
        ], in: nil, in: .page, completionHandler: nil)
    }
    private func finishVoice(_ error: String) {
        guard let id = listening else { return }
        reportVoice(id, error, true)
        cancelVoice()
    }
    private func cancelVoice() {
        guard listening != nil else { return }
        listening = nil
        engine.stop()
        if tapped { engine.inputNode.removeTap(onBus: 0); tapped = false }
        request?.endAudio()
        recognition?.cancel()
        recognition = nil
        request = nil
        recognizer = nil
        transcript = ""
        let session = AVAudioSession.sharedInstance()
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        try? session.setCategory(.ambient)
    }
    @objc private func pauseSpeech() {
        finishVoice("")
        speaker.stopSpeaking(at: .immediate)
    }
    private func readDone(_ utterance: AVSpeechUtterance) {
        guard spoken === utterance, let id = reading else { return }
        spoken = nil
        reading = nil
        web.callAsyncJavaScript("window.skyReadEnd(id,false)", arguments: ["id":id], in: nil, in: .page, completionHandler: nil)
    }
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) { readDone(utterance) }
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) { readDone(utterance) }

    override func viewDidLoad() {
        super.viewDidLoad()
        speaker.delegate = self
        NotificationCenter.default.addObserver(self, selector: #selector(pauseSpeech), name: UIApplication.didEnterBackgroundNotification, object: nil)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.userContentController.add(self, name: "sky")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.isOpaque = false
        view.backgroundColor = UIColor(red: 0.043, green: 0.047, blue: 0.086, alpha: 1)
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor)
        ])
        guard let page = Bundle.main.url(forResource: "index", withExtension: "html") else {
            fatalError("Missing mobile UI. Run node mobile/build.mjs before building.")
        }
        web.loadFileURL(page, allowingReadAccessTo: page)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.isFileURL == true && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        deliver()
    }
    func receive(_ url: URL) -> Bool {
        let code = url.lastPathComponent
        guard url.scheme == "skymind", url.host == "plan", (1...6000).contains(code.utf8.count),
              code.range(of: "[^A-Za-z0-9_-]", options: .regularExpression) == nil else { return false }
        pending = code
        deliver()
        return true
    }
    private func deliver() {
        guard ready, let code = pending else { return }
        pending = nil
        web.callAsyncJavaScript("window.skyReceive(code)", arguments: ["code": code], in: nil, in: .page, completionHandler: nil)
    }
    private func unavailable() {
        let alert = UIAlertController(title: "App unavailable", message: "Check that your phone supports this action or copy the details manually.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }
    private func open(_ url: URL?) {
        guard let url else { unavailable(); return }
        UIApplication.shared.open(url, options: [:]) { ok in if !ok { self.unavailable() } }
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, web.url?.isFileURL == true,
              let item = message.body as? [String: Any], let type = item["type"] as? String else { return }
        let text = item["message"] as? String ?? ""
        let phone = (item["phone"] as? String ?? "").filter { $0.isNumber || $0 == "+" }
        switch type {
        case "listen":
            if let id = item["id"] as? Int { beginVoice(id) }
        case "stopVoice":
            if let id = item["id"] as? Int, listening == id { finishVoice("") }
        case "cancelVoice": cancelVoice()
        case "read":
            speaker.stopSpeaking(at: .immediate)
            reading = item["id"] as? Int
            let words = AVSpeechUtterance(string: text)
            let rate = item["rate"] as? Double ?? 1
            words.rate = AVSpeechUtteranceDefaultSpeechRate * Float(max(0.8, min(1.3, rate)))
            spoken = words
            speaker.speak(words)
        case "stopReading": speaker.stopSpeaking(at: .immediate)
        case "copy", "chat":
            UIPasteboard.general.setItems([["public.utf8-plain-text": text]], options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(300)])
            if type == "chat" { open(URL(string: "https://chatgpt.com/")) }
        case "sms":
            guard MFMessageComposeViewController.canSendText() else { unavailable(); return }
            let composer = MFMessageComposeViewController()
            composer.messageComposeDelegate = self
            if !phone.isEmpty { composer.recipients = [phone] }
            composer.body = text
            present(composer, animated: true)
        case "call":
            if !phone.isEmpty { open(URL(string: "tel:" + phone)) }
        case "maps":
            var parts = URLComponents(string: "https://maps.apple.com/")
            parts?.queryItems = [URLQueryItem(name: "daddr", value: item["destination"] as? String)]
            open(parts?.url)
        case "email":
            guard let email = item["email"] as? String else { return }
            guard MFMailComposeViewController.canSendMail() else {
                var parts = URLComponents()
                parts.scheme = "mailto"
                parts.path = email
                parts.queryItems = [URLQueryItem(name: "subject", value: item["subject"] as? String), URLQueryItem(name: "body", value: text)]
                open(parts.url)
                return
            }
            let mail = MFMailComposeViewController()
            mail.mailComposeDelegate = self
            mail.setToRecipients([email])
            mail.setSubject(item["subject"] as? String ?? "")
            mail.setMessageBody(text, isHTML: false)
            present(mail, animated: true)
        case "calendar":
            guard let from = item["from"] as? Double, let to = item["to"] as? Double, from < to else { return }
            let editor = EKEventEditViewController()
            let event = EKEvent(eventStore: store)
            event.title = item["title"] as? String
            event.location = item["destination"] as? String
            event.startDate = Date(timeIntervalSince1970: from / 1000)
            event.endDate = Date(timeIntervalSince1970: to / 1000)
            editor.eventStore = store
            editor.event = event
            editor.editViewDelegate = self
            present(editor, animated: true)
        case "share":
            let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            present(sheet, animated: true)
        default: break
        }
    }
    func eventEditViewController(_ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction) {
        controller.dismiss(animated: true)
    }
    func messageComposeViewController(_ controller: MFMessageComposeViewController, didFinishWith result: MessageComposeResult) {
        controller.dismiss(animated: true)
    }
    func mailComposeController(_ controller: MFMailComposeViewController, didFinishWith result: MFMailComposeResult, error: Error?) {
        controller.dismiss(animated: true)
    }
}
