# Helper for the music widgets. Reads one command per line, answers with one line of JSON.
param([ValidateSet('Spotify','AppleMusic','YTMusic')][string]$App = 'Spotify', [switch]$CompileOnly)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false

Add-Type -TypeDefinition @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumerator {}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int EnumAudioEndpoints(int flow, int mask, out IntPtr devices); int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 { int NotImpl1(); int NotImpl2(); int GetSessionEnumerator(out IAudioSessionEnumerator e); }
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator { int GetCount(out int n); int GetSession(int i, out IAudioSessionControl2 s); }
[Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 {
  int N1(); int N2(); int N3(); int N4(); int N5(); int N6(); int N7(); int N8(); int N9(); int N10(); int N11();
  [PreserveSig] int GetProcessId(out uint pid);
}
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume { int SetMasterVolume(float level, ref Guid ctx); int GetMasterVolume(out float level); }

public static class SpotifyVolume {
  // Gets (set < 0) or sets Spotify's own slider in the Windows volume mixer. Returns -1 if it has no audio session.
  public static float Run(float set, string app) {
    var en = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
    IMMDevice dev; en.GetDefaultAudioEndpoint(0, 1, out dev);
    Guid iid = typeof(IAudioSessionManager2).GUID; object o; dev.Activate(ref iid, 23, IntPtr.Zero, out o);
    IAudioSessionEnumerator list; ((IAudioSessionManager2)o).GetSessionEnumerator(out list);
    int n; list.GetCount(out n); float result = -1;
    for (int i = 0; i < n; i++) {
      IAudioSessionControl2 s; list.GetSession(i, out s);
      uint pid; s.GetProcessId(out pid);
      try { if (!Process.GetProcessById((int)pid).ProcessName.Equals(app, StringComparison.OrdinalIgnoreCase)) continue; }
      catch (ArgumentException) { continue; }
      var v = (ISimpleAudioVolume)s; Guid ctx = Guid.Empty;
      if (set >= 0) v.SetMasterVolume(Math.Min(1f, set), ref ctx);
      v.GetMasterVolume(out result);
    }
    return result;
  }
}
'@

if ($CompileOnly) { 'compiled'; exit }

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(5000)) { throw 'timeout' }; $t.Result }

$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
$manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$null = [Windows.Storage.Streams.IInputStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
# call through reflection: PowerShell often can't convert the returned COM object to a stream by itself
$asStream = [System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead', [type[]]@([Windows.Storage.Streams.IInputStream]))
$lastKey = ''; $artTries = 0

function Get-Art($thumb) {
  $stream = Await ($thumb.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
  $net = $asStream.Invoke($null, @($stream))
  $mem = New-Object IO.MemoryStream
  $net.CopyTo($mem); $net.Dispose()
  'data:image/png;base64,' + [Convert]::ToBase64String($mem.ToArray())
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
  $reply = @{ running = $false }
  try {
    $cmd, $value = $line.Split(' ')
    if ($App -eq 'YTMusic') {
      # its own app or this widget first, then whichever browser is playing
      $all = @($manager.GetSessions()); $s = $all | Where-Object { $_.SourceAppUserModelId -match 'youtube.?music|ytmdesktop|cinhimbnkkaeohfgghhklpknlkffjgod|Lumipine' } | Select-Object -First 1
      if (-not $s) { $web = @($all | Where-Object { $_.SourceAppUserModelId -match 'chrome|edge|opera|firefox|308046B0AF4A39CB|brave|vivaldi|arc|zen' }); $s = $web | Where-Object { $_.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing' } | Select-Object -First 1; if (-not $s) { $s = $web | Select-Object -First 1 } }
      $exe = 'chrome'; if ($s) { $exe = switch -Regex ($s.SourceAppUserModelId) { 'Lumipine' { 'Lumipine'; break } 'ytmdesktop' { 'youtube-music-desktop-app'; break } 'edge' { 'msedge'; break } 'opera' { 'opera'; break } 'firefox|308046B0AF4A39CB' { 'firefox'; break } 'brave' { 'brave'; break } 'vivaldi' { 'vivaldi'; break } 'zen' { 'zen'; break } 'arc' { 'arc'; break } default { 'chrome' } } }
    } else { $exe = $App; $s = $manager.GetSessions() | Where-Object { $_.SourceAppUserModelId -match $App } | Select-Object -First 1 }
    if ($s) {
      if ($cmd -eq 'toggle') { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
      if ($cmd -eq 'next')   { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
      if ($cmd -eq 'prev')   { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
      if ($cmd -eq 'seek') {
        $ticks = [long]([double]::Parse($value, [Globalization.CultureInfo]::InvariantCulture) * 10000000)
        $null = Await ($s.TryChangePlaybackPositionAsync($ticks)) ([bool])
      }
      $set = -1
      if ($cmd -eq 'volume') { $set = [float]::Parse($value, [Globalization.CultureInfo]::InvariantCulture) }
      $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $time = $s.GetTimelineProperties()
      $artist = $p.Artist
      # Apple Music puts "artist <dash> album" in the artist field
      if ($App -eq 'AppleMusic') { $artist = ($artist -split " $([char]0x2014) ")[0] }
      $key = "$($p.Title)|$artist"
      $playing = $s.GetPlaybackInfo().PlaybackStatus.ToString() -eq 'Playing'
      # Spotify reports the position only now and then, so add the time passed since
      $position = $time.Position.TotalSeconds
      if ($playing) { $position += [Math]::Max(0, ([DateTimeOffset]::Now - $time.LastUpdatedTime).TotalSeconds) }
      $position = [Math]::Min($position, $time.EndTime.TotalSeconds)
      $reply = @{ running = $true; key = $key; title = $p.Title; artist = $artist
        playing = $playing
        position = $position; duration = $time.EndTime.TotalSeconds; volume = -1 }
      try { $reply.volume = [SpotifyVolume]::Run($set, $exe) } catch {}
      # the cover can arrive a moment after the title, so read it a few times per song
      if ($key -ne $lastKey) { $lastKey = $key; $artTries = 10 }
      if ($artTries -gt 0 -and $p.Thumbnail) { $artTries--; try { $reply.art = Get-Art $p.Thumbnail; $artTries = [Math]::Min($artTries, 2) } catch { $reply.artError = "$($_.Exception.Message)" } }
    }
  } catch { $reply = @{ running = $false; error = "$($_.Exception.Message)" } }
  [Console]::Out.WriteLine((ConvertTo-Json $reply -Compress))
}
