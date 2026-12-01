# Keeps retrying relay/oracle-launch.py until the Oracle VM is RUNNING. Runs detached (survives Claude app restarts).
# Done when credentials\oracle-relay-ip.txt exists (oracle-launch.py writes it).
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'credentials\oracle-launch.log'
$done = Join-Path $root 'credentials\oracle-relay-ip.txt'
$env:PYTHONIOENCODING = 'utf-8'
while (-not (Test-Path $done)) {
  & 'E:\Tools\oci-venv\Scripts\python.exe' -u (Join-Path $root 'relay\oracle-launch.py') 2>&1 | Out-File -FilePath $log -Append -Encoding utf8
  Start-Sleep 60
}
