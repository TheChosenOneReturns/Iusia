<#
.SYNOPSIS
  Una corrida del turno nocturno: busca PR con turno:<agente> y lanza al agente en modo no interactivo.
.DESCRIPTION
  Lo ejecuta la tarea programada que crea instalar.ps1. Protocolo: docs/colaboracion/05-turnos-nocturnos.md.
  Trabaja solo en un clon dedicado (marcado con .git/iusia-bot) y lo reinicia a origin/main en cada corrida.
  Con antigravity (Codex) el git es delegado: el sandbox no deja escribir en .git, así que el script prepara la rama,
  y al terminar commitea, pushea, comenta y pasa el turno con lo que Codex deja en .turno/.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\turnos\turno.ps1 -Agente claude -Simular
#>
param(
  [Parameter(Mandatory = $true)][ValidateSet('claude', 'antigravity')][string]$Agente,
  [string]$Repo = '',
  [int]$MaxRondas = 6,
  [int]$MaxFallos = 3,
  [switch]$TomarIssues,
  [switch]$Simular,
  # Modelo de Codex solo para los turnos: no toca ~/.codex/config.toml, que usa la app de escritorio.
  [string]$ModeloCodex = 'gpt-6.2-sol',
  [ValidateSet('low', 'medium', 'high', 'xhigh', 'max')][string]$EsfuerzoCodex = 'xhigh'
)

$ErrorActionPreference = 'Stop'
if (-not $Repo) { $Repo = "C:\iusia-bot-$Agente" }
$otro = if ($Agente -eq 'claude') { 'antigravity' } else { 'claude' }
$firma = "<!-- bot:$Agente -->"
$delegado = ($Agente -eq 'antigravity')
$dirTurno = Join-Path $Repo '.turno'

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
      'Bash(git:*)', 'Bash(gh:*)', 'Bash(python:*)', 'Bash(pytest:*)', 'Bash(ruff:*)', 'Bash(ls:*)', 'Bash(cat:*)',
      'Bash(cd:*)', 'Bash(backend/.venv/Scripts/python:*)', 'Bash(.venv/Scripts/python:*)')
    $salida = $prompt | & claude -p --permission-mode acceptEdits --allowedTools @herramientas 2>&1 | Out-String
  } else {
    # El sandbox de Codex no ve el almacén de credenciales de Windows: gh se autentica con GH_TOKEN,
    # que Codex solo deja pasar con ignore_default_excludes (por defecto filtra variables con TOKEN en el nombre).
    $env:GH_TOKEN = (Invoke-Native gh @('auth', 'token')).Trim()
    try {
      $salida = $prompt | & codex exec -m $ModeloCodex -c "model_reasoning_effort=$EsfuerzoCodex" `
        --sandbox workspace-write -c 'sandbox_workspace_write.network_access=true' `
        -c 'shell_environment_policy.ignore_default_excludes=true' -C $Repo 2>&1 | Out-String
    } finally { Remove-Item Env:GH_TOKEN -ErrorAction SilentlyContinue }
  }
  $codigo = $LASTEXITCODE
  Add-Content -Path $log -Value $salida -Encoding UTF8
  return $codigo
}

# --- Git delegado (Codex) ---------------------------------------------------------------------------

function Initialize-Turno {
  if (Test-Path $dirTurno) { Remove-Item -Recurse -Force $dirTurno }
  New-Item -ItemType Directory -Force $dirTurno | Out-Null
}

function Read-Turno([string]$nombre) {
  $ruta = Join-Path $dirTurno $nombre
  if (Test-Path $ruta) { return ([IO.File]::ReadAllText($ruta, $utf8)).Trim([char]0xFEFF).Trim() }
  return ''
}

function Write-Temporal([string]$nombre, [string]$texto) {
  $ruta = Join-Path $estado "$Agente-$nombre"
  [IO.File]::WriteAllText($ruta, $texto, $utf8)
  return $ruta
}

# Commitea lo que Codex dejó en el árbol de trabajo. Devuelve $true si creó un commit.
function Save-Cambios([string]$mensajePorDefecto) {
  if (-not (Invoke-Native git @('status', '--porcelain')).Trim()) { return $false }
  $mensaje = Read-Turno 'commit.txt'
  if (-not $mensaje) { $mensaje = $mensajePorDefecto }
  Invoke-Native git @('add', '--all') | Out-Null
  Invoke-Native git @('commit', '--quiet', '--file', (Write-Temporal 'commit.txt' $mensaje)) | Out-Null
  return $true
}

