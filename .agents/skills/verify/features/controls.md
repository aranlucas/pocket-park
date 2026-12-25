# Controls

Everything around a launch: pausing it, stopping it, going back to earlier settings, and playing with the keyboard.

## Sub-features

- Pause, resume and restart
- Controls that are locked while the puck rolls
- Undo a tweak, restore the previous line, restore the best line
- Space and Escape

## How to get to it (user POV)

The buttons are under the park. The **Previous** row appears after the first finished flight, and **Restore best line** after the first landing.

## Driving it with playwright-cli

Preconditions: Launch, Helpers and Doctor have passed in this shell.

1. Pause in the air. The puck must stop, the settings are locked, and after **Resume** the time is the same as without a pause.

   ```sh
   fresh_game; press_button 'Show a hint'; press_button 'Take the line'; press_button 'Pause'
   canvas_sum() { read_page 'async () => [...new Uint8Array(await crypto.subtle.digest("SHA-256", document.querySelector("canvas").getContext("2d").getImageData(0, 0, 960, 450).data))].slice(0, 6).join(".")'; }
   first=$(canvas_sum); sleep 1; equal "picture while paused" "$(canvas_sum)" "${first:-no picture}"
   equal "locked" "$(read_page '() => [...document.querySelectorAll("input, .take, .hint, .parks button")].map((e) => e.disabled).join()')" "true,true,true,true,true,true,true,true,true"
   equal "message" "$(read_page '() => document.querySelector(".result p").textContent')" "Take a breath. Your line is paused."
   press_button 'Resume'; act run-code 'async page => { await page.locator(".result", { hasText: "Lovely line." }).waitFor({ timeout: 20000 }); }'
   game_is "landed after the pause" 'Lovely line. Every ring, a soft landing. | 3 of 3 rings collected | This run: 2.58s | Best: 2.58s | 24/14 | done 1'
   ```

2. Restart in the air. The puck is back at the start and the best time stays.

   ```sh
   press_button 'Take the line'; press_button 'Restart'
   game_is "restarted" 'Collect every ring and land softly in the bowl. | 0 of 3 rings collected | - | Best: 2.58s | 24/14 | done 1'
   ```

3. Change both settings and undo them one by one. Then go back to the best line, which must not launch by itself.

   ```sh
   settings() { read_page '() => [...document.querySelectorAll("input[type=range]")].map((i) => i.value).join("/") + " " + document.querySelector(".take").disabled'; }
   set_slider 'Launch angle' 40; set_slider 'Push strength' 9; equal "tweaked" "$(settings)" "40/9 false"
   press_button 'Undo tweak'; equal "first undo" "$(settings)" "40/14 false"
   press_button 'Undo tweak'; equal "second undo" "$(settings)" "24/14 false"
   set_slider 'Launch angle' 40; press_button 'Restore best line'; equal "best line" "$(settings)" "24/14 false"
   ```

4. Miss, change the push and miss again. **Previous** shows the earlier flight, and **Restore** brings its settings back.

   ```sh
   fresh_game; set_slider 'Push strength' 8; fly_until 'A little off-line'
   set_slider 'Push strength' 9; fly_until 'A little off-line'
   equal "previous" "$(read_page '() => document.querySelector(".line-summary").innerText.split(/\n+/).join(" ")')" "Previous 24° · Push 8.0 0/3 rings · Missed"
   press_button 'Restore'; equal "restored" "$(settings)" "24/8 false"
   ```

5. Play with the keyboard. A held **Space** launches once and does not pause; a new press pauses; **Escape** goes back to the start.

   ```sh
   message() { read_page '() => document.querySelector(".result p").textContent'; }
   fresh_game; act click 'h1'; act keydown Space; act keydown Space; equal "held" "$(message)" "Let it roll. Watch the landing."
   act keyup Space; act press Space; equal "pressed again" "$(message)" "Take a breath. Your line is paused."
   act press Escape; equal "escape" "$(message)" "Collect every ring and land softly in the bowl."
   stayed_quiet
   ```

## Gotchas

- A flight in Park 1 takes under three seconds. Paste each block as a whole, or the puck lands before **Pause**.
- **Restore** and **Restore best line** are two buttons. `press_button` matches the whole name.
