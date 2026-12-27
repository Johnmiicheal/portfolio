# Portfolio

Johnmicheal's site, in five pages. Every page but the playground lists the pages in its top right corner.

- **Home** (`/`). One screen with a LEGO street sign in the middle. His name is in the top left, and three facts about him run along the bottom. The signs are the way to everywhere else: the arrow goes to the playground, the work sign to the projects, and the traffic light, which shows his time and the season's weather, goes to contact. The top sign is a round mirror with a clip from a One Piece edit playing in it, muted, on a loop. Every time the page comes up, the sign is put together in front of them as building instructions: drawn in outline, built a numbered step at a time, then it spins on its foot and the words come in round it. A click, a key or a scroll skips it. His name builds itself from a wall of bricks that rearranges into the letters, and the facts hop in.
- **Projects** (`/work`). A wall of every project, each with its picture and what it is. On the right is a vending machine built in bricks, with each project in a slot as its brick model. Click a slot and the machine vends it and takes you to that project.
- **About** (`/about`). What he does, where he has worked and where he studied.
- **Contact** (`/contact`). His email and links, and the time where he is.
- **The playground** (`/playground`). An island built out of bricks, with a figure of Johnmicheal on it. Every project is a place you can walk to, read about, and take apart. There is a race track round the middle, a rollercoaster at Braze AI, and boats to London and Liverpool. It opens on the map: point at anything to see what it is, and click to drop in. New islands go here.

The other pages never load the playground's physics or its island.

## Run it

```sh
bun install
bun dev        # http://localhost:3000
bun test       # models can be built, bricks behave, every place can be walked to
bun run build
```

## Controls

| Key | Does |
| --- | --- |
| WASD or arrows | Walk, swim, drive or sail |
| Space | Jump, or drift in the car |
| F | Kick a brick, or sound the horn. At the match, hold it to load a shot and let go to hit it |
| E | Use what you are next to: read about a place, get in or out of the car or a boat, sit down, send the train, ring Big Ben. At the match: pass, call for the ball, or tackle |
| M | Map |
| R | Turn the brick you are holding, or race again |
| Mouse | Click to walk there, drag a brick to pull it off, drag the ground to look around, scroll to zoom |

## Where things are

