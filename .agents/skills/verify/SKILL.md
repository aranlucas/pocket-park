---
name: verify
description: Verify Pocket Park by playing the production build in a headless browser. Land and miss launches in all five parks, pause, undo, check saved best times and offline play. Use before shipping a change to physics, drawing, controls, progress or the service worker; skip for docs-only or test-only changes.
---

# Verify Pocket Park

`check:ci` in `AGENTS.md` covers the suites. This plays the built game. No secrets are needed.

Run everything from the repository root in one zsh or bash shell. Needs `pnpm`, `jq`, `lsof` and Google Chrome.

## Launch

The run builds a copy of your working tree, without ignored files and `.env*`, in a folder of its own, with an empty home folder and none of your shell's variables. The checkout stays untouched and two runs can go side by side. Only this step uses the network, for packages.

```sh
REPO=$PWD NAME=verify.pocket-park URL= CHECKED= PROXY_PORT= SUMS= EVIDENCE=${VERIFY_EVIDENCE:-$(mktemp -d)}
RUN=$(mktemp -d) && RUN=$(cd "$RUN" && pwd -P) || RUN=
COPY=$RUN/app
clean_env() { [ -n "$RUN" ] && env -i PATH="$PATH" HOME="$RUN/home" TMPDIR="${TMPDIR:-/tmp}" LANG=en_US.UTF-8 HUSKY=0 PORTLESS_STATE_DIR="$RUN/portless" PORTLESS_HTTPS=0 PORTLESS_SYNC_HOSTS=0 PORTLESS_PORT="$PROXY_PORT" "$@" < /dev/null; }
list_sources() { (cd "${REPO:?}" && comm -23 <(git -c core.quotePath=false ls-files -co --exclude-standard | sort -u) <(git -c core.quotePath=false ls-files -d | sort -u) | grep -vE '(^|/)\.env[^/]*$'); }
sum_sources() { list_sources | (cd "${1:?}" && tr '\n' '\0' | xargs -0 shasum 2> /dev/null); }
unused_port() { node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
run_portless() { clean_env "$COPY/node_modules/.bin/portless" "$@"; }
serve_copy() { cd "$COPY" && run_portless run --no-worktree --name $NAME node_modules/.bin/vite preview; }
launch() {
  [ -n "$RUN" ] && [ -n "$EVIDENCE" ] && grep -qs '"name": "pocket-park"' "$REPO/package.json" || { echo "STOP: not in the repository root, or no temporary folder"; return 1; }
  : > "$RUN/.verify-run" && mkdir -p "$EVIDENCE" "$RUN/home" "$COPY" || return 1
  SUMS=$(sum_sources "$REPO"); list_sources | tar -C "$REPO" -cf "$RUN/copy.tar" -T - && tar -xf "$RUN/copy.tar" -C "$COPY" || return 1
  (cd "$COPY" && clean_env pnpm install --frozen-lockfile && clean_env pnpm build && clean_env npm install --silent --prefix "$RUN/cli" @playwright/cli@0.1.27) > "$EVIDENCE/build.log" 2>&1 || return 1
  PROXY_PORT=$(unused_port) URL=http://$NAME.localhost:$PROXY_PORT; serve_copy > "$EVIDENCE/app.log" 2>&1 & local app=$!
  for i in $(seq 60); do sleep 0.5; curl -sf -m 10 -o /dev/null "$URL/" && return 0; kill -0 $app || return 1; done; return 1
}
printf 'RUN=%q REPO=%q EVIDENCE=%q\n' "$RUN" "$REPO" "$EVIDENCE"; launch; echo "launch $?"
```

`launch 0` means that something answers; Doctor proves that it is this app. Otherwise read `build.log` and `app.log` in `$EVIDENCE`, clean up and stop. After an edit: Clean up, then Launch, Helpers and Doctor again.

## Helpers

```sh
raw_browser() { (cd "${EVIDENCE:?}" && clean_env "$RUN/cli/node_modules/.bin/playwright-cli" -s="${RUN##*/}" "$@"); }
pw() { [ -n "$CHECKED" ] || { echo "STOP: Doctor has not passed" >&2; return 1; }; raw_browser "$@"; }
act() { local out; out=$(pw --raw "$@" 2>&1) || { echo "FAILED: $*"; echo "$out" | head -8; return 1; }; }
read_page() { pw --raw eval "$1" | jq -r .; }
equal() { [ -n "$CHECKED" ] || { echo "STOP: Doctor has not passed"; return 1; }; [ "$2" = "$3" ] && echo "ok $1: $2" || { echo "FAILED: $1 is '$2', not '$3'"; return 1; }; }
press_button() { act click "getByRole('button', { name: '$1', exact: true })"; }
choose_park() { act click "getByRole('button', { name: 'Park $1:' })"; }
set_slider() { act fill "getByRole('slider', { name: '$1' })" "$2"; }
fresh_game() { act goto "$URL/" && act localstorage-clear && act reload; }
fly_until() { press_button 'Take the line' && act run-code "async page => { await page.locator('.result', { hasText: '$1' }).waitFor({ timeout: 20000 }); }"; }
game_line() { read_page '() => { const text = (s) => document.querySelector(s)?.textContent ?? "-"; const sliders = [...document.querySelectorAll("input[type=range]")].map((i) => i.value).join("/"); return [text(".result p"), document.querySelector(".rings").ariaLabel, text(".run-times strong"), text(".best"), sliders, "done " + [...document.querySelectorAll(".parks button")].filter((b) => b.querySelector("span")).map((b) => b.textContent[0]).join("")].join(" | "); }'; }
game_is() { equal "$1" "$(game_line)" "$2"; }
stayed_quiet() {
  local seen; seen=$(pw --raw requests --static | grep -oE '(https?|wss?)://[^ ]+')
  [ -n "$seen" ] && equal "requests to other hosts" "$(echo "$seen" | grep -vF "$URL/")" "" && equal "console problems" "$(pw --raw console warning | grep -E '^\[(ERROR|WARNING)\]')" ""
}
```

