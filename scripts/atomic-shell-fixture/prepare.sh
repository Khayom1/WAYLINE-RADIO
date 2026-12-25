#!/usr/bin/env bash
set -euo pipefail
: "${FIXTURE_DIR:?}"
owner_root="$(git rev-parse --show-toplevel)"
r1=da233ad4e19041d2b37dd1a7bbdb98e429d94fe4
r2=ddcb3b6bc51aa6f79abe265bedcc6ad9449df4c3
main=fb3f58be583c8dd4d32a32b67dfa794e02cf28a6
# Exact recovered rights candidate; this follow-up fixes only CI fixture plumbing.
prior=9db2de234363eb5676594137b439c0c2cbcea38b
test "$(git rev-parse HEAD^1)" = "$main" || { echo "Unexpected main parent" >&2; exit 1; }
test "$(git rev-parse HEAD^2^1)" = "$prior" || { echo "Unexpected R3 parent" >&2; exit 1; }
expected="$(printf '%s\n' scripts/atomic-shell-fixture/prepare.sh tests/fixtures/broadcaster-before-rights.txt tests/rights-fence.test.mjs | LC_ALL=C sort)"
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
pin "$r1" apps/web/index.html source/index.html 3a49e8a385ef550ef3c80422e68f67bff186f200
pin "$r1" apps/web/css/style.css source/css/style.css 0bd395835459eca316fa20fbc7d04438738fb103
pin "$r1" apps/web/assets/favicon.svg source/assets/favicon.svg 08ccb60b480637c9534cbf8dfbd7a2a81dbfd1b7
pin "$r1" apps/web/manifest.webmanifest source/manifest.webmanifest cdc36d85e5acd69c5015718d89b37979f3257a00
pin "$r1" apps/web/js/announcement-playout.js source/js/announcement-playout.js b913b51031277d1190ff97bf2bb9c3c70116ab85
pin "$r1" apps/web/js/player.js source/js/player.js c2b3db6e693a033acb1618a8893464990d7fe5f5
pin "$r2" apps/web/admin.html source/admin.html d3ead8dd5bf3b05a47b2516d13ad426c78db14c7
pin "$r2" apps/web/css/admin.css source/css/admin.css e323ac971f6f7cf182852494fc9e9cf255971a61
pin "$r2" apps/web/js/config.js source/js/config.js e16ac7a0c7c00bd4a1fc8fb7d452742e52c110bb
pin "$r2" apps/web/js/dashboard.js source/js/dashboard.js bb7a60feb2ed4307ecd882fb212d98ad49a3733e
pin "$r2" scripts/admin_scope_acceptance.py driver_support.py 3fec390be57224a6d0358eed15d8b13375e5a402
pin "$main" apps/web/sw.js source/sw.js 834503a2926ffec61e2b57601d6758e55a6e0cc5
pin "$main" apps/web/index.html legacy-index.html cc32809da162bf0afe6c6deb8fa0d4e1e34dd271
pin "$main" apps/web/js/player.js legacy-player.js d4be20ec99b4c9e46df1efa417b5e1a8b72a43cb
cd "$FIXTURE_DIR"
node build-full.mjs fullsafe-a
node build-full.mjs fullsafe-b
# Independent pin assertions at CI boundary, no production checkout mutation.
test "$(git hash-object "$(find build-fullsafe-b -name 'player.*.js')")" = 22a1cb263591b22847ed7566c51edebde06defc9
test "$(git hash-object "$(find build-fullsafe-b -name 'dashboard.*.js')")" = 233dc79d4957da6faadb225fbcee160223a13006
test "$(git hash-object build-fullsafe-b/sw.js)" = b1a3ad8a7d494b00cd444261d68a1f25aa38867a
