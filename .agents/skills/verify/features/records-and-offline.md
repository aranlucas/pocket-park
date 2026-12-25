# Records and offline play

The best time of each park, with its angle and push, stays in the browser. The game works without a network after the first visit.

## Sub-features

- Best times that survive a reload and are only replaced by faster ones
- Damaged saves and a second tab
- Offline play
- Phone layout

## How to get to it (user POV)

Land a line. **Best** appears next to the rings and a check mark on the park number.

## Driving it with playwright-cli

Preconditions: Launch, Helpers and Doctor have passed in this shell.

1. Land, look at the saved record and reload.

   ```sh
   fresh_game; press_button 'Show a hint'; fly_until 'Lovely line.'
   saved() { pw --raw localstorage-get pocket-park.best.v1 | sed -E 's/^[^=]*=//' | jq -c '.best | map_values(.time = (.time * 100 | round / 100))'; }
   equal "record" "$(saved)" '{"0":{"angle":24,"strength":14,"time":2.58}}'
   act reload; game_is "after a reload" 'Collect every ring and land softly in the bowl. | 0 of 3 rings collected | - | Best: 2.58s | 24/12 | done 1'
   ```

2. Save a faster and then a slower time from a second tab, and land in the first tab each time. The faster one stays; the slower one is replaced.

   ```sh
   other_tab() { act tab-new "$URL/" && act localstorage-set pocket-park.best.v1 "{\"version\":1,\"best\":{\"0\":{\"angle\":30,\"strength\":15,\"time\":$1}}}" && act tab-close; }
   other_tab 1; press_button 'Show a hint'; fly_until 'Lovely line.'; equal "faster time stays" "$(saved)" '{"0":{"angle":30,"strength":15,"time":1}}'
   other_tab 9; press_button 'Reset'; fly_until 'Lovely line.'; equal "slower time goes" "$(saved)" '{"0":{"angle":24,"strength":14,"time":2.58}}'
   ```

3. Damage the save. The game says so and stays playable.

   ```sh
   act localstorage-set pocket-park.best.v1 bad; act reload
   equal "notice" "$(read_page '() => document.querySelector(".notice")?.firstChild.textContent')" "Saved records were unreadable. Your parks are ready for a fresh line."
   press_button 'Show a hint'; fly_until 'Lovely line.'; equal "new record" "$(saved)" '{"0":{"angle":24,"strength":14,"time":2.58}}'
   ```

4. Reload without a network and land again. The second line proves that the network was really off.

   ```sh
   act run-code 'async page => { await page.evaluate(async () => { await Promise.race([navigator.serviceWorker.ready, new Promise((_, stop) => setTimeout(() => stop(new Error("no service worker")), 20000))]); }); }'; act reload; stayed_quiet
   act network-state-set offline; act reload
   equal "network" "$(read_page '() => fetch("/sw.js?" + Date.now()).then(() => "on", () => "off")')" off
   press_button 'Show a hint'; fly_until 'Lovely line.'; game_is "offline" 'Lovely line. Every ring, a soft landing. | 3 of 3 rings collected | This run: 2.58s | Best: 2.58s | 24/14 | done 1'
   act network-state-set online
   ```

5. Look at a phone. Nothing scrolls sideways, and every button is inside the page.

   ```sh
   act resize 390 844; act reload
   equal "too wide" "$(read_page '() => [...document.querySelectorAll("button, input, canvas, h1, p")].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).length + " " + (document.documentElement.scrollWidth > innerWidth)')" "0 false"
   act screenshot --full-page --filename=phone.png; act resize 1440 1000
   ```

## Gotchas

- Step 4 loads the page twice before it goes offline: the service worker first has to install.
- The refused request in step 4 is a console error, so `stayed_quiet` runs before it.
