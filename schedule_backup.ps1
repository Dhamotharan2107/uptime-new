$scriptPath = Join-Path $PSScriptRoot "backup.py"
$pythonExe = (Get-Command python).Source
$taskName = "UptimeWatch-DailyBackup"
$action = New-ScheduledTaskAction -Execute $pythonExe -Argument "`"$scriptPath`"" -WorkingDirectory (Get-Location).Path
$trigger = New-ScheduledTaskTrigger -Daily -At "03:00am"
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Principal $principal -Force
Write-Host "Daily backup scheduled at 3:00 AM as task: $taskName"
