using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Threading;

// Observe activity only. Do not marshal lParam: key codes and typed text stay in the OS.
public static class KeyboardActivity {
    private delegate IntPtr Hook(int code, IntPtr message, IntPtr data);
    private static readonly Hook Callback = Observe;
    private static IntPtr handle;
    private static readonly Stopwatch clock = Stopwatch.StartNew();
    private static long last = -100;
    private static int pending;
    [DllImport("user32.dll", SetLastError=true)]
    private static extern IntPtr SetWindowsHookEx(int id, Hook callback, IntPtr module, uint thread);
    [DllImport("user32.dll")]
    private static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr message, IntPtr data);
    [DllImport("user32.dll")]
    private static extern bool UnhookWindowsHookEx(IntPtr hook);
    [DllImport("kernel32.dll", CharSet=CharSet.Auto)]
    private static extern IntPtr GetModuleHandle(string name);
    private static IntPtr Observe(int code, IntPtr message, IntPtr data) {
        long now = clock.ElapsedMilliseconds;
        if (code >= 0 && (message.ToInt64() == 0x100 || message.ToInt64() == 0x104) && now - last >= 80) {
            last = now;
            Interlocked.Exchange(ref pending, 1);
        }
        return CallNextHookEx(handle, code, message, data);
    }
    [STAThread]
    public static int Main() {
        // Parent-owned pipe closes even if the desktop app crashes.
        var lifetime = new Thread(() => { Console.In.ReadToEnd(); Environment.Exit(0); });
        lifetime.IsBackground = true;
        lifetime.Start();
        handle = SetWindowsHookEx(13, Callback, GetModuleHandle(null), 0);
        if (handle == IntPtr.Zero) { Console.WriteLine("unavailable"); return 3; }
        Console.WriteLine("ready");
        // Keep pipe I/O out of the hook: Windows removes low-level hooks that time out.
        var output = new Thread(() => {
            try {
                while (true) {
                    Thread.Sleep(40);
                    if (Interlocked.Exchange(ref pending, 0) != 0) Console.WriteLine("pulse");
                }
            } catch (System.IO.IOException) { Environment.Exit(0); }
        });
        output.IsBackground = true;
        output.Start();
        try { Application.Run(); } finally { UnhookWindowsHookEx(handle); }
        return 0;
    }
}
