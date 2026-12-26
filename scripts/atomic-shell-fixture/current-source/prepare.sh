#!/usr/bin/env bash
set -euo pipefail
source_dir="$(cd "$(dirname "$0")" && pwd)"
repository="$(git -C "$source_dir" rev-parse --show-toplevel)"
: "${FIXTURE_DIR:?Set a new isolated fixture directory}"
mkdir -- "$FIXTURE_DIR"
root="$(cd "$FIXTURE_DIR" && pwd)"
main=1397cc69836800e3905c83e806c0c320f12bd140
r1_old=7c80a45b268547f8a4ba4f4bcf894408cb367b9b
r1=97bcb8e03e67ea09535f91da288c6c8dc61da069
r2=a76ffd0288f51a6383597275de04294e9a6f8fc3
for ref in "$main" "$r1_old" "$r1" "$r2"; do
  test "$(git -C "$repository" rev-parse "$ref^{commit}")" = "$ref"
  printf 'Pinned input %s\n' "$ref"
done
mkdir "$root/legacy" "$root/current"
git -C "$repository" archive --format=tar "$main" | tar -xf - -C "$root/legacy"
cp -a "$root/legacy/." "$root/current/"
# The broad R3 draft is not an input. Only the exact main archive and exact
# already-reviewed R1/R2 web paths participate; no migrations or worker code.
copy_blob() {
  local ref="$1" path="$2" target="$3" wanted="$4"
  test "$(git -C "$repository" rev-parse "$ref:$path")" = "$wanted"
  git -C "$repository" show "$ref:$path" > "$target"
  test "$(git hash-object "$target")" = "$wanted"
}
pin_local() { test "$(git hash-object "$1")" = "$2"; }
for item in apps/api/src/server.js Dockerfile Caddyfile; do
  pin_local "$root/current/$item" "$(git -C "$repository" rev-parse "$main:$item")"
done
mkdir "$root/web-old" "$root/web-await"
cp -a "$root/legacy/apps/web/." "$root/web-old/"
copy_blob "$r1_old" apps/web/index.html "$root/web-old/index.html" cf67ae6bcd2feb2da9965e2feb893a6ba28bd600
copy_blob "$r1_old" apps/web/js/player.js "$root/web-old/js/player.js" f9920c2a2483ae01b1a027bf02e5c2b33567e9ea
copy_blob "$r1_old" apps/web/css/style.css "$root/web-old/css/style.css" 0bd395835459eca316fa20fbc7d04438738fb103
copy_blob "$r1_old" apps/web/js/announcement-playout.js "$root/web-old/js/announcement-playout.js" b913b51031277d1190ff97bf2bb9c3c70116ab85
cp -a "$root/web-old/." "$root/web-await/"
copy_blob "$r2" apps/web/js/dashboard.js "$root/web-await/js/dashboard.js" 7969aa9c6688be91514efdbb6d9cf30223c13bd9
copy_blob "$r1" apps/web/index.html "$root/current/apps/web/index.html" feec12161554742fdb09fbfaebace99312cecc46
copy_blob "$r1" apps/web/js/player.js "$root/current/apps/web/js/player.js" e89a5368128813b83c4ed8a7f8688cacd57edd64
copy_blob "$r1" apps/web/css/style.css "$root/current/apps/web/css/style.css" 0bd395835459eca316fa20fbc7d04438738fb103
copy_blob "$r1" apps/web/js/announcement-playout.js "$root/current/apps/web/js/announcement-playout.js" b913b51031277d1190ff97bf2bb9c3c70116ab85
copy_blob "$r2" apps/web/js/dashboard.js "$root/current/apps/web/js/dashboard.js" 7969aa9c6688be91514efdbb6d9cf30223c13bd9
(
  cd "$root/current"
  for patch in server Dockerfile Caddyfile; do
    git apply --check "$source_dir/overlay/$patch.patch"
    git apply "$source_dir/overlay/$patch.patch"
  done
)
pin_local "$root/current/apps/api/src/server.js" 8af3b29e033090c80bc996022fe5318aa885538b
pin_local "$root/current/Dockerfile" 1212fa8d247f85021c1830a86988c60151696987
pin_local "$root/current/Caddyfile" bf0cd9f051e92dea2507df6c9eb673520ed42f46
test ! -e "$root/current/apps/api/src/static-shell-graph.js"
cp "$source_dir/overlay/static-shell-graph.js" "$root/current/apps/api/src/"
pin_local "$root/current/apps/api/src/static-shell-graph.js" 0d6f51f0ee37b2493a18d10a9172763accc1a3d3
cp -a "$source_dir/scripts/." "$root/current/scripts/"
cp -a "$source_dir/tests/." "$root/current/tests/"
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