`game_line` prints the message, the rings, this run's time, the best time, the angle and push, and the parks that are done. `fresh_game` removes the saves. Any `FAILED:` line is a finding. `stayed_quiet` covers the page since it was last loaded.

## Doctor

```sh
checks() {
  local route server
  run_portless doctor > "$EVIDENCE/portless.txt" && [ "$(lsof -nP -t -iTCP:"$PROXY_PORT" -sTCP:LISTEN | sort -u)" = "$(cat "$RUN/portless/proxy.pid")" ] && echo "proxy is ours" &&
    route=$(run_portless list --json | jq -er --arg h "$NAME.localhost" '.routes[] | select(.hostname == $h) | "\(.pid) \(.port)"') && ps -ww -o command= -p "${route% *}" | grep -qF "$RUN/" && echo "route is ours" &&
    server=$(lsof -nP -t -iTCP:"${route#* }" -sTCP:LISTEN) && [ "$(lsof -nP -a -p "$server" -d cwd -Fn | grep '^n')" = "n$COPY" ] && echo "server runs in the copy" &&
    [ "$(lsof -nP -iTCP:"${route#* },$PROXY_PORT" -sTCP:LISTEN -Fn | grep '^n' | sort -u | grep -vE '^n(127\.0\.0\.1|\[::1\]):' | wc -l | tr -d ' ')" = 0 ] && echo "servers listen on this machine only" &&
    curl -sf -m 10 "$URL/" | cmp - "$COPY/dist/index.html" && curl -sf -m 10 "$URL/sw.js" | cmp - "$COPY/dist/sw.js" && echo "server has this build" &&
    [ -n "$SUMS" ] && [ "$SUMS" = "$(sum_sources "$REPO")" ] && [ "$SUMS" = "$(sum_sources "$COPY")" ] && echo "build is current" &&
    printf '{"browser":{"isolated":true,"launchOptions":{"args":["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE *.localhost"]}}}' > "$RUN/browser.json" &&
    raw_browser open --config="$RUN/browser.json" "$URL/" > /dev/null && [ "$(raw_browser --raw eval '() => location.origin + " " + document.title')" = "\"$URL Pocket Park\"" ] && echo "browser shows it"
}
doctor() { CHECKED=; checks > "$EVIDENCE/doctor.txt" 2>&1 && CHECKED=1; cat "$EVIDENCE/doctor.txt"; [ -n "$CHECKED" ] || { echo "STOP: Doctor failed after the last line above"; return 1; }; }
doctor
```

Expect seven lines. The checks stop at the first that fails, and every later step refuses to run until all have passed.

## Drive

[features/README.md](features/README.md) lists each feature. Run the files your change touches, or all three for a change to shared code, dependencies or the build.

## Evidence

Everything goes in `$EVIDENCE`, outside the repository. Open every screenshot: text checks pass on a blank canvas too.

## Clean up

In a new shell, paste the `RUN=… REPO=… EVIDENCE=…` line that Launch printed first.

```sh
list_ours() {
  { cd /; ps -axww -o pid=,ppid=,command=; echo "== folders"; lsof -a -u "$(id -u)" -d cwd -Fpn 2> /dev/null; } | (cd / && RUN=${RUN:?} ME=$$ awk '
    /^== folders$/ { folders = 1; next }
    !folders { pid = $1; parent[pid] = $2; sub(/^ *[0-9]+ +[0-9]+ /, ""); command[pid] = $0; if (index($0, ENVIRON["RUN"] "/")) hit[pid] = 1; next }
    /^p/ { pid = substr($0, 2); folder[pid] = 1 }
    /^n/ && index(substr($0, 2) "/", ENVIRON["RUN"] "/") == 1 { hit[pid] = 1 }
    END { me = ENVIRON["ME"]; if ((me in command) + (me in folder) < 2) exit 1; for (pid in hit) mine[pid] = command[pid] != command[me] || parent[pid] == 1 || ((me in hit) == 0 && command[parent[pid]] == command[me]); for (p = me; p > 1; p = parent[p]) mine[p] = 0; for (pid in mine) if (mine[pid]) print pid }')
}
clean_up() {
  [ -n "$RUN" ] && [ -f "$RUN/.verify-run" ] || { echo "STOP: RUN is not the folder of a run"; return 1; }
  list_ours > /dev/null || { echo "STOP: ps or lsof does not work here; nothing was stopped or removed"; return 1; }
  list_ours | xargs kill 2> /dev/null; for i in $(seq 20); do [ -z "$(list_ours)" ] && break; sleep 0.5; done
  list_ours | xargs kill -9 2> /dev/null; sleep 0.5; local left; left=$(list_ours) && [ -z "$left" ] && echo "all processes stopped" || { echo "STILL RUNNING:" $left; return 1; }
  rm -rf "${RUN:?}" && CHECKED= && echo "run folder removed" || { echo "STILL THERE: $RUN"; return 1; }
  ls "$EVIDENCE"; echo "evidence: $EVIDENCE"; git -C "${REPO:?}" --no-pager status --short
}
clean_up
```

`list_ours` finds processes by the run folder's unique name, in their command or as their working folder, so this also works after a crash or Ctrl-C. It fails when `ps` or `lsof` does not show this shell itself, as in a sandbox that blocks them. Keep `$EVIDENCE`. The checkout must show only your own changes.

## Report

Give each step you ran, the line that proves it, the screenshot paths and the evidence path. Not covered: the deployed site, real phones and browsers other than Chrome.
