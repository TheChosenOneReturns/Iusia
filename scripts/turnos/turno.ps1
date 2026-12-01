<#
.SYNOPSIS
  Una corrida del turno nocturno: busca PR con turno:<agente> y lanza al agente en modo no interactivo.
.DESCRIPTION
  Lo ejecuta la tarea programada que crea instalar.ps1. Protocolo: docs/colaboracion/05-turnos-nocturnos.md.
  Trabaja solo en un clon dedicado (marcado con .git/iusia-bot) y lo reinicia a origin/main en cada corrida.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\turnos\turno.ps1 -Agente claude -Simular
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('claude', 'antigravity')][string]$Agente,
  [string]$Repo = '',
  [int]$MaxRondas = 6,
  [int]$MaxFallos = 3,
  [switch]$TomarIssues,
  [switch]$Simular
)

$ErrorActionPreference = 'Stop'
if (-not $Repo) { $Repo = "C:\iusia-bot-$Agente" }
$otro = if ($Agente -eq 'claude') { 'antigravity' } else { 'claude' }
$firma = "<!-- bot:$Agente -->"

$utf8 = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = $utf8
[Console]::OutputEncoding = $utf8

$estado = Join-Path $env:LOCALAPPDATA 'iusia-turnos'
New-Item -ItemType Directory -Force $estado | Out-Null
$log = Join-Path $estado "$Agente.log"
if ((Test-Path $log) -and (Get-Item $log).Length -gt 5MB) { Move-Item -Force $log "$log.1" }

function Write-Log([string]$texto) {
  $linea = '{0} [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Agente, $texto
  Add-Content -Path $log -Value $linea -Encoding UTF8
}