| To change | Open |
| --- | --- |
| Words, links, jobs, projects, and the few words next to each project in a list | `content/site.ts` |
| The home page | `app/page.tsx` |
| The about and contact pages | `app/about/page.tsx`, `app/contact/page.tsx`, both styled by `app/centred.module.css` |
| The list of pages in the top right corner, and which sign the home page pulls back from when you come home | `components/Nav.tsx` |
| The round mirror at the top, and the clip in it | `mirror` and `MIRROR` in `lib/home/signpost.ts`, the clip in `public/sign/clip.mp4` (square, 540 wide, no sound, about 1.9 MB) |
| The street sign: its signs, stickers and where each one goes | `lib/home/signpost.ts`, and the links in `components/home/Signpost.tsx` |
| The stickers' pictures, and which ones there are | `public/stickers/`, listed in `STICKERS` in `lib/home/signpost.ts`. See [Making a sticker](#making-a-sticker) |
| Headings building themselves out of a brick wall | `lib/home/mosaic.ts`, `WHEN` for the timing, used by `components/home/Mosaic.tsx` |
| Words hopping in, and how fast | `components/Hop.tsx`, and `FACTS` in `app/page.tsx` |
| What the signs do when pointed at: the arrow's running word, the builder, the waving light, the clock; and the mirror rocking when poked | `alive` and `rock` in `lib/home/signpost.ts` |
| The builder on the work sign: kicks the tower over, fetches the bricks back from the heap, stacks them up crooked | `makeBuilder`, `STORY`, `WOBBLE` and `HEAP` in `lib/home/signpost.ts`; how floppy the arms are in `SPRINGS` |
| The card that opens from the traffic light: the email to copy or write to, and the links | `components/home/Signpost.tsx` (`hello`), styled in `components/home/Signpost.module.css` |
| The signs from the keyboard: Tab lights a sign up and shows its card, as pointing does; Enter does what a click does | the hidden links in `components/home/Signpost.tsx` (`ways`, `choose`), and `point` in `lib/home/signpost.ts` |
| The brick that flies from the work sign to the work page's heading | `carry` in `components/home/Signpost.tsx`, `app/work/page.tsx` and `app/globals.css` |
| How things move everywhere: the shared curves and durations | the second `:root` in `app/globals.css` |
| The text colours: the ink, the grey for labels and things not chosen, and the paler grey only for large words (both greys pass WCAG AA contrast) | `--ink`, `--ink-soft` and `--ink-faint` in the first `:root` in `app/globals.css` |
| How stickers sit: flat on a face, following a bulge, stepping onto the rim, folding over an edge, wrapping the pole | `pressOn`, `signSurface` and `sticker` in `lib/home/signpost.ts` |
| The sounds: tap, select, press (Enter), toggle on and off, typing and success, all made as they play from a click, a body and the ring of struck plastic | `SOUNDS` and `STRUCK` in `lib/sound.ts`, played site-wide from `components/Sounds.tsx`, switched in `components/Nav.tsx` |
| The cards beside the signs: the playground's picture, London's time and weather | `components/home/Signpost.tsx`, the picture in `public/playground.webp` |
| Turning the page: the new page fades in over a short drift, up from the home page, down to go back to it, and from the side it lies on between other pages | `turn` in `components/Turn.tsx` says which way, the look is in `app/globals.css` under "Turning the page" |
| Leaving a page: what is built on it is seen going before the page turns (the phone box and the vending machine lift away, the meadow sinks under the page, the camera flies in at the street sign) | `lib/leave.ts`; each one's `leave()` in its own file (`LEAVE` for how long); asked for by `components/useGo.ts`, which the list of pages and the button home use |
| The line over the name on the home page, and the LEGO sticker that joins it when it is pointed at | `components/home/Eyebrow.tsx` and its stylesheet; the logo is `public/logos/lego.svg` |
| What search engines and share cards are told: each page's title, description and address, the robots file, the sitemap, and who he is as structured data | `seo` in `lib/seo.ts`, called by each page; `app/robots.ts`, `app/sitemap.ts`, and `PERSON` in `app/layout.tsx` |
| The picture shown when a link to the site is shared, and its description | `public/og.jpg`, one for every page: his name over the about page's meadow, 1200 by 630. Its description is `PICTURE` in `lib/seo.ts` |
| What stays still while the page turns: the list of pages and the round button home | `Nav` and `BackHome`, both in `app/layout.tsx` and not in any page; a turn leaves them alone by the `pages` and `back` rules in `app/globals.css` |
| The gong, played when a flower grows into a blossom tree | `GONG` and `gong` in `lib/sound.ts` |
| The phone box on the contact page: the box, its stickers, where the camera stands, and how it drops in | `lib/contact/phonebox.ts` (`VIEW` for the camera, `ENTER` for the entrance), shown by `components/contact/Phonebox.tsx` |
| The phone box's cord and handset, and how they swing, bounce and settle | `CORD` in `lib/contact/cord.ts`, with its stress tests in `lib/contact/cord.test.ts` |
| The anime stickers, and which structure each is on (each is on one only) | `public/stickers/anime/`, listed in `ON_SIGNPOST`, `ON_PHONE_BOX` and `ON_VENDING` in `lib/home/signpost.ts` |
| How the stickers are thrown onto the vending machine and the phone box, at random and never in rows | `scatter` in `lib/work/vending.ts`, and the sticker loop in `lib/contact/phonebox.ts` |
| The lettering on the drawn stickers | `funFonts` and `drawnStickers` in `lib/home/drawn.ts`, the faces loaded in `app/layout.tsx` |
| The meadow at the foot of the about page: what grows there, the animals, how it rises into view | `lib/about/meadow.ts` (`ARRIVE` for the entrance), shown by `components/about/Meadow.tsx` |
| The blossom tree a flower grows into when clicked again, and the pieces blowing away | `TREE` and `WIND` in `lib/about/meadow.ts` |
| The building instructions the home page opens with: the steps, their timing, the outlines | `steps` and `PLAN` in `lib/home/signpost.ts`, the outlines in `lib/home/lines.ts` |
| The work page: the wall of project cards | `app/work/page.tsx`, styled by `app/work/work.module.css` |
| The vending machine on the work page: the cabinet, the slots, the vend, where the camera stands, how it arrives | `lib/work/vending.ts` (`BODY`, `WINDOW`, `VEND`, `VIEW`, `ARRIVE`), shown by `components/work/Vending.tsx` |
| Which project is in which slot | The order of `FEATURED` then `MORE` in `content/site.ts`: three to a row, A1 across to E1 |
| Each place's colour | `COLORS` in `components/plastics.ts` |
| What he says when he sits down | `FACTS` in `content/site.ts` |
| What a place looks like | `lib/bricks/places/` |
| Trees, lamps, benches, the bus | `lib/bricks/kit.ts` |
| Streets, the coast, what stands where | `lib/bricks/town.ts` |
| The figure | `lib/bricks/figure.ts` |
| How it walks, runs and jumps | `RUN`, `JUMP`, `FALL` in `lib/bricks/walker.ts` |
| Where the camera stands | `HOME`, `WALK`, `BEHIND` in `lib/bricks/scene.ts`, and the lens in `lib/bricks/rig.ts` |
| When it swings back to the front, and how it films the match | `lib/bricks/director.ts` |
| The weather: what each season brings, how long it lasts, how grey and foggy it gets | `MIX`, `LASTS`, `LOOKS` in `lib/bricks/weather.ts` |
| How much snow lies, and what it lies on | `ALREADY` in `lib/bricks/weather.ts`, `LYING` in `lib/bricks/stage.ts` |
| How much falls on each kind of machine | `flakes` in `lib/bricks/quality.ts` |
| What happens when somebody knocks the whole name down | `lib/bricks/super.ts` |
| What the island at the top of the map says about each place and sight | `content/map.ts`, drawn by `components/MapIsland.tsx` |
| The opening: the name coming together, dropping and bouncing | `lib/bricks/opening.ts` |
| Who else is in town, where they stay and what they look like | `cast` in `lib/bricks/folk.ts` |
| The race track, and where the cars line up | `ROAD`, `GRID` in `lib/bricks/circuit.ts` |
| Laps, rivals and how fast they are, when the car breaks apart | `LAPS`, `RIVALS`, `STRAY`, `CRUNCH` in `lib/bricks/race.ts` |
| How the rivals overtake without touching | `lib/bricks/traffic.ts` |
| How the car drives, and how it looks | `lib/bricks/car.ts` |
| The rollercoaster's track, and its train | `lib/bricks/coaster.ts`, `lib/bricks/ride.ts` |
| The boats | `lib/bricks/boats.ts`, and where they are tied up in `lib/bricks/town.ts` |
| London, and what moves in it | `lib/bricks/london.ts`, `lib/bricks/sights.ts` |
| Anfield | `lib/bricks/liverpool.ts` |
| The lines on the pitch, the ball, names and numbers | `lib/bricks/strips.ts` |
| Both teams, their numbers and their looks | `SQUAD` in `lib/bricks/folk.ts` |
| The match: formations, passing, tackling, how a shot flies | `SHAPE`, `SLIDE`, `kick` in `lib/bricks/football.ts` |
| How good the goalkeepers are | `KEEPER` in `lib/bricks/football.ts` |
| What the commentator says | `content/commentary.ts` |
| The power bar over his head | `components/Power.tsx`, and how long it takes to fill: `WINDS` in `lib/bricks/scene.ts` |
| Clouds, balloons and gulls | `lib/bricks/sky.ts` |
| Speed, place and lap times on the screen | `components/Dashboard.tsx` |
| The lettering on signs | `lib/bricks/letters.ts`, from the label font in `app/layout.tsx` |
| The cursor | `app/cursors.ts` |
| The keys that show you what to press | `components/Keys.tsx` |
| Brick colours | `COLORS` in `lib/bricks/parts.ts` |
| Sea and table colour | `LOOK` in `components/Playset.tsx` |
| How hard bricks grip, how heavy the world feels | `GRIP`, `FADE`, `GRAVITY` in `lib/bricks/world.ts` |
| The booklet | `components/Booklet.tsx` |
| Brick buttons, tiles and stacks | `components/Brick.tsx` |

