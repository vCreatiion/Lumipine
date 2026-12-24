# Waits for a game store's own window and lays it over the launcher widget. If none shows up, nothing is moved.
param([string]$Names, [int]$X, [int]$Y, [int]$W, [int]$H, [switch]$CompileOnly)
Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class Client {
  delegate bool Each(IntPtr h, IntPtr p);
  [StructLayout(LayoutKind.Sequential)] struct Box { public int L; public int T; public int R; public int B; }
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out Box r);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public static IntPtr Biggest(string names) {
    IntPtr best = IntPtr.Zero; long size = 200000; string[] list = names.Split(',');
    EnumWindows((h, p) => {
      if (!IsWindowVisible(h) || GetWindowTextLength(h) == 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid); string name = "";
      try { name = Process.GetProcessById((int)pid).ProcessName; } catch (ArgumentException) { return true; }
      if (Array.FindIndex(list, n => n.Equals(name, StringComparison.OrdinalIgnoreCase)) < 0) return true;
      Box r; if (!GetWindowRect(h, out r)) return true; long a = (long)(r.R - r.L) * (r.B - r.T);
      if (a > size) { size = a; best = h; } return true;
    }, IntPtr.Zero);
    return best;
  }
}
'@
if ($CompileOnly) { 'compiled'; exit }
foreach ($i in 1..120) {
  Start-Sleep -Milliseconds 250
  $h = [Client]::Biggest($Names)
  if ($h -ne [IntPtr]::Zero) {
    Start-Sleep -Milliseconds 350
    $null = [Client]::ShowWindow($h, 9)
    $null = [Client]::SetWindowPos($h, [IntPtr]::Zero, $X, $Y, $W, $H, 0x0040)
    $null = [Client]::SetForegroundWindow($h)
    break
  }
}
