<#
.SYNOPSIS
  Prueba la selección de issues del turno nocturno (dependencias.ps1) con datos ficticios, sin tocar GitHub.
.DESCRIPTION
  Cubre los dos formatos de "Depende de", los estados de cada dependencia (abierta, cerrada sin merge, fusionada en main
  o en otra rama) y la simulación del selector con las dependencias de los issues #172 a #176.
  Con -EnVivo además lee con gh, solo lectura, esos cinco issues y el estado real de sus dependencias.
  Termina con código 1 si falla algún caso.
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\turnos\probar-dependencias.ps1 -EnVivo
#>
param([switch]$EnVivo)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
. (Join-Path $PSScriptRoot 'dependencias.ps1')

$script:casos = 0
$script:fallas = 0
function Assert-Igual($obtenido, $esperado, [string]$caso) {
  $script:casos++
  if ("$obtenido" -ceq "$esperado") { Write-Host "ok     $caso"; return }
  $script:fallas++
  Write-Host "FALLA  ${caso}: se esperaba [$esperado] y salió [$obtenido]"
}

# "#161! #162!": el signo marca las dependencias que la tarea pide fusionadas en main.
function Format-Dependencias($dependencias) {
  return (@($dependencias | Where-Object { $_ }) | ForEach-Object { if ($_.enMain) { "#$($_.numero)!" } else { "#$($_.numero)" } }) -join ' '
}

function Format-Saltados($seleccion) {
  return (@($seleccion.saltados) | ForEach-Object { "#$($_.numero)" }) -join ' '
}

function Format-Elegido($seleccion) {
  $e = $seleccion.elegido
  if (-not $e) { return 'ninguno' }
  if ($e.apila) { return "#$($e.numero) apila sobre #$($e.apila) ($($e.base))" }
  return "#$($e.numero) desde $($e.base)"
}

function New-Etiquetas([string[]]$nombres) { return @($nombres | ForEach-Object { [pscustomobject]@{ name = $_ } }) }

function New-Issue([int]$numero, [string]$cuerpo, [string[]]$etiquetas = @('agente:antigravity', 'tarea')) {
  return [pscustomobject]@{ number = $numero; title = "Tarea ficticia $numero"; body = $cuerpo; labels = (New-Etiquetas $etiquetas) }
}

function New-Cuerpo([string]$dependencias) {
  return "### Agente responsable`r`n`r`nantigravity`r`n`r`n$dependencias`r`n`r`n### Qué hay que hacer`r`n`r`nIntegrar la pantalla.`r`n"
}

# Estados ficticios, con la forma que devuelve Get-EstadoNumero.
function New-EstadoPr([int]$n, [string]$estado, [string]$base = 'main', [string[]]$etiquetas = @()) {
  return @{ numero = $n; tipo = 'pr'; estado = $estado; razon = ''; etiquetas = $etiquetas; base = $base; rama = "claude/t$n" }
}

function New-EstadoIssue([int]$n, [string]$estado, [string]$razon = '') {
  return @{ numero = $n; tipo = 'issue'; estado = $estado; razon = $razon; etiquetas = @(); base = ''; rama = '' }
}

function New-PrAbierto([int]$n, [int]$cierra, [string[]]$etiquetas = @()) {
  return [pscustomobject]@{ number = $n; headRefName = "claude/t$n"; body = "Qué cambia.`r`n`r`nCloses #$cierra"
    labels = (New-Etiquetas $etiquetas) }
}

$script:estados = @{}
$script:contenidas = @{}
$consultar = { param($n) if (-not $script:estados.ContainsKey([int]$n)) { throw "no existe #$n" }; return $script:estados[[int]$n] }
$contiene = { param($rama, $otra) return ($rama -eq $otra) -or (@($script:contenidas[$rama]) -contains $otra) }

function Set-Estados([hashtable]$nuevos) { $script:estados = $nuevos }

# --- Lectura de dependencias -------------------------------------------------------------------------

