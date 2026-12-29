#!/usr/bin/env bash
set -euo pipefail
source_dir="$(cd "$(dirname "$0")" && pwd)"
repository="$(git -C "$source_dir" rev-parse --show-toplevel)"
: "${FIXTURE_DIR:?Set a new isolated fixture directory}"
mkdir -- "$FIXTURE_DIR"
root="$(cd "$FIXTURE_DIR" && pwd)"
head="$(git -C "$repository" rev-parse HEAD)"
main=c4a55893899d7ecea703cbf6c70097a20d2c437c
legacy_ref=1397cc69836800e3905c83e806c0c320f12bd140
r1_old=7c80a45b268547f8a4ba4f4bcf894408cb367b9b
r1=d9c5fecb4a90bd9c1899015fc95052ecda13ada4
r2=623954ae5842db9f5012e3e422c8f2fa554170c5
test "$(git -C "$repository" rev-parse "$head^1")" = "$main"
: "${EXPECTED_HEAD:?Set the exact PR head}"
test "$(git -C "$repository" rev-parse "$head^2")" = "$EXPECTED_HEAD"
test -z "$(git -C "$repository" status --porcelain)"
printf 'Actual merged-runtime composition diagnostic checkout %s\n' "$head"
for ref in "$main" "$legacy_ref" "$r1_old" "$r1" "$r2"; do
  test "$(git -C "$repository" rev-parse "$ref^{commit}")" = "$ref"
  printf 'Pinned input %s\n' "$ref"
done
# Verify exact diagnostic-only current-base scope before using the actual checkout.
git -C "$repository" diff --no-renames --name-only "$main" "$head" | LC_ALL=C sort > "$root/actual.paths"
LC_ALL=C sort "$source_dir/adoption-paths.txt" > "$root/expected.paths"
cmp "$root/actual.paths" "$root/expected.paths"
mkdir "$root/legacy" "$root/standalone" "$root/current"
git -C "$repository" archive --format=tar "$legacy_ref" | tar -xf - -C "$root/legacy"
git -C "$repository" archive --format=tar "$head" | tar -xf - -C "$root/standalone"
cp -a "$root/standalone/." "$root/current/"
pin_local() { test "$(git hash-object "$1")" = "$2"; }
# These exact graph runtime files are already merged, not test patches.
pin_local "$root/standalone/apps/api/src/server.js" 8af3b29e033090c80bc996022fe5318aa885538b
pin_local "$root/standalone/apps/api/src/static-shell-graph.js" 0d6f51f0ee37b2493a18d10a9172763accc1a3d3
pin_local "$root/standalone/Dockerfile" 1212fa8d247f85021c1830a86988c60151696987
pin_local "$root/standalone/Caddyfile" bf0cd9f051e92dea2507df6c9eb673520ed42f46
pin_local "$root/standalone/scripts/build-shell-graph.mjs" bcf09bcaad1098a246125492b8ba0e167decd6f3
pin_local "$root/standalone/scripts/shell-worker-template.js" 6f958424f89310e5d8bc63ad2172456f1682b66f
copy_blob() {
  local ref="$1" path="$2" target="$3" wanted="$4" mode="${5:-100644}"
  test "$(git -C "$repository" rev-parse "$ref:$path")" = "$wanted"
  test "$(git -C "$repository" ls-tree "$ref" -- "$path" | cut -d' ' -f1)" = "$mode"
  mkdir -p "$(dirname "$target")"
  git -C "$repository" show "$ref:$path" > "$target"
  pin_local "$target" "$wanted"
  test "$mode" = 100644
  chmod 644 "$target"
}
# Exactly all changed paths in both independently verified drafts; no
# overlapping file ownership and no cherry-picking away existing tests.
for lane in r1 r2; do
  ref="$r1"; if [[ "$lane" == r2 ]]; then ref="$r2"; fi
  git -C "$repository" diff --no-renames --name-only "$main" "$ref" | LC_ALL=C sort > "$root/$lane.actual"
  awk -F '\t' -v lane="$lane" '$1==lane {print $4}' "$source_dir/compose-pins.tsv" | LC_ALL=C sort > "$root/$lane.expected"
  cmp "$root/$lane.actual" "$root/$lane.expected"