## Drawing a model

A model is a stack of drawings. Each letter is one stud of one colour (`LEGEND` in `parts.ts`), and a dot is a gap:

```ts
new Sculpture()
  .layer(0, ["rrrr", "r..r", "rrrr"])   // seen from above, back row first
  .wall(3, [".ww.", "wwww"], 2)          // seen from the front, two studs deep
  .room(9, 4, [0, 0, 10, 8], "tan", [{ side: "front", at: 3, up: 0, w: 2, high: 3, fill: "door", color: "teal" }])
  .hip(21, [0, 0, 10, 8], "red", 2)      // a roof
```

`Sculpture` picks the bricks and keeps the arrangement that locks together best. `bun test` fails if any brick floats or sits inside another.

Laying the whole town takes about a second, so it happens once, at build time. `/town` serves the result as a file of about 25 KB.

## Making a sticker

The stickers on the street sign are real pictures, cut out with a thick white edge. `scripts/sticker.swift` does the cutting on a Mac. It lifts the subject off its background the way Photos does, then adds the white edge and a fine grey line round it.

```sh
swiftc -O scripts/sticker.swift -o /tmp/sticker
/tmp/sticker photo.jpg out.png 30 lift                  # lift the subject off its background
/tmp/sticker logo.png out.png 30 keep                   # already see-through: just add the edge
/tmp/sticker photo.jpg out.png 16 card 276,540,458,328 14  # cut out a rectangle with round corners
cwebp -q 88 -alpha_q 100 -exact -resize 560 0 out.png -o public/stickers/name.webp
```