# Un solo turno a la vez por agente: el bloqueo se libera solo si el proceso muere.
$lockPath = Join-Path $estado "$Agente.lock"
try { $lock = [System.IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None') } catch { exit 0 }

# Nota: en PowerShell 5.1, ConvertFrom-Json devuelve una lista JSON como un solo objeto;
# por eso cada lista pasa por ForEach-Object { $_ } antes de contarla o filtrarla.
function Invoke-Native([string]$exe, [string[]]$argumentos) {
  # En PowerShell 5.1, stderr redirigido con Stop corta el script aunque el comando funcione.
  $ErrorActionPreference = 'Continue'
  $salida = & $exe @argumentos 2>&1 | Out-String
  if ($LASTEXITCODE -ne 0) { throw "$exe $($argumentos -join ' ') falló ($LASTEXITCODE): $salida" }
  return $salida
}

function Reset-Clon {
  Invoke-Native git @('-C', $Repo, 'fetch', 'origin', '--prune', '--quiet') | Out-Null
  Invoke-Native git @('-C', $Repo, 'checkout', '--force', '--quiet', 'main') | Out-Null
  Invoke-Native git @('-C', $Repo, 'reset', '--hard', '--quiet', 'origin/main') | Out-Null
  Invoke-Native git @('-C', $Repo, 'clean', '-fd', '--quiet') | Out-Null
}

function Get-Etiquetas([int]$n) {
  $pr = Invoke-Native gh @('pr', 'view', "$n", '--json', 'labels,state') | ConvertFrom-Json
  return @{ estado = $pr.state; etiquetas = @($pr.labels | ForEach-Object { $_.name }) }
}

function Set-Escalado([int]$n, [string]$motivo) {
  Write-Log "PR #${n} -> necesita-humano: $motivo"
  if ($Simular) { return }
  Invoke-Native gh @('pr', 'edit', "$n", '--remove-label', "turno:$Agente", '--add-label', 'necesita-humano') | Out-Null
  $cuerpo = "Turno nocturno detenido en este PR: $motivo. Queda para el humano.`n`n$firma"
  Invoke-Native gh @('pr', 'comment', "$n", '--body', $cuerpo) | Out-Null
}

function Invoke-Agente([string]$prompt) {
  $ErrorActionPreference = 'Continue'
  if ($Simular) { Write-Log 'Simulación: no se lanza al agente.'; return 0 }
  # El prompt va por stdin para no depender de cómo se parten los argumentos en Windows.
  if ($Agente -eq 'claude') {
    $herramientas = @('Read', 'Edit', 'Write', 'Glob', 'Grep',
      'Bash(git:*)', 'Bash(gh:*)', 'Bash(python:*)', 'Bash(pytest:*)', 'Bash(ruff:*)', 'Bash(ls:*)', 'Bash(cat:*)')
    $salida = $prompt | & claude -p --permission-mode acceptEdits --allowedTools @herramientas 2>&1 | Out-String
  } else {
    # El sandbox de Codex no ve el almacén de credenciales de Windows: gh y git se autentican con GH_TOKEN,
    # que Codex solo deja pasar con ignore_default_excludes (por defecto filtra variables con TOKEN en el nombre).
    $env:GH_TOKEN = (Invoke-Native gh @('auth', 'token')).Trim()
    try {
      $salida = $prompt | & codex exec --sandbox workspace-write -c 'sandbox_workspace_write.network_access=true' `
        -c 'shell_environment_policy.ignore_default_excludes=true' -C $Repo 2>&1 | Out-String
    } finally { Remove-Item Env:GH_TOKEN -ErrorAction SilentlyContinue }
  }
  $codigo = $LASTEXITCODE
  Add-Content -Path $log -Value $salida -Encoding UTF8
  return $codigo
}

try {
  if (-not (Test-Path (Join-Path $Repo '.git\iusia-bot'))) {
    throw "$Repo no es un clon del bot (falta .git\iusia-bot). Corré instalar.ps1."
  }
  Set-Location $Repo
  if ($Agente -eq 'antigravity') {
    # Dentro del sandbox de Codex, el TLS de Windows (schannel) falla con SEC_E_NO_CREDENTIALS y el
    # administrador de credenciales no responde: OpenSSL y gh como ayudante de credenciales sí funcionan.
    Invoke-Native git @('-C', $Repo, 'config', 'http.sslBackend', 'openssl') | Out-Null
    $ayudantes = (& git -C $Repo config --local --get-all credential.helper) -join ' '
    if ($ayudantes -notmatch 'gh auth git-credential') {
      Invoke-Native git @('-C', $Repo, 'config', '--local', '--add', 'credential.helper', '!gh auth git-credential') | Out-Null
    }
  }
  Reset-Clon

  $prs = @(Invoke-Native gh @('pr', 'list', '--state', 'open', '--label', "turno:$Agente",
      '--json', 'number,headRefName,labels', '--limit', '50') | ConvertFrom-Json | ForEach-Object { $_ })
  Write-Log "Corrida: $($prs.Count) PR con turno:$Agente."

  foreach ($pr in $prs) {
    $n = [int]$pr.number
    $etiquetas = @($pr.labels | ForEach-Object { $_.name })
    $ronda = 0
    foreach ($e in $etiquetas) { if ($e -match '^ronda:(\d+)$') { $ronda = [Math]::Max($ronda, [int]$Matches[1]) } }

    if ($ronda -ge $MaxRondas) { Set-Escalado $n "se alcanzó el límite de $MaxRondas rondas"; continue }

    $archivoFallos = Join-Path $estado "$Agente-pr$n.fallos"
    $fallos = if (Test-Path $archivoFallos) { [int](Get-Content $archivoFallos) } else { 0 }

    Write-Log "PR #${n} ($($pr.headRefName)), ronda ${ronda}: empieza el turno."
    Reset-Clon
    $prompt = @"
Sos el agente $Agente del repositorio Iusia y corrés sin supervisión humana (turno nocturno).
Es tu turno en el PR #$n (rama $($pr.headRefName), ronda $ronda de $MaxRondas).
Leé AGENTS.md, MEMORY.md y docs/colaboracion/05-turnos-nocturnos.md, y seguí exactamente la sección "Qué hace el agente en su turno".
Reglas que no se negocian:
- Nunca mergees ni cierres PR, nunca pushees a main ni a ramas del otro agente.
- Firmá cada comentario de GitHub terminándolo con $firma
- Al terminar, el PR no puede seguir con la etiqueta turno:${Agente}: pasala a turno:$otro, o poné listo-para-humano o necesita-humano.
- No toques las etiquetas ronda:N; las maneja el script.
- No hagas preguntas: no hay nadie para responder. Si necesitás una decisión del humano, comentá tu posición y usá necesita-humano.
"@
    $codigo = Invoke-Agente $prompt
    if ($Simular) { continue }
    $despues = Get-Etiquetas $n

    if ($despues.etiquetas -contains "turno:$Agente" -and $despues.estado -eq 'OPEN') {
      $fallos++
      Set-Content -Path $archivoFallos -Value $fallos
      Write-Log "PR #${n}: el turno no se pasó (código $codigo, fallo $fallos de $MaxFallos)."
      if ($fallos -ge $MaxFallos) { Set-Escalado $n "el agente $Agente falló $fallos veces seguidas"; Remove-Item $archivoFallos }
      continue
    }

    if (Test-Path $archivoFallos) { Remove-Item $archivoFallos }
    $siguiente = $ronda + 1
    Invoke-Native gh @('label', 'create', "ronda:$siguiente", '--color', 'BFD4F2',
      '--description', 'Turnos nocturnos jugados en el PR', '--force') | Out-Null
    $edicion = @('pr', 'edit', "$n", '--add-label', "ronda:$siguiente")
    if ($ronda -gt 0) { $edicion += @('--remove-label', "ronda:$ronda") }
    Invoke-Native gh $edicion | Out-Null
    Write-Log "PR #${n}: turno terminado (código $codigo), queda en ronda $siguiente."
  }

  if ($prs.Count -eq 0 -and $TomarIssues) {
    $mios = @(Invoke-Native gh @('pr', 'list', '--state', 'open', '--json', 'headRefName,labels', '--limit', '100') |
      ConvertFrom-Json | ForEach-Object { $_ } | Where-Object {
        $_.headRefName -like "$Agente/*" -and
        -not (@($_.labels | ForEach-Object { $_.name }) | Where-Object { $_ -in @('listo-para-humano', 'necesita-humano') })
      })
    if ($mios.Count -eq 0) {
      Write-Log 'Sin PR pendientes: busca un issue para tomar.'
      Reset-Clon
      $prompt = @"
Sos el agente $Agente del repositorio Iusia y corrés sin supervisión humana (turno nocturno). Ningún PR espera tu turno.
Tomá el issue abierto más antiguo con la etiqueta agente:$Agente que no tenga un PR abierto (revisá gh issue list y gh pr list).
Seguí el ciclo de AGENTS.md: rama $Agente/<tema> desde origin/main, trabajo solo en tu dominio, tests en verde, entrada en tu sección de MEMORY.md, y PR listo para revisión con Closes #N y la etiqueta turno:$otro.
Firmá cada comentario de GitHub con $firma. Nunca mergees ni pushees a main. No hagas preguntas: si no hay issue disponible, o si el issue necesita una decisión del humano, no hagas nada más.
"@
      $codigo = Invoke-Agente $prompt
      Write-Log "Toma de issue terminada (código $codigo)."
    }
  }
} catch {
  Write-Log "ERROR: $($_.Exception.Message)"
  exit 1
} finally {
  $lock.Close()
}
