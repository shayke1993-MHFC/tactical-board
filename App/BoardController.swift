import UIKit
import WebKit

/// Shows the board that is packed inside the app, and gives it what a page can't do alone:
/// the share sheet, keeping the screen on, and the color of the status bar.
final class BoardController: UIViewController, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    private static let home = URL(string: "board://app/index.html")!
    private var web: WKWebView!
    private var darkText = false

    override var preferredStatusBarStyle: UIStatusBarStyle { darkText ? .darkContent : .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let green = UIColor(named: "Launch") ?? .black
        view.backgroundColor = green

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleFiles(), forURLScheme: "board")
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "app")
        config.allowsInlineMediaPlayback = true

        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.navigationDelegate = self
        web.uiDelegate = self
        web.isOpaque = false
        web.backgroundColor = green
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        if #available(iOS 16.4, *) { web.isInspectable = true }
        #endif
        view.addSubview(web)
        web.load(URLRequest(url: Self.home))
    }

    // MARK: Navigation

    /// Only the packed page opens here. A web link opens in the browser.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.scheme == "board" || url.scheme == "about" { return .allow }
        if url.scheme == "https", action.navigationType == .linkActivated { await UIApplication.shared.open(url) }
        return .cancel
    }

    /// iPadOS may stop the page to free memory. Everything is saved, so it just opens again.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        UIApplication.shared.isIdleTimerDisabled = false
        webView.load(URLRequest(url: Self.home))
    }

    // MARK: Messages from the page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.`protocol` == "board",
              let body = message.body as? [String: Any], let act = body["act"] as? String else { return (nil, "bad message") }
        switch act {
        case "awake":
            UIApplication.shared.isIdleTimerDisabled = body["on"] as? Bool ?? false
            return (true, nil)
        case "darkText":
            darkText = body["on"] as? Bool ?? false
            setNeedsStatusBarAppearanceUpdate()
            return (true, nil)
        case "share":
            guard let name = body["name"] as? String, let text = body["data"] as? String, let data = Data(base64Encoded: text) else { return (nil, "bad file") }
            do { return (try await share(data, name: name), nil) } catch { return (nil, error.localizedDescription) }
        default:
            return (nil, "unknown message")
        }
    }

    /// Returns false when the person closes the sheet without choosing anything.
    private func share(_ data: Data, name: String) async throws -> Bool {
        guard presentedViewController == nil else { return false }
        // One folder, emptied before every share: the last file must stay while another app may still read it.
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("share", isDirectory: true)
        try? FileManager.default.removeItem(at: folder)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let safe = name.replacingOccurrences(of: "/", with: "-")
        let file = folder.appendingPathComponent(safe.isEmpty ? "file" : safe)
        try data.write(to: file)

        return await withCheckedContinuation { (done: CheckedContinuation<Bool, Never>) in
            let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
            sheet.popoverPresentationController?.permittedArrowDirections = []
            var answered = false
            sheet.completionWithItemsHandler = { _, completed, _, _ in
                // Can be called again if the person goes back and picks something else.
                if answered { return }
                answered = true
                done.resume(returning: completed)
            }
            present(sheet, animated: true)
        }
    }
}
