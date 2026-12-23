import Foundation
import CoreGraphics

// Listen-only. Never read key codes, Unicode, clipboard or target application.
func emit(_ value: String) {
    FileHandle.standardOutput.write(Data((value + "\n").utf8))
}
if !CGPreflightListenEventAccess() {
    if CommandLine.arguments.contains("--request") { _ = CGRequestListenEventAccess() }
    if !CGPreflightListenEventAccess() { emit("permission-required"); exit(2) }
}
// The parent keeps stdin open. A crash or forced exit closes it and stops monitoring.
DispatchQueue.global().async {
    _ = FileHandle.standardInput.readDataToEndOfFile()
    exit(0)
}
var lastPulse: UInt64 = 0
let pulseLock = NSLock()
var pendingPulse = false
var eventTap: CFMachPort?
let callback: CGEventTapCallBack = { _, type, event, _ in
    if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
        if let tap = eventTap { CGEvent.tapEnable(tap: tap, enable: true) }
    } else if type == .keyDown {
        let now = DispatchTime.now().uptimeNanoseconds
        if now - lastPulse >= 80_000_000 {
            lastPulse = now
            pulseLock.lock(); pendingPulse = true; pulseLock.unlock()
        }
    }
    return Unmanaged.passUnretained(event)
}
eventTap = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap,
    options: .listenOnly, eventsOfInterest: CGEventMask(1) << CGEventType.keyDown.rawValue,
    callback: callback, userInfo: nil)
guard let tap = eventTap else { emit("unavailable"); exit(3) }
let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, tap, 0)
CFRunLoopAddSource(CFRunLoopGetCurrent(), source, .commonModes)
CGEvent.tapEnable(tap: tap, enable: true)
emit("ready")
// Pipe writes must not block the event tap's callback thread.
let output = DispatchSource.makeTimerSource(queue: DispatchQueue(label: "emotion-pet.input-output"))
output.schedule(deadline: .now(), repeating: .milliseconds(40))
output.setEventHandler {
    pulseLock.lock(); let pending = pendingPulse; pendingPulse = false; pulseLock.unlock()
    if pending { emit("pulse") }
}
output.resume()
CFRunLoopRun()
