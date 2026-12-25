#!/usr/bin/env bash
set -euo pipefail
: "${FIXTURE_DIR:?}"
owner_root="$(git rev-parse --show-toplevel)"
r1=26ed76dfb565029cae922bf4f20c7ecf32677e60
r2=46a977b5ed26e27a2342568a3db9254fdbc899af
main=fb3f58be583c8dd4d32a32b67dfa794e02cf28a6
# Exact recovered rights candidate; this follow-up repins only diagnostic files and documentation.
prior=13da43105495c6cceed518ce9b197eae8067e5c0
test "$(git rev-parse HEAD^1)" = "$main" || { echo "Unexpected main parent" >&2; exit 1; }
test "$(git rev-parse HEAD^2^1)" = "$prior" || { echo "Unexpected R3 parent" >&2; exit 1; }
expected="$(printf '%s\n' .github/workflows/composed-validation.yml docs/COMPOSED_VALIDATION.md scripts/atomic-shell-fixture/build-full.mjs scripts/atomic-shell-fixture/full_shell_native.py scripts/atomic-shell-fixture/prepare.sh scripts/atomic-shell-fixture/shell_fixture_server.py | LC_ALL=C sort)"
actual="$(git diff --no-renames --name-only "$prior" HEAD | LC_ALL=C sort)"
test "$actual" = "$expected" || { printf 'Unexpected fixture-only delta:\n%s\n' "$actual" >&2; exit 1; }
git log -1 --format='%H %P %T'
for commit in "$r1" "$r2" "$main"; do
    git cat-file -e "$commit^{commit}" || git fetch --no-tags origin "$commit"
done
mkdir -p "$FIXTURE_DIR/source/"{js,css,assets}
cp "$owner_root/scripts/atomic-shell-fixture/"{build-full.mjs,worker-template.js,full_shell_native.py,shell_fixture_server.py,shell_http_test.py,atomic.test.mjs,resume.test.mjs} "$FIXTURE_DIR/"
pin() {
  local commit="$1" path="$2" dest="$3" sha="$4"
  test "$(git rev-parse "$commit:$path")" = "$sha"
  git show "$commit:$path" > "$FIXTURE_DIR/$dest"
  test "$(git hash-object "$FIXTURE_DIR/$dest")" = "$sha"
}
pin "$r1" apps/web/index.html source/index.html 5f42350a8d8bae4e331aabcdb3ae3f9cbec55880
pin "$r1" apps/web/css/style.css source/css/style.css 0bd395835459eca316fa20fbc7d04438738fb103
pin "$r1" apps/web/assets/favicon.svg source/assets/favicon.svg 08ccb60b480637c9534cbf8dfbd7a2a81dbfd1b7
pin "$r1" apps/web/manifest.webmanifest source/manifest.webmanifest cdc36d85e5acd69c5015718d89b37979f3257a00
pin "$r1" apps/web/js/announcement-playout.js source/js/announcement-playout.js b913b51031277d1190ff97bf2bb9c3c70116ab85
pin "$r1" apps/web/js/player.js source/js/player.js 051cc73c9aaae9439a19797a638d96cfe4310911
pin "$r2" apps/web/admin.html source/admin.html d3ead8dd5bf3b05a47b2516d13ad426c78db14c7
pin "$r2" apps/web/css/admin.css source/css/admin.css e323ac971f6f7cf182852494fc9e9cf255971a61
pin "$r2" apps/web/js/config.js source/js/config.js e16ac7a0c7c00bd4a1fc8fb7d452742e52c110bb
pin "$r2" apps/web/js/dashboard.js source/js/dashboard.js b670160c155562a165a823c7dc086bd64f1012bb
pin "$r2" scripts/admin_scope_acceptance.py driver_support.py 62c5eb2e64b417ea12a38c430ec2d3abdabff23c
pin "$main" apps/web/sw.js source/sw.js 834503a2926ffec61e2b57601d6758e55a6e0cc5
pin "$main" apps/web/index.html legacy-index.html cc32809da162bf0afe6c6deb8fa0d4e1e34dd271
pin "$main" apps/web/js/player.js legacy-player.js d4be20ec99b4c9e46df1efa417b5e1a8b72a43cb
cd "$FIXTURE_DIR"
node build-full.mjs fullsafe-a
node build-full.mjs fullsafe-b
# Independent pin assertions at CI boundary, no production checkout mutation.
test "$(git hash-object "$(find build-fullsafe-b -name 'player.*.js')")" = 18a820be7db311a484ac0ad649767121ee2a9764
test "$(git hash-object "$(find build-fullsafe-b -name 'dashboard.*.js')")" = c1989a6bc7213827e2e9e490558d58b6b187af05
test "$(git hash-object build-fullsafe-b/sw.js)" = aef1ecb228da9592684e3870f7eb229edf2b5fae
