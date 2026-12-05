<#
.SYNOPSIS
  Selección de issues del turno nocturno: lee las dependencias de cada issue y decide si habilitan, apilan o frenan la tarea.
.DESCRIPTION
  Lo carga turno.ps1 con dot-sourcing; probar-dependencias.ps1 lo prueba con datos ficticios.
  Get-EstadoNumero usa Invoke-Native, que define quien carga este archivo.
  Protocolo: docs/colaboracion/05-turnos-nocturnos.md, sección "Toma de issues y PR apilados".
#>

# PR abierto que cierra el issue $numero, según su descripción.
function Get-PrQueCierra([int]$numero, $prsAbiertos) {
  return $prsAbiertos | Where-Object { [string]$_.body -match "(?i)\b(closes|cierra|resuelve|fixes)\s+#$numero\b" } |
    Select-Object -First 1
}

# Dependencias declaradas en el cuerpo de un issue, en cualquiera de los dos formatos:
# - la sección "### Depende de" de la plantilla Tarea, hasta el próximo encabezado;
# - una línea "**Depende de:** #161 y #162 mergeados en `main`".
# Si la sección o la línea dice "en main", sus dependencias tienen que estar fusionadas en main: no se apila sobre ellas.
# Devuelve objetos { numero, enMain }, uno por número; si se repite, gana el pedido más fuerte.
function Get-Dependencias([string]$cuerpo) {
  $textos = @()
  foreach ($m in [regex]::Matches($cuerpo, '(?ms)^#{1,6}[ \t]*Depende de:?[ \t]*\r?$(.*?)(?=^#{1,6}[ \t]|\z)')) {
    $textos += $m.Groups[1].Value
  }
  foreach ($m in [regex]::Matches($cuerpo, '(?im)^[ \t]*(?:[-*][ \t]+)?\*\*Depende de:?\*\*:?(.*)$')) {
    $textos += $m.Groups[1].Value
  }
  $porNumero = @{}
  foreach ($texto in $textos) {
    $enMain = $texto -match '(?i)\b(en|a)[ \t]+`?main\b'
    foreach ($m in [regex]::Matches($texto, '#(\d+)')) {
      $n = [int]$m.Groups[1].Value
      $porNumero[$n] = ($porNumero[$n] -eq $true) -or $enMain
    }
  }
  return @($porNumero.Keys | Sort-Object | ForEach-Object { [pscustomobject]@{ numero = $_; enMain = $porNumero[$_] } })
}

# gh agrega avisos por stderr cuando detecta que lo corre un agente (AI_AGENT, CLAUDECODE), e Invoke-Native los
# mezcla con la salida: se lee solo el objeto JSON.
function ConvertFrom-JsonGh([string]$salida) {
  if ($salida -notmatch '(?s)\{.*\}') { throw "gh no devolvió JSON: $salida" }
  return $Matches[0] | ConvertFrom-Json
}

# Estado de un número que puede ser issue o PR. gh issue view acepta los dos y, para un PR fusionado, devuelve MERGED.
function Get-EstadoNumero([int]$n) {
  $dato = ConvertFrom-JsonGh (Invoke-Native gh @('issue', 'view', "$n", '--json', 'state,stateReason,url,labels'))
  $estado = @{ numero = $n; tipo = 'issue'; estado = [string]$dato.state; razon = [string]$dato.stateReason
    etiquetas = @($dato.labels | ForEach-Object { $_.name }); base = ''; rama = '' }
  if ([string]$dato.url -match '/pull/\d+$') {
    $pr = ConvertFrom-JsonGh (Invoke-Native gh @('pr', 'view', "$n", '--json', 'baseRefName,headRefName'))
    $estado.tipo = 'pr'
    $estado.base = [string]$pr.baseRefName
    $estado.rama = [string]$pr.headRefName
  }
  return $estado
}

