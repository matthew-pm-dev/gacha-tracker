# Is Explorer (Start menu, taskbar, Alt+Tab) getting slower? For testing screen sharing on Windows before 11 24H2.
# Why, and the whole test: "Windows gets slow" in docs/SCREEN-READING.md.
#
#   powershell -ExecutionPolicy Bypass -File scripts\ui\explorer-check.ps1            one line, now
#   powershell -ExecutionPolicy Bypass -File scripts\ui\explorer-check.ps1 -Watch     a line every 10 seconds, until Ctrl+C
#
# It opens and closes a tiny window a few times (you may see it blink in a corner) and measures how much work Explorer
# does each time. That work grows with everything Windows forgot to clean up. It changes nothing else. Leave the
# mouse and other windows alone meanwhile, because everything Explorer does counts.
param([switch]$Watch, [int]$Every = 10, [int]$Windows = 5)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Shell {
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string name);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
}
'@

function Get-Shell {
  # The Explorer with the taskbar. Folder windows can have their own.
  $id = 0
  [void][Shell]::GetWindowThreadProcessId([Shell]::FindWindow('Shell_TrayWnd', $null), [ref]$id)
  if (-not $id) { throw 'Explorer is not running, or is just restarting.' }
  Get-Process -Id $id
}

function Measure-Shell {
  $shell = Get-Shell
  $before = $shell.TotalProcessorTime.TotalMilliseconds
  for ($i = 0; $i -lt $Windows; $i++) {
    $form = New-Object System.Windows.Forms.Form -Property @{ Text = 'Explorer check'; Width = 120; Height = 60; StartPosition = 'Manual'; Location = (New-Object System.Drawing.Point 0, 0) }
    $form.Show()
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 150
    $form.Close()
    $form.Dispose()
    Start-Sleep -Milliseconds 150
  }
  # Explorer may be behind: wait until it's quiet, 60 seconds at most.
  $last = -1
  for ($i = 0; $i -lt 120; $i++) {
    $shell.Refresh()
    $now = $shell.TotalProcessorTime.TotalMilliseconds
    if ($now - $last -lt 20) { break }
    $last = $now
    Start-Sleep -Milliseconds 500
  }
  [pscustomobject]@{
    Time = Get-Date -Format 'HH:mm:ss'
    'Work per window (ms)' = [math]::Round(($now - $before) / $Windows)
    'Explorer memory (MB)' = [math]::Round($shell.PrivateMemorySize64 / 1MB)
    'Explorer id' = $shell.Id # another one: it restarted, so start over
  }
}

if ($Watch) { while ($true) { Measure-Shell; Start-Sleep -Seconds $Every } } else { Measure-Shell }