done
cat "$root/r1.expected" "$root/r2.expected" "$root/actual.paths" | LC_ALL=C sort | uniq -d > "$root/overlap.paths"
test ! -s "$root/overlap.paths"
while IFS=$'\t' read -r lane mode blob path; do
  case "$lane" in r1) ref="$r1";; r2) ref="$r2";; *) exit 1;; esac
  copy_blob "$ref" "$path" "$root/current/$path" "$blob" "$mode"
done < "$source_dir/compose-pins.tsv"
printf 'Verified complete disjoint listener/operator composition\n'
mkdir "$root/web-old" "$root/web-await"
cp -a "$root/legacy/apps/web/." "$root/web-old/"
copy_blob "$r1_old" apps/web/index.html "$root/web-old/index.html" cf67ae6bcd2feb2da9965e2feb893a6ba28bd600
copy_blob "$r1_old" apps/web/js/player.js "$root/web-old/js/player.js" f9920c2a2483ae01b1a027bf02e5c2b33567e9ea
copy_blob "$r1_old" apps/web/css/style.css "$root/web-old/css/style.css" 0bd395835459eca316fa20fbc7d04438738fb103
copy_blob "$r1_old" apps/web/js/announcement-playout.js "$root/web-old/js/announcement-playout.js" b913b51031277d1190ff97bf2bb9c3c70116ab85
cp -a "$root/web-old/." "$root/web-await/"
copy_blob "$r2" apps/web/js/dashboard.js "$root/web-await/js/dashboard.js" 7969aa9c6688be91514efdbb6d9cf30223c13bd9
# Only test-specific adapters/scripts are added, not any runtime overlay.
for file in actual_shell_browser.py listener_browser_acceptance.py static-shell-router.py static-shell-link-router.py static-shell-standalone-router.py static-shell-link-capability.test.mjs; do
  test ! -e "$root/current/tests/$file"
  cp "$source_dir/tests/$file" "$root/current/tests/$file"
done
test ! -e "$root/current/tests/router-fixtures"
cp -a "$source_dir/tests/router-fixtures" "$root/current/tests/"
build_graph() {
  local source="$1" out="$2" revision="$3" worker="$4"
  test "$(node "$root/current/scripts/build-shell-graph.mjs" "$source" "$out")" = "$revision"
  test "$(sha256sum "$out/sw.js" | cut -d' ' -f1)" = "$worker"
  printf 'Verified graph %s / %s\n' "$revision" "$worker"
}
build_graph "$root/legacy/apps/web" "$root/graph-0" 48cbeeba3e49428f47c3a16a46264383915ba03fc6757aa9251c0918f870aef8 8cfb5adc83ebace3643bd531258b511e1aa83f960b620047c5004dfd48634894
build_graph "$root/web-old" "$root/graph-1" f74871e8cc325fb15c5bf9d1f001efbc7f9bbf367ec7ed6dab4a8ac8aaca17e3 9d4629a7781c224c04c3f2eedc4ecaf632ec117a83b46b1aa5ade5f387461962
build_graph "$root/web-await" "$root/graph-2" 2d3019f89746c45242b3850b8436748c7097a9c2cf10d16a2e4fcc96dfefa09b 0708f3939dd49250e446c23176b899f45942489c310a036cee92c8f808af8181
build_graph "$root/current/apps/web" "$root/graph-3" 031e582567adf6e7ae3a81e47ada4ff05fceaf1ca137f6571ace51b1899a2ccf e67be004192b6b0bc0c4e8fcdbb3c467840b80662d7f3a533077f6558f9ff759
node --check "$root/current/apps/api/src/server.js"
