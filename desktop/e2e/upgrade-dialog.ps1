param([int]$AppPid, [string]$Executable, [string]$Message, [string]$Button)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$app = Get-Process -Id $AppPid
if ($app.Path -ne $Executable) { throw 'Unexpected upgrade process' }
$root = [System.Windows.Automation.AutomationElement]::RootElement
$scope = [System.Windows.Automation.TreeScope]
$element = [System.Windows.Automation.AutomationElement]
$property = [System.Windows.Automation.PropertyCondition]
# Electron uses a Win32 task dialog. The renderer also has a "Later" button.
$owner = [System.Windows.Automation.AndCondition]::new(
  $property::new($element::ProcessIdProperty, $AppPid),
  $property::new($element::ClassNameProperty, '#32770'))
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
    foreach ($window in $root.FindAll($scope::Children, $owner)) {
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
