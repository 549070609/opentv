# Exercise a real owned Win32 message box, even on an English Windows runner.
param([string]$Message, [string]$Caption)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class FixtureWindow {
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindow(string className, string title);
    [DllImport("user32.dll")]
    public static extern IntPtr GetWindow(IntPtr hwnd, uint command);
    [DllImport("user32.dll")]
    public static extern IntPtr GetDlgItem(IntPtr hwnd, int id);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern bool SetWindowText(IntPtr hwnd, string text);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int count);
}
'@
$owner = [System.Windows.Forms.Form]::new()
$owner.Show()
$title = [Guid]::NewGuid().ToString()
$timer = [System.Windows.Forms.Timer]::new()
$timer.Interval = 100
$timer.Add_Tick({
  $dialog = [FixtureWindow]::FindWindow('#32770', $title)
  if ($dialog -eq [IntPtr]::Zero) { return }
  if ([FixtureWindow]::GetWindow($dialog, 4) -ne $owner.Handle) { throw 'Expected GW_OWNER' }
  $ok = [FixtureWindow]::GetDlgItem($dialog, 1)
  if (![FixtureWindow]::SetWindowText($ok, $Caption)) { throw 'Cannot set IDOK caption' }
  $text = [System.Text.StringBuilder]::new(256)
  [void][FixtureWindow]::GetWindowText($ok, $text, $text.Capacity)
  if ($text.ToString() -cne $Caption) { throw 'Unexpected IDOK caption' }
  $timer.Stop()
  [Console]::WriteLine([Environment]::ProcessPath)
})
$timer.Start()
try {
  $result = [System.Windows.Forms.MessageBox]::Show($owner, $Message, $title)
  if ($result -ne [System.Windows.Forms.DialogResult]::OK) { throw 'Wrong native action' }
} finally {
  $timer.Dispose()
  $owner.Dispose()
}