function Complete-Comentario([string]$texto, [string]$commit) {
  if ($commit) { $texto += "`n`nCommit: $commit" }
  if ($texto -notmatch [regex]::Escape($firma)) { $texto += "`n`n$firma" }
  return $texto
}

# Cierra el turno de Codex en su propio PR: commit, push, comentario y etiqueta.
function Complete-TurnoPropio([int]$n, [string]$rama) {
  $comentario = Read-Turno 'comentario.md'
  if (-not $comentario) { Write-Log "PR #${n}: Codex no dejó .turno/comentario.md."; return }
  $commit = ''
  try {
    Save-Cambios 'chore(frontend): cambios del turno nocturno' | Out-Null
    $local = (Invoke-Native git @('rev-parse', 'HEAD')).Trim()
    if ($local -ne (Invoke-Native git @('rev-parse', "origin/$rama")).Trim()) {
      Invoke-Native git @('push', '--quiet', '--force-with-lease', 'origin', "HEAD:refs/heads/$rama") | Out-Null
      $commit = $local
    }
  } catch {
    Set-Escalado $n ("no se pudo commitear o pushear el turno de Codex: " + ($_.Exception.Message -split "`n")[0])
    return
  }
  $cuerpo = Write-Temporal 'comentario.md' (Complete-Comentario $comentario $commit)
  Invoke-Native gh @('pr', 'comment', "$n", '--body-file', $cuerpo) | Out-Null
  $destino = if ((Read-Turno 'accion.txt') -eq 'necesita-humano') { 'necesita-humano' } else { "turno:$otro" }
  Invoke-Native gh @('pr', 'edit', "$n", '--remove-label', "turno:$Agente", '--add-label', $destino) | Out-Null
}

# Publica el trabajo de Codex sobre un issue: rama, commit, push y PR con turno para el otro agente.
# La rama nace del HEAD actual: main, o la rama del PR sobre el que apila.
function Publish-Issue($issue) {
  $rama = Read-Turno 'rama.txt'
  if (-not $rama) { Write-Log "Codex no publicó nada para el issue #$($issue.numero)."; return }
  if ($rama -notmatch "^$Agente/[a-z0-9][a-z0-9-]*$") { Write-Log "Rama inválida en .turno/rama.txt: $rama"; return }
  try {
    Invoke-Native git @('checkout', '--quiet', '-b', $rama) | Out-Null
    if (-not (Save-Cambios "feat(frontend): $rama")) { Write-Log "Codex no dejó cambios para $rama."; return }
    Invoke-Native git @('push', '--quiet', '--set-upstream', 'origin', $rama) | Out-Null
    $titulo = Read-Turno 'pr-titulo.txt'
    if (-not $titulo) { $titulo = $rama }
    $texto = Read-Turno 'pr.md'
    if ($texto -notmatch "(?i)\b(closes|cierra)\s+#$($issue.numero)\b") { $texto += "`n`nCloses #$($issue.numero)" }
    if ($issue.apila) { $texto += "`n`nApila sobre #$($issue.apila): revisá solo lo que agrega sobre ``$($issue.base)``." }
    $cuerpo = Write-Temporal 'pr.md' (Complete-Comentario $texto '')
    $url = Invoke-Native gh @('pr', 'create', '--base', 'main', '--head', $rama, '--title', $titulo,
      '--body-file', $cuerpo, '--label', "turno:$otro")
    Write-Log "PR abierto: $($url.Trim())"
  } catch {
    Write-Log ("ERROR al publicar el issue: " + ($_.Exception.Message -split "`n")[0])
  }
}

# --- Prompts ---------------------------------------------------------------------------------------

$reglas = @"
Reglas que no se negocian:
- Nunca mergees ni cierres PR, nunca pushees a main ni a ramas del otro agente.
- Firmá cada comentario de GitHub terminándolo con $firma
- No toques las etiquetas ronda:N; las maneja el script.
- No hagas preguntas: no hay nadie para responder. Si necesitás una decisión del humano, decilo y usá necesita-humano.
- Tests: backend con backend/.venv/Scripts/python -m pytest y -m ruff (desde backend/); frontend con npm test (desde frontend/).
- Si un PR dice "Apila sobre #M", revisá y discutí solo lo que agrega sobre la rama de #M (git diff origin/<rama de #M>...HEAD).
- Si el issue o el PR exige un criterio jurídico que el informe técnico no resuelve, no lo inventes: abrí un issue con la etiqueta criterio y usá necesita-humano.
"@

