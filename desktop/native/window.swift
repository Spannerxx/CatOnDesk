import AppKit
import CoreGraphics
import Foundation

// Only geometry of a regular foreground application is emitted.
let parent = getppid()
DispatchQueue.global().async {
    _ = FileHandle.standardInput.readDataToEndOfFile()
    exit(0)
}
func foreground() -> String {
    guard let app = NSWorkspace.shared.frontmostApplication, app.activationPolicy == .regular,
          app.processIdentifier != parent,
          let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]]
    else { return "-" }
    for window in windows {
        guard (window[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value == app.processIdentifier,
              (window[kCGWindowLayer as String] as? Int) == 0,
              let b = window[kCGWindowBounds as String] as? [String: NSNumber],
              let x=b["X"], let y=b["Y"], let w=b["Width"], let h=b["Height"],
              w.intValue>120, h.intValue>80 else { continue }
        return [x,y,w,h].map { $0.stringValue }.joined(separator: " ")
    }
    return "-"
}
var previous = ""
func refreshWindow(){
    let current = autoreleasepool { foreground() }
    if current != previous {
        FileHandle.standardOutput.write(Data((current+"\n").utf8))
        previous = current
    }
}
refreshWindow()
_ = Timer.scheduledTimer(withTimeInterval: 0.4, repeats: true) { _ in refreshWindow() }
RunLoop.main.run()
