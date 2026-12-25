using System;
using System.Runtime.InteropServices;
using System.Threading;

public static class WindowGeometry {
    [StructLayout(LayoutKind.Sequential)]
    struct Rect { public int left,top,right,bottom; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int flag,out Rect rect,int size);
    static string Foreground(uint parent) {
        IntPtr h=GetForegroundWindow();
        uint pid;
        GetWindowThreadProcessId(h,out pid);
        Rect b;
        if(h==IntPtr.Zero || h==GetShellWindow() || pid==parent || IsIconic(h) ||
           DwmGetWindowAttribute(h,9,out b,Marshal.SizeOf(typeof(Rect)))!=0)return "-";
        int width=b.right-b.left,height=b.bottom-b.top;
        if(width<120 || height<80)return "-";
        return string.Format("{0} {1} {2} {3}",b.left,b.top,width,height);
    }
    public static void Main(string[] args) {
        var lifetime=new Thread(()=>{Console.In.ReadToEnd();Environment.Exit(0);});
        lifetime.IsBackground=true;
        lifetime.Start();
        uint parent=uint.Parse(args[0]);
        string previous=null;
        while(true){
            string current=Foreground(parent);
            if(previous!=current){Console.WriteLine(current);previous=current;}
            Thread.Sleep(400);
        }
    }
}
