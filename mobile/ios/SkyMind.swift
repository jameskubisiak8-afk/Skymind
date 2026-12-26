import UIKit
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

final class PhoneController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate,
    EKEventEditViewDelegate, MFMessageComposeViewControllerDelegate, MFMailComposeViewControllerDelegate {
    private let store = EKEventStore()
    private var web: WKWebView!
    private var pending: String?
    private var ready = false

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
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
                open(parts?.url)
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
