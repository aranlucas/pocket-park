---
name: verify
description: Verify Pocket Park by playing the production build in a headless browser. Launch a ball, land it, check best times, undo, pause and offline play. Use before shipping a change to physics, controls, progress or the service worker; skip for docs-only or test-only changes.
---

# Verify Pocket Park

`check:ci` in `AGENTS.md` covers the suites. This plays the built game. No secrets are needed.

## Launch

Port 4173 must be free; the `e2e` suite uses it too.

```sh
OUT=$(mktemp -d); echo $OUT
pnpm install --frozen-lockfile && pnpm build
node_modules/.bin/vite preview --host 127.0.0.1 --port 4173 --strictPort > $OUT/app.log 2>&1 & echo $! > $OUT/app.pid
curl -s -o /dev/null -w '%{http_code}\n' --retry 20 --retry-delay 1 --retry-connrefused http://127.0.0.1:4173/
pw() { (cd $OUT && npx -y @playwright/cli@latest -s=pocket-park "$@"); }
tap() { pw --raw click "getByRole('button', { name: '$1', exact: true })"; }
look() { pw --raw eval '() => [".result", ".best", ".notice"].map(s => document.querySelector(s)?.textContent).join(" | ")'; }
wait_for() { pw --raw run-code "async page => page.locator('.result', { hasText: '$1' }).waitFor({ timeout: 20000 })"; }
pw open http://127.0.0.1:4173/
```

Ready when curl prints `200` and `look` says "Collect every ring" and "Best: —". A new shell needs `OUT` and the functions again; the browser session survives.

## Drive

Physics is deterministic: the same angle and push always give the same time.

```sh
look
# The reference line lands: "Lovely line." and 3 of 3 rings
tap 'Show a hint' && tap 'Take the line' && wait_for 'Lovely line.' && look
pw screenshot --full-page --filename=landed.png
# The best time survives a reload
pw --raw reload && look
# Restore the best line and pause mid-flight: "Your line is paused."
tap 'Restore best line' && tap 'Take the line' && tap 'Pause' && look
# Restart mid-flight: back to "Collect every ring", best time kept
tap 'Restart' && look
# The weakest push misses: "A little off-line", best time kept
pw --raw fill "getByRole('slider', { name: 'Push strength' })" 8 && tap 'Take the line'
wait_for 'A little off-line' && look
# Offline: the game still loads with its best time
pw network-state-set offline && pw --raw reload && look && pw network-state-set online
# Phone: true means no sideways scroll
pw resize 390 844
pw --raw eval '() => document.documentElement.scrollWidth <= innerWidth'
pw screenshot --full-page --filename=phone.png
pw console warning
```

Open both screenshots: the first shows the flight arc through all three rings.

Then try to break your change:

- After a physics or park change, land the hint line in all five parks (`tap 'Park 2: ...'`, names in `src/park-layouts.ts`). A hint that misses is a bug.
- Focus the game with `pw click h1`. **Space** launches and pauses; holding it must not flicker between the two; **Escape** resets.
- While the ball rolls, the sliders, hint and park buttons must be disabled.
- After a miss, `tap Restore` brings the old angle and push back without launching, and `tap 'Undo tweak'` reverses it.
- Run `pw localstorage-set pocket-park.best.v1 bad` and reload. Expect "Saved records were unreadable." and a playable park.
- Open a second tab (`pw tab-new http://127.0.0.1:4173/`), land there, then land in the first tab. The faster time must win.

## Clean up

```sh
pw close; kill $(cat $OUT/app.pid)
```

## Report

Give each step you ran, the `look` line that proves it, console errors, and the screenshot paths in `$OUT`. If the build or launch failed, quote the error from `$OUT/app.log`.