The number after the output is how thick the white edge is, in pixels of the picture. A crop, as `x,y,w,h` from the top left, can follow the mode. Then add the name to `STICKERS` in `lib/home/signpost.ts`, and place the sticker next to the others with `decal`, `peeling` or `sticker`.

## How the bricks behave

- Two bricks grip where studs meet. More shared studs means a stronger grip.
- Pull a brick and it brings everything that has nothing else to hold on to.
- A blow travels through neighbouring bricks and gets weaker as it goes. Grips that are too weak let go.
- Bricks that are still joined move as one body. Let go slowly to snap them on. Let go fast to throw them.
- Loose bricks go home by themselves once you have walked away.
- Track, wheels and bridges aren't on the grid, but they hang on bricks that are (`lib/bricks/hung.ts`). Take those away and they come down too. Put them back and they go home.

## Dev mode

On localhost, or anywhere with `?dev` in the address, a panel opens in the top right. The \` key hides it and shows it again. Nobody else downloads it.

| Section | What it does |
| --- | --- |
| Performance | Frames a second, with a graph, frame times, how long our code and the graphics card take, draw calls, triangles, shaders, memory. Pins the quality level, or leaves it on auto |
| Weather | Snow on or off at any time of year, how many flakes, wind, how fast it falls, how deep it lies. Blizzard, winter and clear presets |
| Time | Pause the world or slow it down. The camera still moves, so you can look round a frozen moment |
| Camera | Turn off the swing back to the front. Where the camera is and where it looks |
| Go to | Jump to any place, Anfield, Big Ben, the pier or the race grid |
| Match | The score, who has the ball, the ball at your feet, a new match |
| World | Draws the physics outlines over the bricks. Knock it all down, put it back, find or hide every gold brick |
| Saved | Copies the state for a bug report. Forgets what is saved and reloads |

The panel is `components/DevPanel.tsx`. What it can reach is `dev` at the end of `lib/bricks/scene.ts`.

## The weather

The weather goes with the season in London, and changes every few minutes. Winter is mostly snow, spring has showers, summer is mostly clear with the odd storm, and autumn has rain and fog. Add `?weather=` and one of `clear`, `snow`, `rain`, `storm` or `fog` to the address to keep one.

- Snow lies on whatever faces up, a stud at a time, and stays all winter. Roads, paths, sand and the pitch stay clear, and a brick that gets knocked loses its snow.
- Rain leans with the wind, and leaves everything that faces up darker and shiny until it dries.
- A storm brings lightning, and thunder after it: the further off, the later and quieter.
- Fog closes in around you, and is thinner on the map so you can still see the island.

## Staying fast

- There are four levels of quality (`LEVELS` in `lib/bricks/quality.ts`). It guesses one from the graphics card, memory and processor, watches how long frames take, and moves one level at a time. The one that worked is remembered for next time. To see one, put a number from 0 to 3 in `localStorage.level` and load the page again.
- Shade and edge smoothing (`lib/bricks/post.ts`) are only fetched for machines that use them.
- Bricks and studs have a fine shape up close and a plain one further off (`approach` and `sharpen` in `lib/bricks/stage.ts`).
- Shapes are handed over to the graphics card and not kept (`handOver` in `lib/bricks/soft.ts`). If the card loses them, the island is built again from scratch on a new canvas.
- The island is built in slices of about 10 ms (`breather`), so the page never freezes while it loads.
- `components/arriving.ts` fetches everything, waits when there is no connection, and starts again if a piece goes missing. On a machine without a graphics card you get the booklet. Add `?anyway` to the address to see the island there too.
- The physics engine is held at 0.19.3. Newer ones carry a soft body simulator that nobody here needs, and are twice the size.

## Not done yet

Phones. The world only takes a keyboard and mouse for now.
