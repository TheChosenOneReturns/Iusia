<#
.SYNOPSIS
  Prepara una PC para los turnos nocturnos: clon dedicado, etiquetas y tarea programada.
.DESCRIPTION
  Protocolo: docs/colaboracion/05-turnos-nocturnos.md. Se corre una vez por agente, con la sesión de Windows del
  usuario que tiene iniciadas las sesiones de gh y de la CLI del agente. Los dos agentes pueden estar en la misma PC.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\turnos\instalar.ps1 -Agente claude
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\turnos\instalar.ps1 -Agente claude -Desinstalar
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('claude', 'antigravity')][string]$Agente,
  [string]$Repo = '',
  [int]$Minutos = 10,
  [switch]$TomarIssues,
  [switch]$SinSuspension,
  [switch]$Desinstalar
)

$ErrorActionPreference = 'Stop'
$tarea = "Iusia-turno-$Agente"
# Un clon por agente: así los dos pueden convivir en la misma PC sin pisarse la rama.
if (-not $Repo) { $Repo = "C:\iusia-bot-$Agente" }

if ($Desinstalar) {
  Unregister-ScheduledTask -TaskName $tarea -Confirm:$false -ErrorAction SilentlyContinue
  Write-Host "Tarea $tarea eliminada. El clon $Repo queda en disco."
  exit 0
}

function Test-Comando([string]$nombre, [string]$ayuda) {
  if (-not (Get-Command $nombre -ErrorAction SilentlyContinue)) { throw "Falta '$nombre'. $ayuda" }
}

Test-Comando git 'Instalá Git for Windows.'
Test-Comando gh 'Instalá GitHub CLI y corré: gh auth login'
if ($Agente -eq 'claude') {
  Test-Comando claude 'Instalá Claude Code (npm install -g @anthropic-ai/claude-code) y corré claude una vez para iniciar sesión.'
} else {
  Test-Comando codex 'Instalá Codex CLI (npm install -g @openai/codex) y corré codex una vez para iniciar sesión.'
}
$ErrorActionPreference = 'Continue'
gh auth status 2>&1 | Out-Null
$ghOk = ($LASTEXITCODE -eq 0)
$ErrorActionPreference = 'Stop'
if (-not $ghOk) { throw 'gh no tiene sesión iniciada: corré gh auth login.' }

# Clon dedicado: el script de turno lo reinicia a origin/main en cada corrida.
if (-not (Test-Path $Repo)) {
  $origen = (git -C $PSScriptRoot remote get-url origin).Trim()
  git clone --quiet $origen $Repo
  if ($LASTEXITCODE -ne 0) { throw "No se pudo clonar $origen en $Repo." }
}
if (-not (Test-Path (Join-Path $Repo '.git'))) { throw "$Repo existe pero no es un repositorio git." }
New-Item -ItemType File -Force (Join-Path $Repo '.git\iusia-bot') | Out-Null
git -C $Repo config core.hooksPath .githooks
Write-Host "Clon del bot listo en $Repo."

# Entornos para correr los tests. Git los ignora, así que sobreviven al reinicio del clon en cada corrida.
$ErrorActionPreference = 'Continue'
$venv = Join-Path $Repo 'backend\.venv'
if (-not (Test-Path $venv)) {
  $version = if ((& py -0 2>&1 | Out-String) -match '3\.12') { '-3.12' } else { '-3' }
  & py $version -m venv $venv
  & "$venv\Scripts\python.exe" -m pip install --quiet -r (Join-Path $Repo 'backend\requirements-dev.txt')
  Write-Host "Entorno del backend listo en $venv."
}
if ($Agente -eq 'antigravity' -and -not (Test-Path (Join-Path $Repo 'frontend\node_modules'))) {
  Push-Location (Join-Path $Repo 'frontend')
  npm ci --no-audit --no-fund
  Pop-Location
  Write-Host 'Dependencias del frontend instaladas.'
}
$ErrorActionPreference = 'Stop'

# Etiquetas del protocolo (idempotente).
Push-Location $Repo
$etiquetas = @(
  @('turno:claude', 'D97757', 'Turno nocturno: le toca a claude'),
  @('turno:antigravity', '0E8A16', 'Turno nocturno: le toca a antigravity'),
  @('listo-para-humano', '2DA44E', 'Los dos agentes están de acuerdo: falta revisión y merge del humano'),
  @('necesita-humano', 'B60205', 'Turno nocturno detenido: decide el humano')
)
foreach ($e in $etiquetas) {
  gh label create $e[0] --color $e[1] --description $e[2] --force | Out-Null
}
Pop-Location
Write-Host 'Etiquetas creadas o actualizadas.'

# Tarea programada con la sesión del usuario (necesita las credenciales de gh y del agente).
$script = Join-Path $Repo 'scripts\turnos\turno.ps1'
$argumentos = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`" -Agente $Agente -Repo `"$Repo`""
if ($TomarIssues) { $argumentos += ' -TomarIssues' }
$accion = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $argumentos -WorkingDirectory $Repo
$disparador = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
  -RepetitionInterval (New-TimeSpan -Minutes $Minutos) -RepetitionDuration (New-TimeSpan -Days 3650)
$config = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
  -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2)
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $tarea -Action $accion -Trigger $disparador -Settings $config -Principal $principal -Force | Out-Null
Write-Host "Tarea $tarea registrada: cada $Minutos minutos mientras la sesión de Windows esté abierta."

if ($SinSuspension) {
  powercfg /change standby-timeout-ac 0
  powercfg /change hibernate-timeout-ac 0
  Write-Host 'Suspensión e hibernación con corriente desactivadas.'
}

Write-Host "Registro: $(Join-Path $env:LOCALAPPDATA 'iusia-turnos')\$Agente.log"
