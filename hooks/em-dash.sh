unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
input=$(cat)
file=$(printf '%s' "$input" | awk 'match($0, /"file_path"[ ]*:[ ]*"/) { s = substr($0, RSTART + RLENGTH); for (i = 1; i <= length(s); i++) { c = substr(s, i, 1); if (c == "\\") { i++; c = substr(s, i, 1) } else if (c == "\"") break; out = out c } print out; exit }')
[ -f "$file" ] || exit 0
git_file=$file
dash=$(printf '\342\200\224')
hits=$(grep -n -I -F -e "$dash" "$file") || exit 0
while [ -L "$git_file" ]; do
  target=$(readlink "$git_file")
  case $target in
    /*) git_file=$target ;;
    *) git_file=$(dirname "$git_file")/$target ;;
  esac
done
dir=$(dirname "$git_file")
base=$(basename "$git_file")
head=$(mktemp) || exit 0
trap 'rm -f "$head"' EXIT
if git -C "$dir" cat-file --filters "HEAD:./$base" >"$head" 2>/dev/null; then
  diff=$(git diff --no-index --no-color --no-ext-diff --no-textconv -U0 --inter-hunk-context=0 -- "$head" "$git_file" 2>/dev/null)
  case $? in
    0) exit 0 ;;
    1) if printf '%s\n' "$diff" | grep -q '^@@'; then
         hits=$(printf '%s\n' "$diff" | awk -v dash="$dash" '
           function flush(  i) { for (i = 1; i <= n; i++) if (!(text[i] in removed)) print num[i] ":" text[i]; n = 0; split("", removed) }
           /^@@/ { flush(); split($3, a, ","); line = substr(a[1], 2) + 0; inhunk = 1; next }
           !inhunk { next }
           /^-/ { removed[substr($0, 2)] = 1 }
           /^\+/ { if (index($0, dash)) { n++; num[n] = line; text[n] = substr($0, 2) } line++ }
           /^ / { line++ }
           END { flush() }
         ')
         [ -n "$hits" ] || exit 0
       fi ;;
  esac
fi
printf 'em-dash in %s: replace each with a comma, colon, period or parentheses.\n%s\n' "$file" "$hits" >&2
exit 2
