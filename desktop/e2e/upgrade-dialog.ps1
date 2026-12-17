param([int]$AppPid, [string]$Executable, [string]$Message, [string]$Button)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$app = Get-Process -Id $AppPid
if ($app.Path -ne $Executable) { throw 'Unexpected upgrade process' }
# Owned TaskDialogs can appear below the BrowserWindow in UIA. Enumerate
# top-level HWNDs so the renderer's own Later button is never searched.
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class UpgradeWindows {
    private delegate bool Visit(IntPtr hwnd, IntPtr state);
    [DllImport("user32.dll")]
    private static extern bool EnumWindows(Visit visit, IntPtr state);
    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr hwnd, StringBuilder name, int capacity);

    public static bool IsDialog(IntPtr hwnd, uint appPid) {
        GetWindowThreadProcessId(hwnd, out uint pid);
        if (pid != appPid || !IsWindowVisible(hwnd)) return false;
        var name = new StringBuilder(256);
        return GetClassName(hwnd, name, name.Capacity) > 0 && name.ToString() == "#32770";
    }

    public static List<IntPtr> Dialogs(uint appPid) {
        var handles = new List<IntPtr>();
        EnumWindows((hwnd, state) => {
            if (IsDialog(hwnd, appPid)) handles.Add(hwnd);
            return true;
        }, IntPtr.Zero);
        return handles;
    }
}
'@
$scope = [System.Windows.Automation.TreeScope]
$element = [System.Windows.Automation.AutomationElement]
$property = [System.Windows.Automation.PropertyCondition]
$label = $property::new($element::NameProperty, $Message)
$action = [System.Windows.Automation.AndCondition]::new(
  # Windows localizes standard OK (IDOK). Electron supplies the custom labels.
  $(if ($Button -eq 'OK') {
    $property::new($element::AutomationIdProperty, '1')
  } else {
    $property::new($element::NameProperty, $Button)
  }),
  $property::new($element::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button),
  $property::new($element::IsEnabledProperty, $true))
$reported = @{}
function Report-Once([string]$Reason) {
  if (!$reported.ContainsKey($Reason)) {
    [Console]::Error.WriteLine($Reason)
    $reported[$Reason] = $true
  }
}
while (!$app.HasExited) {
  try {
    $dialogs = [UpgradeWindows]::Dialogs($AppPid)
    if (!$dialogs.Count) { Report-Once 'Waiting for a visible native dialog' }
    foreach ($handle in $dialogs) {
      $window = $element::FromHandle($handle)
      # UIA providers can substitute their own class name. Check the HWND
      # again immediately before invoking to handle dialog replacement.
      $text = $window.FindFirst($scope::Descendants, $label)
      $target = $window.FindFirst($scope::Descendants, $action)
      if (!$text -or !$target) {
        $items = $window.FindAll($scope::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
        Report-Once "Native dialog controls=$($items.Count) message=$([bool]$text) button=$([bool]$target)"
        foreach ($item in $items) {
          $info = $item.Current
          Report-Once "type=$($info.ControlType.ProgrammaticName) enabled=$($info.IsEnabled) idOK=$($info.AutomationId -eq '1') message=$($info.Name -eq $Message) button=$($info.Name -eq $Button)"
        }
        continue
      }
      if (![UpgradeWindows]::IsDialog($handle, $AppPid)) { continue }
      $target.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      return
    }
  } catch [System.Windows.Automation.ElementNotAvailableException], [System.Windows.Automation.ElementNotEnabledException] {
    Report-Once 'Native dialog control became unavailable'
  }
  Start-Sleep -Milliseconds 250
}
throw 'Upgrade process exited before the expected native dialog action'