Write-Host "`n# Lectura de dependencias"
$enLinea = '**Depende de:** #161 y #162 mergeados en `main` (el check `agent-guard` impide mezclar commits de `backend/`).'
Assert-Igual (Format-Dependencias (Get-Dependencias (New-Cuerpo $enLinea))) '#161! #162!' 'línea "**Depende de:**" con "en main"'
Assert-Igual (Format-Dependencias (Get-Dependencias "### Depende de`r`n`r`n#5 y #7`r`n`r`n### Qué hay que hacer`r`n`r`nVer #99.")) `
  '#5 #7' 'sección de la plantilla, sin leer la sección siguiente'
Assert-Igual (Format-Dependencias (Get-Dependencias "### Depende de`n`n- #8`n- #9, mergeado en main`n`n## Notas`n`n#98")) `
  '#8! #9!' 'sección con "en main": vale para toda la sección'
Assert-Igual (Format-Dependencias (Get-Dependencias "### Depende de`r`n`r`n_No response_`r`n`r`n### Otra`r`n`r`n#97")) '' 'sección sin dependencias'
Assert-Igual (Format-Dependencias (Get-Dependencias "- **Depende de**: #12 (se puede apilar sobre su PR)")) '#12' 'línea en lista y sin "en main"'
Assert-Igual (Format-Dependencias (Get-Dependencias "### Depende de`n`n#20`n`n### Otra`n`n**Depende de:** #20 y #21 en ``main``.")) `
  '#20! #21!' 'los dos formatos a la vez: gana el pedido de main'
Assert-Igual (Format-Dependencias (Get-Dependencias "Parte de #150. Mismo criterio que #151.")) '' 'números sueltos no son dependencias'
Assert-Igual (Format-Dependencias (Get-Dependencias '')) '' 'cuerpo vacío'

# --- Estado de cada dependencia ------------------------------------------------------------------------

Write-Host "`n# Estado de cada dependencia"
$pideMain = [pscustomobject]@{ numero = 161; enMain = $true }
$apilable = [pscustomobject]@{ numero = 161; enMain = $false }
$listo = @('listo-para-humano')
$casosPr = @(
  @('PR abierto con listo-para-humano, pedido en main', $pideMain, (New-EstadoPr 161 'OPEN' 'main' $listo), 'espera',
    'el PR #161 sigue abierto y la tarea lo pide fusionado en main'),
  @('PR abierto con listo-para-humano, apilable', $apilable, (New-EstadoPr 161 'OPEN' 'main' $listo), 'apila', ''),
  @('PR abierto en revisión, apilable', $apilable, (New-EstadoPr 161 'OPEN'), 'espera',
    'el PR #161 sigue en revisión (sin listo-para-humano)'),
  @('PR cerrado sin merge', $pideMain, (New-EstadoPr 161 'CLOSED' 'main' $listo), 'espera', 'el PR #161 se cerró sin merge'),
  @('PR cerrado sin merge, apilable', $apilable, (New-EstadoPr 161 'CLOSED' 'main' $listo), 'espera', 'el PR #161 se cerró sin merge'),
  @('PR fusionado en main', $pideMain, (New-EstadoPr 161 'MERGED'), 'lista', ''),
  @('PR fusionado en main, apilable', $apilable, (New-EstadoPr 161 'MERGED'), 'lista', ''),
  @('PR fusionado en otra rama', $pideMain, (New-EstadoPr 161 'MERGED' 'claude/t160'), 'espera',
    'el PR #161 se fusionó en claude/t160, no en main')
)
foreach ($c in $casosPr) {
  $r = Resolve-Dependencia $c[1] $c[2] @()
  Assert-Igual "$($r.accion) | $($r.motivo)" "$($c[3]) | $($c[4])" $c[0]
}
$r = Resolve-Dependencia $apilable (New-EstadoPr 161 'OPEN' 'main' $listo) @()
Assert-Igual "#$($r.pr.number) $($r.pr.headRefName)" '#161 claude/t161' 'PR apilable: apila sobre su propia rama'

