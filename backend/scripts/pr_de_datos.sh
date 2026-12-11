#!/usr/bin/env bash
# El PR de datos del job `datos` de backend-ci. Corre desde backend/, con `gh` autenticado.
#
#   bash scripts/pr_de_datos.sh seguir     # elige la rama y la deja en RAMA y PR_ABIERTO ($GITHUB_ENV)
#   bash scripts/pr_de_datos.sh publicar   # commitea data/, empuja y abre o actualiza el PR
#
# La rama es la del PR de datos abierto; si no hay, la más reciente que quedó sin PR (por ejemplo,
# porque Actions no pudo abrirlo); si tampoco, una nueva desde main con la fecha y la hora.
#
# Si GitHub no deja que Actions abra el PR («GitHub Actions is not permitted to create or approve
# pull requests»), no falla: deja el issue «Datos: series para revisar» con el enlace para abrirlo a
# mano y cómo habilitarlo. El issue se cierra solo cuando el PR existe o no queda nada para revisar.
#
# Variables: PREFIJO (prefijo de las ramas), SERIES y TESTS (resultado de los pasos anteriores,
# success o failure), GITHUB_SERVER_URL, GITHUB_REPOSITORY y GITHUB_ENV, que pone Actions.
set -euo pipefail

PREFIJO="${PREFIJO:-claude/datos-al-dia-}"
TITULO_PR="Datos: series oficiales al día"
TITULO_ISSUE="Datos: series para revisar"
SIN_PERMISO="not permitted to create or approve pull requests"

exportar() {
  echo "$1=$2" >> "${GITHUB_ENV:-/dev/null}"
  echo "$1=$2"
}

usar_rama() {
  git switch -q -C "$1" "${2:-HEAD}"
  exportar RAMA "$1"
  exportar PR_ABIERTO "$3"
}

seguir() {
  local rama candidatas candidata
  rama=$(gh pr list --state open --limit 100 --json headRefName \
    --jq "[.[].headRefName | select(startswith(\"$PREFIJO\"))][0] // empty")
  if [ -n "$rama" ]; then
    git fetch -q origin "$rama"
    usar_rama "$rama" "origin/$rama" si
    return
  fi
  candidatas=$(git ls-remote --heads origin | sed 's|.*refs/heads/||' | grep "^$PREFIJO" | sort -r || true)
  for candidata in $candidatas; do
    git fetch -q origin "$candidata"
    if [ "$(git rev-list --count "origin/main..origin/$candidata")" -gt 0 ] &&
      [ -z "$(gh pr list --state all --head "$candidata" --json number --jq '.[0].number // empty')" ]; then
      echo "Sigue la rama $candidata, que quedó sin PR."
      usar_rama "$candidata" "origin/$candidata" no
      return
    fi
  done
  usar_rama "$PREFIJO$(date -u +%Y-%m-%d-%H%M)" origin/main no
}

cuerpo() {
  echo "Series que publican las APIs oficiales, bajadas por el job \`datos\` de"
  echo "\`backend-ci\` con \`scripts/actualizar_series.py\`. Solo cambia \`backend/data/\`."
  echo
  if [ "${TESTS:-}" = success ]; then
    echo "**Tests:** pasan con estos datos."
  else
    echo "**Tests:** fallan con estos datos. Revisar el registro del job antes de mergear."
  fi
  if [ "${SERIES:-success}" != success ]; then
    echo
    echo "**Descarga:** alguna fuente no respondió y su tabla quedó como estaba; el"
    echo "registro del job dice cuál. Se vuelve a intentar en la próxima corrida."
  fi
  echo
  echo '```'
  git diff --stat origin/main...HEAD -- data
  echo
  python -m scripts.estado_datos 2>&1 || true # sale con 1 si alguna tabla venció
  echo '```'
  echo
  echo "Al mergear, hay que construir la imagen y reiniciar el servicio: las tablas se"
  echo "leen al arrancar."
}

issue_abierto() {
  gh issue list --state open --label datos --json number,title \
    --jq ".[] | select(.title == \"$TITULO_ISSUE\") | .number" | head -n 1
}

cerrar_issue() {
  local numero
  numero=$(issue_abierto)
  if [ -n "$numero" ]; then
    gh issue close "$numero" --comment "$1"
  fi
}

avisar_sin_permiso() {
  local enlace="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:?}/compare/main...$RAMA?expand=1"
  local numero
  {
    echo "<!-- bot:claude -->"
    echo "El job \`datos\` bajó series nuevas a la rama \`$RAMA\`, pero GitHub no deja que"
    echo "Actions abra el PR en este repositorio."
    echo
    echo "**Abrir el PR a mano:** $enlace (título: «$TITULO_PR»)."
    echo
    echo "Para que el job lo abra solo, una de dos:"
    echo
    echo "- En Settings → Actions → General → Workflow permissions, marcar «Allow GitHub Actions"
    echo "  to create and approve pull requests»."
    echo "- Guardar un token propio en el secreto \`IUSIA_DATOS_TOKEN\`, con permiso de escritura"
    echo "  en contenido, pull requests e issues. Con el token, además, los checks del PR corren solos."
    echo
    echo "Mientras tanto, cada corrida suma los datos nuevos a la misma rama y actualiza este issue."
    echo
    echo "---"
    echo
    cuerpo
  } > ../sin-permiso.md
  gh label create datos --color 6B2FD6 --description "Datos oficiales para cargar" 2> /dev/null || true
  numero=$(issue_abierto)
  if [ -n "$numero" ]; then
    gh issue edit "$numero" --body-file ../sin-permiso.md
  else
    gh issue create --title "$TITULO_ISSUE" --label datos --body-file ../sin-permiso.md
  fi
  echo "::warning::GitHub no deja que Actions abra PR. El issue «$TITULO_ISSUE» tiene el enlace."
}

publicar() {
  : "${RAMA:?falta RAMA: correr antes «seguir»}" "${PR_ABIERTO:?}"
  local salida
  if ! git diff --quiet -- data; then
    git config user.name "github-actions[bot]"
    git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
    git add data
    git commit -q -m "chore(backend): series oficiales al $(date -u +%F)" \
      -m "IPC y RIPTE de datos.gob.ar y tasa pasiva del BCRA, del job datos de backend-ci."
    git push -q origin "$RAMA"
  fi
  if [ "$(git rev-list --count origin/main..HEAD)" -eq 0 ]; then
    echo "Las series no cambiaron."
    cerrar_issue "Las series no tienen datos nuevos para revisar."
    return 0
  fi
  { echo "<!-- bot:claude -->"; cuerpo; } > ../cuerpo.md
  if [ "$PR_ABIERTO" = si ]; then
    gh pr edit "$RAMA" --body-file ../cuerpo.md
    cerrar_issue "Los datos siguen en el PR abierto de la rama \`$RAMA\`."
    return 0
  fi
  if salida=$(gh pr create --base main --head "$RAMA" --title "$TITULO_PR" --body-file ../cuerpo.md 2>&1); then
    echo "$salida"
    cerrar_issue "El job abrió el PR: $salida"
    return 0
  fi
  echo "$salida" >&2
  case "$salida" in
    *"$SIN_PERMISO"*) avisar_sin_permiso ;;
    *) return 1 ;;
  esac
}

case "${1:-}" in
  seguir) seguir ;;
  publicar) publicar ;;
  *)
    echo "uso: bash scripts/pr_de_datos.sh seguir|publicar" >&2
    exit 2
    ;;
esac