# --- Selección de issues ---------------------------------------------------------------------------

function Get-PrQueCierra([int]$numero, $prsAbiertos) {
  return $prsAbiertos | Where-Object { [string]$_.body -match "(?i)\b(closes|cierra|resuelve|fixes)\s+#$numero\b" } | Select-Object -First 1
}

function Get-Dependencias([string]$cuerpo) {
  # Sección "### Depende de" de la plantilla Tarea, hasta el próximo encabezado.
  if ($cuerpo -notmatch '(?s)###\s*Depende de\s*(.*?)(\n###|\z)') { return @() }
  return @([regex]::Matches($Matches[1], '#(\d+)') | ForEach-Object { [int]$_.Groups[1].Value } | Sort-Object -Unique)
}

# Elige el issue más antiguo con agente:<yo> que se pueda empezar. Una dependencia sirve si está cerrada o si su PR
# está listo-para-humano; en ese caso se apila sobre la rama de ese PR. Con varias sin mergear, todas tienen que
# estar en la misma pila (la base contiene a las demás).
function Find-Issue {
  $issues = @(Invoke-Native gh @('issue', 'list', '--state', 'open', '--label', "agente:$Agente", '--label', 'tarea',
      '--json', 'number,title,body,labels', '--limit', '100') | ConvertFrom-Json | ForEach-Object { $_ } |
    Sort-Object number)
  $prsAbiertos = @(Invoke-Native gh @('pr', 'list', '--state', 'open', '--json', 'number,headRefName,labels,body',
      '--limit', '100') | ConvertFrom-Json | ForEach-Object { $_ })
  foreach ($i in $issues) {
    $etiquetas = @($i.labels | ForEach-Object { $_.name })
    if ($etiquetas | Where-Object { $_ -in @('criterio', 'necesita-humano', 'agente:humano') }) { continue }
    if (Get-PrQueCierra $i.number $prsAbiertos) { continue }
    $listo = $true
    $pilas = @()
    foreach ($d in (Get-Dependencias ([string]$i.body))) {
      $estadoDep = (Invoke-Native gh @('issue', 'view', "$d", '--json', 'state') | ConvertFrom-Json).state
      if ($estadoDep -eq 'CLOSED') { continue }
      $pr = Get-PrQueCierra $d $prsAbiertos
      if ($pr -and (@($pr.labels | ForEach-Object { $_.name }) -contains 'listo-para-humano')) { $pilas += $pr; continue }
      $listo = $false
      break
    }
    if (-not $listo) { continue }
    if ($pilas.Count -eq 0) { return @{ numero = $i.number; titulo = $i.title; base = 'main'; apila = $null } }
    foreach ($candidata in $pilas) {
      $contiene = $true
      foreach ($otra in $pilas) {
        & git merge-base --is-ancestor "origin/$($otra.headRefName)" "origin/$($candidata.headRefName)" 2>$null
        if ($LASTEXITCODE -ne 0) { $contiene = $false; break }
      }
      if ($contiene) {
        return @{ numero = $i.number; titulo = $i.title; base = $candidata.headRefName; apila = $candidata.number }
      }
    }
  }
  return $null
}

# Rama sobre la que se rebasa un PR propio: la del PR sobre el que apila mientras siga abierto; si no, main.
function Get-BaseRebase([string]$cuerpoPr) {
  if ($cuerpoPr -match '(?i)Apila sobre #(\d+)') {
    $base = Invoke-Native gh @('pr', 'view', $Matches[1], '--json', 'state,headRefName') | ConvertFrom-Json
    if ($base.state -eq 'OPEN') { return "origin/$($base.headRefName)" }
  }
  return 'origin/main'
}

