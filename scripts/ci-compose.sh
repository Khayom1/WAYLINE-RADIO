#!/usr/bin/env bash
# Sourced by the smoke fixture only. Never use the production Compose project.
ci_compose() {
  : "${CI_PROJECT:?}" "${CI_ENV:?}" "${CI_REPO_ROOT:?}"
  if [[ ! "$CI_PROJECT" =~ ^wayline-ci-[a-z0-9]{8}$ || "$CI_ENV" != */fixture.env ]]; then
    echo "Refusing non-fixture Compose scope." >&2
    return 1
  fi
  docker compose --project-name "$CI_PROJECT" --env-file "$CI_ENV" \
    -f "$CI_REPO_ROOT/docker-compose.yml" -f "$CI_REPO_ROOT/docker-compose.ci.yml" "$@"
}

ci_api_base_url() {
  local binding port
  binding="$(ci_compose port --protocol tcp api 8080)" || return 1
  if [[ ! "$binding" =~ ^127\.0\.0\.1:([1-9][0-9]{0,4})$ ]]; then
    echo "CI API did not have exactly one loopback port mapping." >&2
    return 1
  fi
  port="${BASH_REMATCH[1]}"
  if (( 10#$port > 65535 )); then
    echo "CI API returned an invalid host port." >&2
    return 1
  fi
  printf 'http://127.0.0.1:%s\n' "$port"
}

ci_validate_port_config() {
  # Inspect the actual merged configuration before starting containers. Never
  # print its contents (which include fixture credentials).
  ci_compose config --format json | node -e '
    let config;
    try { config=JSON.parse(require("node:fs").readFileSync(0,"utf8")); }
    catch { process.stderr.write("Invalid CI Compose config.\n"); process.exit(1); }
    const api=config.services?.api?.ports;
    const caddy=config.services?.caddy?.ports;
    const p=Array.isArray(api)&&api.length===1?api[0]:null;
    if (!config.services?.caddy || (caddy != null && (!Array.isArray(caddy) || caddy.length)) ||
        !p || Number(p.target)!==8080 || p.host_ip!=="127.0.0.1" ||
        (p.protocol!==undefined && p.protocol!=="tcp") ||
        ![undefined,null,"",0,"0"].includes(p.published)) {
      process.stderr.write("CI port config is not isolated or dynamic.\n"); process.exit(1);
    }
    console.log("CI Compose port bindings are isolated.");
  '
}
