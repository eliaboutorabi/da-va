#!/usr/bin/env bash
# Run the two artists on individual snapshots. Review the output before merging.
set -eu
cd "$(dirname "$0")/.."
cli=$(command -v claude || echo "$HOME/.local/bin/claude")
if [[ ! -x "$cli" ]]; then
	echo "Install Claude Code and sign in first." >&2
	exit 1
fi

case "${1:-}" in
	--smoke) ;;
	--study)
		if [[ ! -s "${2:-}" || -z "${3:-}" ]]; then
			echo 'Pass a PNG path and a quoted art brief after --study.' >&2
			exit 2
		fi
		;;
	*) echo 'Use --smoke to test the CLI or --study current.png "art brief" for a new pass.' >&2; exit 2 ;;
esac

work=$(mktemp -d "${TMPDIR:-/tmp}/dava-sculpt.XXXXXXXX")
echo "Review folder $work"
for task in heads armor; do
	mkdir "$work/$task"
	if [[ "$1" == --study ]]; then
		cp src/lib/render/{costume,fighter,regalia,sculpt,heads,armor,material}.ts "$work/$task/"
		cp docs/concepts/fighters/{rostam,zahak,gordafarid,ibn-sina}.png "$work/$task/"
		cp docs/concepts/04-rostam-zahak-stylized.png "$work/$task/target.png"
		cp "$2" "$work/$task/current.png"
	fi
done

study() (
	local task=$1 model=$2 message tools
	cd "$work/$task"
	tools=Read,Write,Edit
	if [[ "$3" == --smoke ]]; then
		message="Write one file $task.txt containing exactly READY with no punctuation. Do not read any files. Reply READY."
	else
		message="You are working on the $task geometry of an original Persian 3D fighting game.
Read current.png, target.png, fighter.ts, sculpt.ts, costume.ts, and $task.ts, and consult the character sheets.
Improve only $task.ts following this direction: $4
Preserve exports, skeleton, dimensions, hit reach and foot contact. Keep the current merged meshes and avoid new dependencies.
Aim for 25k triangles per head and 45k for each body. Write a complete replacement to candidate.ts. Leave the other files untouched."
	fi
	printf '%s\n' "$message" | "$cli" -p --model "$model" --safe-mode --strict-mcp-config \
		--no-session-persistence --permission-mode acceptEdits --tools "$tools" \
		--effort high --output-format json > result.json
	node -e 'const r=require("./result.json");
		if (r.is_error || !r.modelUsage?.[process.argv[1]]) process.exit(1)' "$model"
	if [[ "$3" == --smoke ]]; then
		[[ "$(cat "$task.txt")" == READY ]]
	else
		[[ -s candidate.ts ]]
	fi
	echo "$model finished $task"
)

study heads claude-opus-5-6 "$1" "${3:-}" &
heads=$!
study armor claude-sonnet-5-6 "$1" "${3:-}" &
armor=$!
status=0
wait "$heads" || status=1
wait "$armor" || status=1
exit "$status"
