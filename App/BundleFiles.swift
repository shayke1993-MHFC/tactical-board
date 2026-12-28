import Foundation
import WebKit

/// Serves the files in the app's "web" folder as board://app/…, so the page has a fixed address and its storage stays.
final class BundleFiles: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.bundleURL.appendingPathComponent("web", isDirectory: true).standardizedFileURL
    private let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
                         "json": "application/json", "woff2": "font/woff2", "png": "image/png", "svg": "image/svg+xml", "txt": "text/plain; charset=utf-8"]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return task.didFailWithError(URLError(.badURL)) }
        let path = url.path.isEmpty || url.path == "/" ? "index.html" : String(url.path.dropFirst())
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard url.host == "app", file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file),
              let answer = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
                "Content-Type": types[file.pathExtension] ?? "application/octet-stream",
                "Content-Length": String(data.count), "Cache-Control": "no-cache"]) else {
            return task.didFailWithError(URLError(.fileDoesNotExist))
        }
        task.didReceive(answer)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}
