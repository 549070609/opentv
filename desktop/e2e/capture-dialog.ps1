param([int]$OwnerId, [string]$Label)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public class QA {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string type,string caption);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h,StringBuilder title,int len);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out Rect r);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h,IntPtr hdc,uint flags);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h,uint msg,IntPtr w,IntPtr l);
  public static IntPtr Next(IntPtr after) { return FindWindowEx(IntPtr.Zero,after,"#32770",null); }
  public struct Rect { public int left,top,right,bottom; }
}
'@
$h = [IntPtr]::Zero
while (($h=[QA]::Next($h)) -ne [IntPtr]::Zero) {
    $procId=0
    $null=[QA]::GetWindowThreadProcessId($h,[ref]$procId)
    if ($procId -ne $OwnerId -or ![QA]::IsWindowVisible($h)) { continue }
    $title=[System.Text.StringBuilder]::new(1024)
    $null=[QA]::GetWindowText($h,$title,1024)
    Write-Host "DIALOG $Label $title"
    $r=New-Object QA+Rect
    $null=[QA]::GetWindowRect($h,[ref]$r)
    $bmp=[System.Drawing.Bitmap]::new(($r.right-$r.left),($r.bottom-$r.top))
    $g=[System.Drawing.Graphics]::FromImage($bmp)
    $dc=$g.GetHdc()
    $ok=[QA]::PrintWindow($h,$dc,2)
    $g.ReleaseHdc($dc)
    $g.Dispose()
    $bmp.Save((Join-Path $env:OPENTV_E2E_SCREENSHOTS "win-$Label.png"),[System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $null=[QA]::PostMessage($h,16,0,0)
    if (!$ok) { throw 'PrintWindow failed' }
    if ($Label -eq 'before' -and $title.ToString().StartsWith('http://127.0.0.1:')) { exit 0 }
    if ($Label -eq 'after' -and $title.ToString() -eq '另存为') { exit 0 }
    if ($Label -eq 'after-en' -and $title.ToString() -eq 'Save As') { exit 0 }
    throw 'Unexpected title'
}
throw 'No visible save dialog for the app'