$deIssue = [pscustomobject]@{ numero = 50; enMain = $false }
$deIssueMain = [pscustomobject]@{ numero = 50; enMain = $true }
$prListo = @(New-PrAbierto 60 50 $listo)
$casosIssue = @(
  @('issue cerrado como completado', $deIssueMain, (New-EstadoIssue 50 'CLOSED' 'COMPLETED'), @(), 'lista', ''),
  @('issue cerrado sin razón', $deIssueMain, (New-EstadoIssue 50 'CLOSED'), @(), 'lista', ''),
  @('issue cerrado como no planificado', $deIssue, (New-EstadoIssue 50 'CLOSED' 'NOT_PLANNED'), @(), 'espera',
    'el issue #50 se cerró sin completarse (NOT_PLANNED)'),
  @('issue abierto sin PR', $deIssue, (New-EstadoIssue 50 'OPEN'), @(), 'espera', 'el issue #50 sigue abierto y sin PR'),
  @('issue abierto con PR listo, apilable', $deIssue, (New-EstadoIssue 50 'OPEN'), $prListo, 'apila', ''),
  @('issue abierto con PR listo, pedido en main', $deIssueMain, (New-EstadoIssue 50 'OPEN'), $prListo, 'espera',
    'el PR #60, que cierra el issue #50, sigue abierto y la tarea lo pide fusionado en main'),
  @('issue abierto con PR en revisión', $deIssue, (New-EstadoIssue 50 'OPEN'), @(New-PrAbierto 60 50), 'espera',
    'el PR #60, que cierra el issue #50, sigue en revisión (sin listo-para-humano)')
)
foreach ($c in $casosIssue) {
  $r = Resolve-Dependencia $c[1] $c[2] $c[3]
  Assert-Igual "$($r.accion) | $($r.motivo)" "$($c[4]) | $($c[5])" $c[0]
}

# --- Simulación del selector con #172 a #176 -------------------------------------------------------------

$lineas = @{
  172 = '**Depende de:** #161 y #162 mergeados en `main` (el check `agent-guard` impide mezclar commits de `backend/` o `contracts/` en ramas `antigravity/*`).'
  173 = '**Depende de:** #163 y #164 mergeados en `main`.'
  174 = '**Depende de:** #166 y #167 mergeados en `main`.'
  175 = '**Depende de:** #168 y #169 mergeados en `main`.'
  176 = '**Depende de:** #170 y #171 mergeados en `main`.'
}
$dependenciasPr = @(161, 162, 163, 164, 166, 167, 168, 169, 170, 171)