# Qué hace una dependencia con la tarea: 'lista' si ya está en main, 'apila' sobre el PR listo-para-humano que la
# resuelve (solo si la tarea no la pide en main) o 'espera', con el motivo. $estado es lo que devuelve Get-EstadoNumero.
function Resolve-Dependencia($dependencia, $estado, $prsAbiertos) {
  $n = $dependencia.numero
  $lista = @{ accion = 'lista'; pr = $null; motivo = '' }
  if ($estado.tipo -eq 'pr') {
    if ($estado.estado -eq 'MERGED') {
      if ($estado.base -eq 'main') { return $lista }
      return @{ accion = 'espera'; pr = $null; motivo = "el PR #$n se fusionó en $($estado.base), no en main" }
    }
    if ($estado.estado -ne 'OPEN') { return @{ accion = 'espera'; pr = $null; motivo = "el PR #$n se cerró sin merge" } }
    $pr = [pscustomobject]@{ number = $n; headRefName = $estado.rama }
    $listo = @($estado.etiquetas) -contains 'listo-para-humano'
    $quien = "el PR #$n"
  } else {
    if ($estado.estado -ne 'OPEN') {
      if (([string]$estado.razon) -in @('', 'COMPLETED')) { return $lista }
      return @{ accion = 'espera'; pr = $null; motivo = "el issue #$n se cerró sin completarse ($($estado.razon))" }
    }
    $pr = Get-PrQueCierra $n $prsAbiertos
    if (-not $pr) { return @{ accion = 'espera'; pr = $null; motivo = "el issue #$n sigue abierto y sin PR" } }
    $listo = @($pr.labels | ForEach-Object { $_.name }) -contains 'listo-para-humano'
    $quien = "el PR #$($pr.number), que cierra el issue #$n,"
  }
  if ($dependencia.enMain) {
    return @{ accion = 'espera'; pr = $null; motivo = "$quien sigue abierto y la tarea lo pide fusionado en main" }
  }
  if (-not $listo) { return @{ accion = 'espera'; pr = $null; motivo = "$quien sigue en revisión (sin listo-para-humano)" } }
  return @{ accion = 'apila'; pr = $pr; motivo = '' }
}

# Elige el issue más antiguo que se pueda empezar y anota por qué saltea cada uno de los anteriores.
# Con dependencias sin mergear, todas tienen que estar en la misma pila: la base es la rama que contiene a las demás.
# $consultar recibe un número y devuelve su estado (Get-EstadoNumero); $contiene recibe dos ramas y dice si la primera
# contiene a la segunda. Así el script de prueba los reemplaza por datos ficticios.
function Select-Issue($issues, $prsAbiertos, [scriptblock]$consultar, [scriptblock]$contiene) {
  $saltados = @()
  foreach ($i in @($issues | Sort-Object number)) {
    $motivo = ''
    $pilas = @()
    $bloqueo = @($i.labels | ForEach-Object { $_.name } | Where-Object { $_ -in @('criterio', 'necesita-humano', 'agente:humano') })
    $prPropio = Get-PrQueCierra $i.number $prsAbiertos
    if ($bloqueo.Count -gt 0) { $motivo = "tiene la etiqueta $($bloqueo[0])" }
    elseif ($prPropio) { $motivo = "ya tiene abierto el PR #$($prPropio.number)" }
    else {
      foreach ($d in @(Get-Dependencias ([string]$i.body))) {
        try { $estado = & $consultar $d.numero } catch {
          $motivo = "no se pudo consultar #$($d.numero): " + ($_.Exception.Message -split "`n")[0]
          break
        }
        $r = Resolve-Dependencia $d $estado $prsAbiertos
        if ($r.accion -eq 'espera') { $motivo = $r.motivo; break }
        if ($r.accion -eq 'apila') { $pilas += $r.pr }
      }
    }
    if (-not $motivo) {
      if ($pilas.Count -eq 0) {
        return @{ elegido = @{ numero = $i.number; titulo = $i.title; base = 'main'; apila = $null }; saltados = $saltados }
      }
      foreach ($candidata in $pilas) {
        $todas = $true
        foreach ($otra in $pilas) {
          if (-not (& $contiene $candidata.headRefName $otra.headRefName)) { $todas = $false; break }
        }
        if ($todas) {
          $elegido = @{ numero = $i.number; titulo = $i.title; base = $candidata.headRefName; apila = $candidata.number }
          return @{ elegido = $elegido; saltados = $saltados }
        }
      }
      $motivo = 'sus dependencias sin mergear están en ramas distintas'
    }
    $saltados += [pscustomobject]@{ numero = $i.number; motivo = $motivo }
  }
  return @{ elegido = $null; saltados = $saltados }
}
