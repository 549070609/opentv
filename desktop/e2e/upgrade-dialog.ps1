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

    public static List<IntPtr> Dialogs(uint appPid) {
        var handles = new List<IntPtr>();
        EnumWindows((hwnd, state) => {
            GetWindowThreadProcessId(hwnd, out uint pid);
            if (pid == appPid && IsWindowVisible(hwnd)) {
                var name = new StringBuilder(256);
                if (GetClassName(hwnd, name, name.Capacity) > 0 && name.ToString() == "#32770")
                    handles.Add(hwnd);
            }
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
while (!$app.HasExited) {
  try {
    foreach ($handle in [UpgradeWindows]::Dialogs($AppPid)) {
      $window = $element::FromHandle($handle)
      if ($window.Current.ProcessId -ne $AppPid -or $window.Current.ClassName -ne '#32770') { continue }
      if (!$window.FindFirst($scope::Descendants, $label)) { continue }
      $target = $window.FindFirst($scope::Descendants, $action)
      if (!$target) { continue }
      $target.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      return
    }
  } catch [System.Windows.Automation.ElementNotAvailableException], [System.Windows.Automation.ElementNotEnabledException] {
    # A dialog can be replaced between discovery and Invoke. Query fresh controls.
  }
  Start-Sleep -Milliseconds 250
}
throw 'Upgrade process exited before the expected native dialog action'
