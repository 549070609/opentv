param([int]$AppPid, [string]$Executable, [string]$Message, [string]$Button)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
if ((Get-Process -Id $AppPid).Path -ne $Executable) { throw 'Unexpected upgrade process' }
$root = [System.Windows.Automation.AutomationElement]::RootElement
$scope = [System.Windows.Automation.TreeScope]
$element = [System.Windows.Automation.AutomationElement]
$owner = [System.Windows.Automation.PropertyCondition]::new($element::ProcessIdProperty, $AppPid)
$label = [System.Windows.Automation.PropertyCondition]::new($element::NameProperty, $Message)
$action = [System.Windows.Automation.PropertyCondition]::new($element::NameProperty, $Button)
while ($true) {
  foreach ($window in $root.FindAll($scope::Children, $owner)) {
    if (!$window.FindFirst($scope::Descendants, $label)) { continue }
    $target = $window.FindFirst($scope::Descendants, $action)
    if ($target -and $target.Current.ControlType -eq [System.Windows.Automation.ControlType]::Button) {
      $target.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      return
    }
  }
  Start-Sleep -Milliseconds 250
}