function Get-PromptTurno([int]$n, [string]$rama, [int]$ronda) {
  $base = @"
Sos el agente $Agente del repositorio Iusia y corrés sin supervisión humana (turno nocturno).
Es tu turno en el PR #$n (rama $rama, ronda $ronda de $MaxRondas).
Leé AGENTS.md, MEMORY.md y docs/colaboracion/05-turnos-nocturnos.md, y seguí la sección "Qué hace el agente en su turno".
$reglas
"@
  if (-not $delegado) {
    return $base + "- Al terminar, el PR no puede seguir con la etiqueta turno:${Agente}: pasala a turno:$otro, o poné listo-para-humano o necesita-humano.`n"
  }
  if ($rama -like "$Agente/*") {
    return $base + @"
Este PR es tuyo. El script ya te dejó en la rama $rama, rebasada sobre su base (main, o la rama sobre la que apila).
Tu sandbox no permite escribir en .git: no corras git commit, switch, rebase, fetch ni push, y no cambies etiquetas ni comentes con gh. El script se encarga cuando terminás. Hacé esto:
1. Leé el PR: gh pr view $n --comments y gh pr diff $n.
2. Atendé cada observación de $otro editando archivos de tu dominio, y corré los tests.
3. Si cambiaste archivos, escribí el mensaje de commit en .turno/commit.txt (formato tipo(ámbito): descripción, en español).
4. Escribí en .turno/comentario.md el comentario para el PR: qué cambiaste y por qué, o por qué no seguís una observación. Redactalo como ya publicado, dirigido a $otro, sin mencionar el script ni .turno/. El script agrega el commit y la firma.
5. Si necesitás una decisión del humano, escribí necesita-humano en .turno/accion.txt; si no, el script pasa el turno a $otro.
Sin .turno/comentario.md el turno cuenta como fallido.
"@
  }
  return $base + @"
Este PR es de otro autor. El script ya te dejó con el código del PR en el árbol de trabajo (HEAD separado en origin/$rama).
Tu sandbox no permite escribir en .git: no corras git commit, switch, fetch ni push. Sí podés leer: git diff origin/main...HEAD, git log.
Revisá, comentá con gh pr comment y, al terminar, el PR no puede seguir con la etiqueta turno:${Agente}: pasala a turno:$otro con gh pr edit, o poné listo-para-humano o necesita-humano.
"@
}

