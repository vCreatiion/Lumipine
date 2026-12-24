# Opens the user's browser, then moves its new window over the widget. If that fails the window simply stays where it opened.
param([string]$Exe, [string]$Argument, [int]$X, [int]$Y, [int]$W, [int]$H, [switch]$CompileOnly)
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class Win {
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each f, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public static List<IntPtr> Of(string name) {
    var found = new List<IntPtr>();
    EnumWindows((h, p) => {
      if (!IsWindowVisible(h) || GetWindowTextLength(h) == 0) return true;
      uint pid; GetWindowThreadProcessId(h, out pid);
      try { if (Process.GetProcessById((int)pid).ProcessName.Equals(name, StringComparison.OrdinalIgnoreCase)) found.Add(h); } catch (ArgumentException) {}
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
'@
if ($CompileOnly) { 'compiled'; exit }
$name = [IO.Path]::GetFileNameWithoutExtension($Exe)
if ($name -eq 'launcher') { $name = 'opera' }
$before = [Win]::Of($name)
if ($name -eq 'firefox') { Start-Process -FilePath $Exe -ArgumentList '-new-window', "`"$Argument`"" }
elseif ($name -eq 'opera') { Start-Process -FilePath $Exe -ArgumentList '--new-window', "`"$Argument`"" }
else { Start-Process -FilePath $Exe -ArgumentList "`"--app=$Argument`"" }
foreach ($i in 1..40) {
  Start-Sleep -Milliseconds 200
  $new = [Win]::Of($name) | Where-Object { $before -notcontains $_ } | Select-Object -First 1
  if ($new) {
    Start-Sleep -Milliseconds 300
    $null = [Win]::ShowWindow($new, 9)
    $null = [Win]::SetWindowPos($new, [IntPtr]::Zero, $X, $Y, $W, $H, 0x0040)
    $null = [Win]::SetForegroundWindow($new)
    break
  }
}
