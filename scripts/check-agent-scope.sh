#!/bin/sh
# Verifica que los archivos tocados estén dentro del dominio de la rama.
# Uso: lista de archivos por stdin, uno por línea
#   git diff --cached --name-only --no-renames | sh scripts/check-agent-scope.sh <rama>
# Los dominios están descritos en AGENTS.md: mantener ambos sincronizados.

branch="$1"

shared="contracts/ docs/ MEMORY.md AGENTS.md README.md .gitignore .gitattributes .github/ .githooks/ scripts/"

case "$branch" in
  main)
    echo "agent-guard: no se commitea en main. Creá una rama claude/<tema>, antigravity/<tema> o humano/<tema>."
    exit 1 ;;
  humano/*)
    exit 0 ;;
  claude/*)
    own="backend/ CLAUDE.md .claude/" ;;
  antigravity/*)
    own="frontend/ sitio/ .agent/" ;;
  *)
    echo "agent-guard: la rama '$branch' no sigue la convención claude/<tema>, antigravity/<tema> o humano/<tema>."
    exit 1 ;;
esac

fail=0
while IFS= read -r file; do
  file=$(printf '%s' "$file" | tr -d '\r')
  [ -z "$file" ] && continue
  ok=0
  for entry in $own $shared; do
    case "$entry" in
      */) case "$file" in "$entry"*) ok=1 ;; esac ;;   # carpeta: todo lo que cuelga de ella
      *) [ "$file" = "$entry" ] && ok=1 ;;             # archivo: coincidencia exacta
    esac
    [ "$ok" -eq 1 ] && break
  done
  if [ "$ok" -eq 0 ]; then
    echo "agent-guard: '$file' está fuera del dominio de '$branch'."
    fail=1
  fi
done

if [ "$fail" -ne 0 ]; then
  echo "agent-guard: pedí el cambio a la otra parte en MEMORY.md (Pedidos entre agentes)."
  exit 1
fi
exit 0