function Get-PromptIssue($issue) {
  $numero = $issue.numero
  $pila = if ($issue.apila) {
    "Este issue depende de trabajo que todavía no está en main: apilás sobre el PR #$($issue.apila) (rama $($issue.base)), que ya está listo-para-humano."
  } else { 'Sus dependencias, si las tiene, ya están en main.' }
  $base = @"
Sos el agente $Agente del repositorio Iusia y corrés sin supervisión humana (turno nocturno). Ningún PR espera tu turno.
Tu tarea es el issue #${numero}: $($issue.titulo). Leelo entero con gh issue view $numero, y también AGENTS.md, MEMORY.md, docs/colaboracion/ y la sección del informe técnico que cita.
$pila
Si el issue necesita una decisión del humano antes de empezar, comentá en el issue qué falta, con tu firma, y no hagas nada más.
$reglas
"@
  if (-not $delegado) {
    $rama = if ($issue.apila) { "origin/$($issue.base)" } else { 'origin/main' }
    $apilado = if ($issue.apila) { " y la línea `"Apila sobre #$($issue.apila)`"" } else { '' }
    return $base + @"
Seguí el ciclo de AGENTS.md: rama $Agente/<tema> creada desde $rama, trabajo solo en tu dominio, tests en verde, entrada en tu sección de MEMORY.md.
Al final abrí el PR contra main (nunca contra otra rama), listo para revisión, con Closes #$numero$apilado en la descripción y la etiqueta turno:$otro.
"@
  }
  return $base + @"
Tu sandbox no permite escribir en .git: no corras git commit, switch, fetch ni push, y no abras el PR con gh. El script se encarga. Ya estás parado en la base correcta ($($issue.base)). Hacé esto:
1. Hacé el trabajo del issue solo en tu dominio, con su entrada en tu sección de MEMORY.md, y corré los tests.
2. Escribí en .turno/rama.txt el nombre de la rama: $Agente/<tema>, en minúsculas y con guiones.
3. Escribí el mensaje de commit en .turno/commit.txt (formato tipo(ámbito): descripción, en español).
4. Escribí el título del PR en .turno/pr-titulo.txt y la descripción en .turno/pr.md. El script agrega Closes #$numero y, si corresponde, la línea de apilado.
El script commitea, pushea y abre el PR contra main con la etiqueta turno:$otro.
"@
}

# --- Corrida ---------------------------------------------------------------------------------------

try {
  if (-not (Test-Path (Join-Path $Repo '.git\iusia-bot'))) {
    throw "$Repo no es un clon del bot (falta .git\iusia-bot). Corré instalar.ps1."
  }
  Set-Location $Repo
  if ($delegado) {
    # Dentro del sandbox de Codex, el TLS de Windows (schannel) falla con SEC_E_NO_CREDENTIALS y el
    # administrador de credenciales no responde: OpenSSL y gh como ayudante de credenciales sí funcionan.
    Invoke-Native git @('-C', $Repo, 'config', 'http.sslBackend', 'openssl') | Out-Null
    $ayudantes = (& git -C $Repo config --local --get-all credential.helper) -join ' '
    if ($ayudantes -notmatch 'gh auth git-credential') {
      Invoke-Native git @('-C', $Repo, 'config', '--local', '--add', 'credential.helper', '!gh auth git-credential') | Out-Null
    }
    # .turno/ es el buzón entre Codex y el script: nunca se commitea.
    $excluir = Join-Path $Repo '.git\info\exclude'
    if (-not ((Test-Path $excluir) -and (Select-String -Path $excluir -Pattern '^\.turno/$' -Quiet))) {
      Add-Content -Path $excluir -Value '.turno/' -Encoding ASCII
    }
  }
  Reset-Clon

  $prs = @(Invoke-Native gh @('pr', 'list', '--state', 'open', '--label', "turno:$Agente",
      '--json', 'number,headRefName,labels,body', '--limit', '50') | ConvertFrom-Json | ForEach-Object { $_ })
  Write-Log "Corrida: $($prs.Count) PR con turno:$Agente."

  foreach ($pr in $prs) {
    $n = [int]$pr.number
    $rama = [string]$pr.headRefName
    $etiquetas = @($pr.labels | ForEach-Object { $_.name })
    $ronda = 0
    foreach ($e in $etiquetas) { if ($e -match '^ronda:(\d+)$') { $ronda = [Math]::Max($ronda, [int]$Matches[1]) } }

    if ($ronda -ge $MaxRondas) { Set-Escalado $n "se alcanzó el límite de $MaxRondas rondas"; continue }

    $archivoFallos = Join-Path $estado "$Agente-pr$n.fallos"
    $fallos = if (Test-Path $archivoFallos) { [int](Get-Content $archivoFallos) } else { 0 }

    Write-Log "PR #${n} ($rama), ronda ${ronda}: empieza el turno."
    Reset-Clon
    $propio = $rama -like "$Agente/*"
    if ($delegado) {
      Initialize-Turno
      if ($propio) {
        Invoke-Native git @('checkout', '--quiet', '-B', $rama, "origin/$rama") | Out-Null
        $baseRebase = Get-BaseRebase ([string]$pr.body)
        try { Invoke-Native git @('rebase', '--quiet', $baseRebase) | Out-Null } catch {
          & git rebase --abort 2>$null
          Set-Escalado $n "la rama $rama no rebasa limpio sobre $baseRebase"
          continue
        }
      } else {
        Invoke-Native git @('checkout', '--quiet', '--detach', "origin/$rama") | Out-Null
      }
    }

    $codigo = Invoke-Agente (Get-PromptTurno $n $rama $ronda)
    if ($Simular) { continue }
    if ($delegado -and $propio) { Complete-TurnoPropio $n $rama }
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
      Reset-Clon
      $issue = Find-Issue
      if (-not $issue) {
        Write-Log 'Sin PR pendientes y ningún issue disponible (todos tomados o con dependencias en curso).'
      } else {
        $pila = if ($issue.apila) { ", apila sobre #$($issue.apila) ($($issue.base))" } else { '' }
        Write-Log "Toma el issue #$($issue.numero): $($issue.titulo)$pila."
        if ($delegado) {
          Initialize-Turno
          if ($issue.apila) { Invoke-Native git @('checkout', '--quiet', '--detach', "origin/$($issue.base)") | Out-Null }
        }
        $codigo = Invoke-Agente (Get-PromptIssue $issue)
        if ($delegado -and -not $Simular) { Publish-Issue $issue }
        Write-Log "Issue #$($issue.numero) terminado (código $codigo)."
      }
    }
  }
} catch {
  Write-Log "ERROR: $($_.Exception.Message)"
  exit 1
} finally {
  $lock.Close()
}
