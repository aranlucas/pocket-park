# Flights

The player picks an angle and a push and launches a puck. All three rings and a stop in the bowl is a win. Anything else is a miss.

## Sub-features

- The hint of each park lands with three rings
- Next park, and the message after the last one
- A miss that falls short, and one that flies too far
- The puck, the slopes and the dotted preview on the canvas

## How to get to it (user POV)

Open the page. Move the two sliders or press **Show a hint**, then press **Take the line**. The numbers at the bottom choose the park.

## Driving it with playwright-cli

Preconditions: Launch, Helpers and Doctor have passed in this shell.

1. Win all five parks with the hints. **Next park** leads from one to the next, and the last park has none.

   ```sh
   fresh_game; act resize 1440 1000
   land() { press_button 'Show a hint' && fly_until 'Lovely line.' && game_is "park $1" "Lovely line. Every ring, a soft landing. | 3 of 3 rings collected | This run: $2 | Best: $2 | $3"; }
   land 1 2.58s '24/14 | done 1'; act screenshot --filename=landed.png
   colours() { read_page "() => { const c = document.querySelector('canvas').getContext('2d'); return [$1].map(([x, y]) => c.getImageData(x, y, 1, 1).data.slice(0, 3).join()).join(' '); }"; }
   equal "wheel, wheel, slope, air" "$(colours '[800, 327], [809, 318], [827, 309], [823, 305]')" "184,168,209 184,168,209 245,147,131 54,44,98"
   press_button 'Next park'
   land 2 2.72s '28/13.4 | done 12'; press_button 'Next park'
   land 3 2.82s '32/13 | done 123'; press_button 'Next park'
   land 4 2.87s '36/13.4 | done 1234'; press_button 'Next park'
   land 5 2.94s '40/13.6 | done 12345'; act screenshot --filename=last-park.png
   equal "after the last park" "$(read_page '() => document.querySelector(".complete")?.textContent + " / " + document.querySelectorAll(".next").length')" "Last little adventure, complete. / 0"
   ```

   The four points of `colours` are the hubs of both wheels on the slope behind the bowl, the slope's paint just below its edge, and the air just above it. Open both screenshots. The solid line goes through the three rings. The puck stands on the slope behind the bowl with both wheels, neither inside the slope nor above it.

2. Change the angle: the dotted preview moves. Then miss twice: the weakest push falls short, the strongest flies over. No park is marked, and there is no best time.

   ```sh
   canvas_hash() { read_page '() => document.querySelector("canvas").toDataURL()' | shasum; }
   fresh_game; first=$(canvas_hash); set_slider 'Launch angle' 40; second=$(canvas_hash); set_slider 'Launch angle' 24
   equal "preview moves" "$([ "$first" != "$second" ] && echo yes)" yes; equal "preview is back" "$(canvas_hash)" "$first"
   set_slider 'Push strength' 8; fly_until 'A little off-line'; game_is "too weak" 'A little off-line. 0 of 3 rings — tweak it and try again. | 0 of 3 rings collected | - | Best: — | 24/8 | done '
   set_slider 'Push strength' 22; fly_until 'A little off-line'; game_is "too strong" 'A little off-line. 1 of 3 rings — tweak it and try again. | 1 of 3 rings collected | - | Best: — | 24/22 | done '
   act screenshot --filename=missed.png
   ```

   Open the screenshot: this flight is solid and the earlier one is dashed.

3. Check the console and the network.

   ```sh
   stayed_quiet
   ```

## Gotchas

- `game_line` never looks at the canvas. Only `colours` and the screenshots show whether the drawing is right.
- A flight takes 2 to 5 seconds. A page in the background does not advance it.
