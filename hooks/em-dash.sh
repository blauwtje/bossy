input=$(cat)
file=$(printf '%s' "$input" | awk 'match($0, /"file_path"[ ]*:[ ]*"/) { s = substr($0, RSTART + RLENGTH); for (i = 1; i <= length(s); i++) { c = substr(s, i, 1); if (c == "\\") { i++; c = substr(s, i, 1) } else if (c == "\"") break; out = out c } print out; exit }')
[ -f "$file" ] || exit 0
dash=$(printf '\342\200\224')
hits=$(grep -n -I -F -e "$dash" "$file") || exit 0
printf 'em-dash in %s: replace each with a comma, colon, period or parentheses (CODE.md Readability).\n%s\n' "$file" "$hits" >&2
exit 2