function Test-Seleccion([hashtable]$cuerpos, [string]$prefijo) {
  $issues = @($cuerpos.Keys | ForEach-Object { New-Issue $_ $cuerpos[$_] })

  $abiertos = @{}
  foreach ($n in $dependenciasPr) { $abiertos[$n] = New-EstadoPr $n 'OPEN' 'main' @('listo-para-humano') }
  Set-Estados $abiertos
  $s = Select-Issue $issues @() $consultar $contiene
  Assert-Igual (Format-Elegido $s) 'ninguno' "${prefijo}PR de las dependencias abiertos (con listo-para-humano): no elige ninguno"
  Assert-Igual (Format-Saltados $s) '#172 #173 #174 #175 #176' "${prefijo}saltea las cinco tareas"
  Assert-Igual $s.saltados[0].motivo 'el PR #161 sigue abierto y la tarea lo pide fusionado en main' "${prefijo}motivo del salto de #172"

  $fusionados = @{}
  foreach ($n in $dependenciasPr) { $fusionados[$n] = New-EstadoPr $n 'MERGED' }
  Set-Estados $fusionados
  $s = Select-Issue $issues @() $consultar $contiene
  Assert-Igual (Format-Elegido $s) '#172 desde main' "${prefijo}dependencias fusionadas en main: elige #172"

  $fusionados[161] = New-EstadoPr 161 'CLOSED'
  $s = Select-Issue $issues @() $consultar $contiene
  Assert-Igual "$(Format-Elegido $s) | $($s.saltados[0].motivo)" '#173 desde main | el PR #161 se cerró sin merge' `
    "${prefijo}#161 cerrado sin merge: saltea #172 y elige #173"
}

Write-Host "`n# Simulación del selector con #172 a #176"
$cuerpos = @{}
foreach ($n in $lineas.Keys) { $cuerpos[$n] = New-Cuerpo $lineas[$n] }
Test-Seleccion $cuerpos ''

Write-Host "`n# Apilado y otros saltos"
Set-Estados @{
  290 = (New-EstadoIssue 290 'OPEN')
  293 = (New-EstadoPr 293 'OPEN' 'main' $listo)
  294 = (New-EstadoPr 294 'OPEN' 'main' $listo)
}
$plantilla = New-Issue 300 "### Depende de`r`n`r`n#290`r`n`r`n### ¿Toca contracts/?`r`n`r`nNo, ver #299."
$s = Select-Issue @($plantilla) @(New-PrAbierto 291 290 $listo) $consultar $contiene
Assert-Igual (Format-Elegido $s) '#300 apila sobre #291 (claude/t291)' 'sección sin "en main": apila sobre el PR listo de su dependencia'
$s = Select-Issue @($plantilla) @(New-PrAbierto 291 290) $consultar $contiene
Assert-Igual "$(Format-Elegido $s) | $($s.saltados[0].motivo)" `
  'ninguno | el PR #291, que cierra el issue #290, sigue en revisión (sin listo-para-humano)' 'sin listo-para-humano no apila'

$dosPilas = New-Issue 310 (New-Cuerpo '**Depende de:** #293 y #294 (se puede apilar).')
$s = Select-Issue @($dosPilas) @() $consultar $contiene
Assert-Igual "$(Format-Elegido $s) | $($s.saltados[0].motivo)" 'ninguno | sus dependencias sin mergear están en ramas distintas' `
  'dos dependencias en pilas distintas: espera'
$script:contenidas = @{ 'claude/t294' = @('claude/t293') }
$s = Select-Issue @($dosPilas) @() $consultar $contiene
Assert-Igual (Format-Elegido $s) '#310 apila sobre #294 (claude/t294)' 'dos dependencias en la misma pila: apila sobre la de arriba'
$script:contenidas = @{}

$criterio = New-Issue 320 '' @('agente:antigravity', 'tarea', 'criterio')
$tomado = New-Issue 321 ''
$inexistente = New-Issue 322 (New-Cuerpo '**Depende de:** #999 mergeado en `main`.')
$libre = New-Issue 323 (New-Cuerpo '### Depende de')
$s = Select-Issue @($libre, $inexistente, $tomado, $criterio) @(New-PrAbierto 400 321) $consultar $contiene
Assert-Igual (Format-Elegido $s) '#323 desde main' 'elige el más antiguo que se puede empezar'
Assert-Igual ((@($s.saltados) | ForEach-Object { $_.motivo }) -join ' / ') `
  'tiene la etiqueta criterio / ya tiene abierto el PR #400 / no se pudo consultar #999: no existe #999' 'motivos de los saltos anteriores'

# --- En vivo (solo lectura) -------------------------------------------------------------------------------

if ($EnVivo) {
  # Igual que en turno.ps1.
  function Invoke-Native([string]$exe, [string[]]$argumentos) {
    $ErrorActionPreference = 'Continue'
    $salida = & $exe @argumentos 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) { throw "$exe $($argumentos -join ' ') falló ($LASTEXITCODE): $salida" }
    return $salida
  }

  Write-Host "`n# En vivo: issues #172 a #176 y el estado real de sus dependencias"
  $reales = @{}
  foreach ($n in ($lineas.Keys | Sort-Object)) {
    $reales[$n] = [string](ConvertFrom-JsonGh (Invoke-Native gh @('issue', 'view', "$n", '--json', 'body'))).body
    $dependencias = @(Get-Dependencias $reales[$n])
    $esperadas = (@([regex]::Matches($lineas[$n], '#(\d+)') | ForEach-Object { "$($_.Value)!" })) -join ' '
    Assert-Igual (Format-Dependencias $dependencias) $esperadas "dependencias de #$n en su cuerpo real"
    foreach ($d in $dependencias) {
      $r = Resolve-Dependencia $d (Get-EstadoNumero $d.numero) @()
      Assert-Igual $r.accion 'lista' "#$($d.numero), fusionado en main, habilita la tarea"
    }
  }
  $r = Resolve-Dependencia ([pscustomobject]@{ numero = 140; enMain = $true }) (Get-EstadoNumero 140) @()
  Assert-Igual $r.motivo 'el PR #140 se cerró sin merge' 'el PR #140, cerrado sin merge, no habilita la tarea'
  $abierto = Get-EstadoNumero 187
  Assert-Igual "$($abierto.tipo) $($abierto.base)" 'pr main' 'Get-EstadoNumero lee la base de un PR'

  Write-Host "`n# En vivo: simulación con los cuerpos reales y las dependencias abiertas"
  Test-Seleccion $reales 'cuerpos reales: '
}

Write-Host "`n$($script:casos) casos, $($script:fallas) fallas."
if ($script:fallas -gt 0) { exit 1 }
