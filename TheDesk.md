# The Desk

The story of building robbmorgan.com — a cinematic walnut-desk
website that I built with Claude Code as my
pair-programmer over many late nights, many wrong turns, and more iterations
than I'd care to admit.

This document isn't a tutorial. It's a record of the effort. The places where
I knew exactly what I wanted and couldn't say it; the places where the
first try was wrong and we threw it out; the moments where something finally
clicked into place and I sat back and stared at the screen for a while.

If you've ever wondered what it actually takes to build a personal site that
isn't a template, this is the honest answer.

---

## The Vision

I didn't want a portfolio site. There are a thousand of those, and they all
look the same: hero section, three feature tiles, a contact form, a
LinkedIn link. They're competent and forgettable.

I wanted a *scene*. I wanted you to land on the page and feel like you had
walked into a room. There would be a desk — my desk, conceptually — with
things on it. A book stack. A monitor with code on the screen. A radio. A
coffee mug with steam rising from it. A picture frame, a phone, a journal,
a potted plant on the corner. Each thing would mean something. Each would
be clickable. Each would take you somewhere.

The idea was that the desk would *be* the navigation. No menu bar. No
"About" tab. Just a place, rendered cinematically, with the implicit
invitation: *look around*.

That decision drove everything that followed.

---

## The Stack

Angular 21, TypeScript, SCSS. No framework gymnastics — standalone
components, signals for state, lazy-loaded routes for the content
sub-pages. Esbuild via the unified `@angular/build:application` builder.
Vitest for tests. The whole site is static after build and ships via
`pm2 serve --spa` on an Azure Linux App Service. A custom `deploy.sh`
zips the build, idempotently sets the SPA-fallback startup command, and
pushes the zip up.

The choice of Angular was deliberate but unromantic — I work in it daily,
and I wanted to use the new signals primitives in anger on something that
actually mattered to me.

---

## The Desk Scene

The first decision was the art. The desk image is a single PNG —
walnut surface, window behind it with a view of the Southern California
coast, monitor, books, all the objects already in place. I rendered four
variants: morning, mid-day, evening, night. The window's sky color, the
light falling on the desk, the warmth of the sun — everything shifts.

Then came the hard part: making the objects on that flat image
*clickable as individual objects*.

The naive solution would have been rectangular hit zones. But a book
stack isn't a rectangle. A radio isn't a rectangle. The picture frame is
*skewed*. A rectangular hotspot over a skewed picture frame either
overshoots the desk or undershoots the frame, and either way it looks
amateurish.

So every hotspot became a polygon. Each interactive object on the desk
is a `<button>` with a `clip-path` polygon that traces its actual
silhouette. The book stack's polygon walks the outer perimeter of all
three books with a 14-vertex shape. The terracotta plant pot is a
21-vertex shape. The radio uses an SVG path with quadratic Bezier curves
for its rounded top corners.

### The Polygon Capture Tool

This deserves its own section, because the rest of the desk scene
would not have been possible without it. There are eleven hotspots on
the desk. Each one is a custom polygon with anywhere from four to
twenty-one vertices traced around the silhouette of a real object in
the rendered scene. Authoring those by eyeball was a non-starter.

So we built a debugging mode.

Append `?debug=1` to the URL and the entire scene shifts into a
hotspot-authoring environment:

![Debug mode in action — red polygon outlines on every hotspot, the capture panel docked upper-left, the live coord readout upper-right.](artifacts/debug-mode.png)

**1. Every hotspot outline is drawn in red.** In production, the
polygons are invisible — you only see them on hover via the brass
outline. In debug mode, every polygon is permanently outlined so you
can see exactly where each click target lives and whether it actually
hugs its object. The first time I turned debug mode on, I discovered
that half of my initial rectangle-approximations were drifting two or
three pixels off their objects. The red outlines made the misalignment
impossible to ignore.

**2. A live coordinate readout in the upper-right corner.** As your
cursor moves over the scene, it shows the current position as `x: NN.N%
· y: NN.N%` in image-percentage units. Hover any pixel on the desk and
you instantly know its coordinate in the same units the polygons use.

**3. A polygon-capture panel in the upper-left.** This is the heart of
the tool. The workflow:

- Click **Start**. The panel asks you to name the polygon (e.g.
  `book-stack`, `radio`, `picture-frame`).
- Click **Begin**. The mode switches to *capturing*. Now every click
  on the scene drops a numbered marker at that point.
- Click around the perimeter of the object you're outlining. Clockwise
  from the top-left, each click adds a vertex. The captured polygon is
  rendered live as a semi-transparent yellow overlay on top of the
  scene, with each vertex marked by a small numbered chip. You can
  see the shape building in real time. Need to undo a vertex? **Undo**
  pops the last point off. Get it wrong entirely? **Cancel** resets.
- When the outline is right, click **Stop**. The panel switches to a
  "done" state and renders a ready-to-paste output block.

**4. The output block.** This was the killer feature. The panel
doesn't just show coordinates — it formats them three ways:

- The image-percentage corner list (for reference).
- A computed bounding box (`left`, `top`, `width`, `height`) in
  image-percentage units, ready to paste into the SCSS file as the
  positioning rule for the hotspot.
- The polygon points expressed as percentages of *that bounding box*,
  ready to paste into the `spots[].polygon` array in `landing.ts`.
- A full CSS `clip-path: polygon(...)` declaration, one vertex per
  line, ready to drop into the SCSS file.

The "Copy" button copies the whole formatted block to the clipboard.
Every new polygon was: capture, copy, paste into SCSS, paste into
landing.ts, refresh, verify the red outline matches the object,
done.

**5. Click-to-edit on existing hotspots.** Click any *existing*
hotspot in debug mode and instead of navigating, an edit panel opens
with two actions:

- **Update** hides the spot for the session and pre-fills the capture
  flow with the spot's key, so you can immediately re-trace it from
  scratch. This is how every refinement happened — open debug mode,
  click the hotspot you want to improve, hit Update, re-capture with
  the cleaner outline, paste the new polygon over the old one in
  the source.
- **Delete** hides the spot for the session (the actual entry in the
  `spots[]` array still needs to be removed from code). Useful for
  visually verifying "what would this scene look like without that
  hotspot."

**6. The session-deleted tracking.** Spots deleted in debug mode go
into a `deletedSpotKeys` set that the `visibleSpots()` computed signal
filters against. The actual readonly `spots[]` array is never mutated
— the deletions are session-only, which means you can experiment
freely without worrying about losing the source-of-truth data.

The full feature lives in `landing.ts` (the `captureState` /
`capturePoints` signals, the `startCapture` / `beginCapturing` /
`stopCapture` flow) and `landing.html` (the `@if (debug())` block
with the capture panel, edit panel, live preview SVG, and numbered
markers). It's tucked away behind a query parameter — production
visitors will never see it — but for me it's been one of the most
important pieces of code in the entire project.

A representative session, after I'd already shipped the site:

> *Robb: "key: notification-area, points: 4 [polygon coordinates] —
> that is the notification polygon and the proper skewing of the
> image — make it so."*

The coordinates came straight from the debug panel. The tool produced
them; my job was just to trace the right shape. Twenty seconds of
debug-mode work replaced an hour of eyeballing and reverse-engineering
CSS values.

It probably saved me twenty hours over the project. The hotspot
system as it exists today simply wouldn't have been buildable without
it.

### The Outline Glow

Hover over any hotspot and a warm brass-colored outline traces the
object's exact shape with a soft outer glow. Getting that right took
longer than it should have. The trick was that the outline cannot be a
child of the hotspot button — the button has `clip-path` applied, and
anything inside it gets clipped too, which means the outer glow would
be clipped right at the polygon boundary. The glow has to live
*outside* the clip-path.

The solution was a sibling structure: every polygon hotspot has a
matching SVG element rendered as a sibling, not a child. Both share the
same bounding box and the same polygon coordinates. The button receives
clicks; the SVG draws the stroke and glow. On hover, the SVG fades up.

This is the kind of thing that takes ten minutes to design correctly
and forty minutes if you guess.

---

## Time of Day

Once the four scene variants existed, the question was how to switch
between them. I wanted the site to automatically reflect the visitor's
local time — if you visit at 6 PM, you see the evening scene. If you
visit at 11 PM, you see the night scene.

The rules:

- 05:00–10:00 → morning
- 10:00–17:00 → afternoon
- 17:00–21:00 → evening
- 21:00–05:00 → night

This part was easy. A `signal<TimeOfDay>` initialized from
`new Date().getHours()`, and a `setInterval` that re-checks every 60
seconds so a long session crosses the boundary cleanly.

(Those fixed hours are gone now. The scene follows San Diego, where the
desk is, whoever is looking and from wherever, and the four scenes hang on
the real sun there: the site works out San Diego's sunrise and sunset for
the day, so in late December it is dark by 5:30 PM, and in June the evening
lasts until after 8:30.)

But I also wanted the visitor to be able to *preview* the other times.
The keyboard was a hotspot that opened a time-of-day picker overlay.
Click Morning, Afternoon, Evening,
or Night, and the scene swaps. (Today a Scene button in the corner of every view
opens it, and it has three rows,
weather, time of day, and season, and your picks stay until you choose
"Back to live." More on that in The Weather and The Seasons.) On mobile, where the picker overlay doesn't fit
ergonomically, tapping the strip cycles through the four variants.

### The Crossfade

A naive scene swap would just change the `src` of the desk `<img>`. But
the browser would blink-cut to the new image: hard, ugly, instantly
breaks the spell. I wanted a soft crossfade.

The solution was two stacked `<img>` elements, both absolutely
positioned. The active one is at opacity 1; the inactive one preloads
the next scene's PNG. When the new image's `(load)` event fires, the
inactive slot becomes active — opacity 1 — and the previously-active
slot fades to 0. The CSS transition handles the visual blend.

This sounds simple. It hid a subtle bug.

### The Bug Where the Desk Disappeared

When you click on an object on the desk, the site navigates to a content
page (Resume, Novels, whatever). Angular destroys the Landing component.
When you click the home link to return to the desk, it remounts.

After this round-trip, sometimes the desk wouldn't show up. The scene
area would be black, the dynamic elements (birds, notification, coffee
steam) would be rendering on top of nothing, and the actual desk PNG
would be invisible.

The cause was the inactive slot's seed image. To avoid having to
special-case the very first load, I'd seeded the inactive slot with a
1×1 transparent GIF data URL. The browser loads that data URL instantly
— it fires `(load)` the moment the element mounts. The `onSlotLoad`
handler dutifully promoted that slot to active, hiding the real desk
image that was still loading in the other slot.

The fix was a guard: only promote a slot to active if its current `src`
actually matches the target `sceneSrc()`. The blank GIF doesn't match,
so it doesn't steal active.

I spent the better part of an evening on this. The symptom — the desk
sometimes goes black on return — was annoyingly intermittent and only
happened on the return trip, never on the first load. Once I understood
what was happening I felt foolish, but that's how it always goes.

### A clock, not four buttons

Four scenes meant four moments. At 4:59 in the afternoon the desk looked
exactly as it did at noon, and one minute later it was sunset. I wanted the
day to actually pass.

So the time of day stopped being one of four names and became a point on a
24-hour clock. The Time row in the scene picker is now a slider from 00:00 to
24:00. Each photograph still owns its stretch of the day, and at the *middle*
of its stretch it is shown exactly as it is. Slide away from the middle and
the light across the whole view is turned toward the neighbouring scene: late
afternoon warms and dims toward sunset, early evening is still a little
bright. Cross a boundary and you land on a lighter or darker version of the
next scene, not its plain photo, and the dissolve carries what is left.

The amounts are measured, not guessed. For every pair of neighbours a script
works out the average colour of the view through the glass and of the room,
and each scene is turned half-way toward the other, so the two meet in the
middle. The window and the room are graded separately, and the monitor's
screen is left alone, because it makes its own light.

The same thing happens with no slider touched: as the real day goes on, the
desk slowly drifts from one scene's light toward the next.

### Whose clock?

The first version followed the visitor's own clock. Once the weather was San
Diego's, that stopped making sense: a visitor in London at noon got a sunny
mid-day desk under San Diego's 4 AM weather. I asked whether the clock on the
monitor should stay local, and answered my own question:

> Robb: "let's make it my time. it's my office. my desk!"

So everything follows San Diego now: the scene, its light, the weather, and
the little clock on the monitor's chin. The picker's header says so, with the
current San Diego time and conditions.

### One dissolve

The slider made scene changes something you do on purpose, over and over, and
that exposed every seam in them. The desk is a stack of layers, and several
hold their own picture of the scene: the sky, the ocean on the right, the surf
on the left, the palms. When the scene changed, each of those changed on its
own schedule. For a fraction of a second the sky, the strip of low sky beneath
it and the water were three different blends of old and new. I saw bands along
the horizon, a block on the bay, a line down the right window. I reported
them. Many times.

Claude kept fixing what its test browser showed, and I kept seeing flashes
anyway. Two things were hiding the problem. Its screenshots were too slow to
catch the first fifth of a second, and its browser drew in software while mine
drew with the graphics card, which decodes a mask image the first time it is
painted. A layer whose mask changed with the time of day simply was not there
for a few frames. A video on a slowed-down, graphics-card browser finally
showed what I was seeing.

The fix has two steps. First, *prepare*: when a new time is chosen, every
layer loads and decodes the coming scene out of sight, and nothing on screen
changes until all of them say they are ready. Then, *one dissolve*: a single
clock drives the scene, the sky, the water, the surf, the palms and the hour's
light, frame by frame, so every layer is the same blend in every frame. A slow
machine gets a later dissolve, not a broken one. And no mask is allowed to
change during a scene change at all.

Somewhere in the middle of that I wrote down the rule the whole desk has to
answer to:

> Robb: "The scenes, imagery, animation, experience should ALWAYS look and
> feel REAL!"

---

## The Rolling Waves

This is the one that nearly broke me. It took an entire session of
back-and-forth — false starts, a couple of genuinely frustrated messages
from me, and a detour through a previous session's memory — before it
finally clicked. It might be my favorite thing on the whole desk.

The brief was simple to say and brutal to build: the beach in the window
should have *rolling waves*. Surf that washes up the sand, crashes,
recedes, and dissolves — continuously, the way real surf never stops.

### Everything CSS could do, and why none of it worked

I started where any web developer would: CSS. I had a polygon for the wave
(captured in debug mode, naturally) and a polygon for the beach. Surely I
could animate one into the other.

I tried morphing a `clip-path` from the resting wave to a washed-up wave. I
tried `scaleX` from the shoreline edge. I tried sampling the scene a little
seaward so the wave region showed the painted foam. I tried a feathered SVG
mask for the foam edge, then a `filter: blur()` when that looked wrong. Each
one I pushed to the dev server, looked at, and rejected. "It looks like
you're moving the whole image." "That's the wrong approach." "You're
feathering too early." At one point, in frustration, I told it plainly it
wasn't getting this.

The thing neither of us wanted to admit for an hour: **the effect is
physically a per-pixel mesh warp** — the surf texture being dragged up the
sand and stretched — and CSS cannot do that. `clip-path`, `transform`, and
masks can translate, scale, rotate, and reveal. They cannot warp an image
like taffy. Every CSS attempt was a different way of approximating something
that has no CSS primitive.

### The session that had already solved it

Then I remembered something. Weeks earlier, in a session titled "Add subtle
animation to palm trees background," we'd gotten *close* to a wave before
abandoning it. That session had been compacted — its details summarized and
the raw history mostly gone — but the summary survived. We went back and
read it.

There it was: the approach that had worked before getting reverted. Not CSS
at all. **Bake the warp into an animated WebP, offline, with Python.**

### The warp

The generator (`artifacts/make-beach-wave.py`) is a few dozen lines of NumPy
and PIL. It loads the desk scene, crops the beach region, and for each frame
computes a displacement field: control points on the wave's leading edge
move from their resting positions toward the shore, and every pixel is
sampled from a source location pulled along by those points, weighted by
distance. It's an inverse-distance (Shepard) warp — the surf physically
drags up the sand.

Three things made it read as real water:

- **The warp is localized.** The first version used a long-tailed weighting
  that dragged the entire bay — the ocean, the coastline, everything
  smeared. I switched to a gaussian falloff with a zero-displacement
  baseline so only the surf band deforms and the deep water stays still.
- **The trees are punched out.** A vegetation mask (green-ish or dark
  pixels) is subtracted from the wave's transparency, so the palms along the
  shoreline show through and the surf passes *behind* them — no z-index
  trick, it's baked into the alpha.
- **The foam is a feather, not a color.** An early version drew a white foam
  edge; it looked fine at midday and wrong at night, where white doesn't
  belong. The fix was to feather the leading edge to *transparency* instead
  — revealing the scene beneath, so it blends in every time-of-day variant.

### The negotiation

Then came the part that always comes: describing, in words, the difference
between almost-right and right.

> Robb: "2-6 left and slightly up. 7-10 left. 11-14 left and slightly down.
> 15-17 down."
>
> *The leading edge fans out perpendicular to the curved shore — captured as
> direction groups, point by point.*
>
> Robb: "it's choppy on the fade in/out."
>
> *Choppiness is frame rate, not frame count. Spread the fade across the
> whole motion with smoothstep curves.*
>
> Robb: "the speed needs to be cut in half."
>
> *Double the frame count, not the per-frame duration — otherwise you just
> get a slower slideshow.*
>
> Robb: "the end is way too deformed. is this bad warping?"
>
> *Yes. Localize the warp.*

### Rolling, not washing

A single wave washing in and out is a loop with a dead beat — the moment
it's fully receded, before the next one starts. Real surf never has that
gap. The final move was to composite *two* wave instances, half a cycle
apart: as one recedes and dissolves, the other forms and advances, the two
crossing at the midway point — the outgoing one fully gone, the incoming one
fully formed and drawn on top. Because the instances are identical and
offset by exactly half a period, the whole thing repeats every half-cycle,
which let me bake half as many frames for the same motion.

Two final touches: the incoming wave starts *moving* the instant it begins
fading in (linear motion, not eased — easing made it linger), and the
cross-fade uses smoothstep so it never stutters.

When it finally rolled — two waves chasing each other up the sand, behind
the palms, foam dissolving into the beach, in the right light for the time
of day — I sat back and just watched it loop. It got it. Some things are
worth the fight.

The four baked loops (one per time of day) were about a megabyte each, so
they were served from Azure Blob storage rather than bundled into the site —
the same place the video files live.

### The wave that didn't make it

Months later I went back for more. Behind the surf there's a second wave
line painted into the bay, a dark ridge of swell that never moves. I wanted
it in the animation too: crest white, fold down into the blue, and drift
toward the shore in step with the front waves, fizzling out halfway as they
recede, then quietly reform in its original spot as the new set comes in.

We spent an evening on it. It only addressed the middle of the wave. Then it
just dropped off instead of spreading toward the shore. Then it ran too fast
and out of sync. Then, after one rewrite, it was a constant white curve that
sat there until the loop restarted, which was worse than what we'd had
before, and I said so in words I won't repeat here. I drew a yellow line on
a screenshot to show the curve I wanted, explained that the ends should move
a quarter as far as the middle, then changed my mind about the left end.

Around midnight I gave up on it:

> Robb: "let's just hide the back wave completely. this is not working out
> like i wanted. i was hoping to show a multi-tiered wave animation but it's
> not working"

What shipped instead was the opposite of an animation. Those painted swell
lines were static, and next to two rolling waves a static wave looks wrong.
So they're washed out and blended into the water around them in the day
scenes. Sometimes the fix is to take something away.

### The second time it didn't make it

In December I tried again. If the ocean on the right could have several
waves coming in, surely the cove on the left could. We spent an evening
drawing them: first copies of the existing foam, then waves made from a
formula. I called the results three arcs moving together, hard-shaped lines,
and an object being dragged across the screen.

Then we tried pictures instead: new images of the cove in calm and in wind,
with their lines of surf carried in toward the beach. The calm one was
nearly there. The windy one turned into stripes.

So the original loop came back, the one I sat and watched in June, with a
note explaining why each attempt failed, so that next time we'd at least
fail at something new.

### The third time

The third try started in another room. By the end of December the apartment
had a balcony and a bedroom, and both look out over the same bay. This time
I looked at the waves the way I'd look at the real thing, and said what was
wrong with them one screenshot at a time. The far end ran straight on where
the beach bends away. It moved too fast. A dark shadow ran ahead of it. It
came to a point. And it was too big:

> Robb: "i don't want some thin line or anything, just think about how far
> it is, the buildings in that area. we need to size the wave appropriately"

That turned out to be the answer. The houses on the far shore are about
fourteen pixels tall, so a wave beside them can only be a few pixels deep.
Things that far away also move slowly. And every wave takes the shape of the
beach it is heading for, so instead of drawing curves, Claude traced the
shoreline and moved that line out into the water.

Then I looked back at the desk:

> Robb: "you did such an amazing job on the balcony and bedroom waves. why
> can't we do that for the office?"

It was the same bay, so the same waves fit. The baked loop from June is
retired, along with its four megabytes. Now there is one sea outside every
window: a wave that breaks in the office is breaking at the same moment on
the balcony and in the bedroom, and wind and storms make all of them
rougher. I told Claude to ship it in words I mostly won't repeat here. One
of them was "finally."

---

## The Open Ocean

The cove on the left had waves. The rest of the Pacific, filling the middle
and right windows, was a photograph. Once the palms were moving properly,
the still water behind them looked frozen.

I gave this one a single rule: it had to look natural or not ship.

### Only the photo moves

Nothing in the water is drawn from scratch. A small shader takes the photo's
own water and lets it drift toward the shore. Two copies travel half a cycle
apart and fade into one another, so there's never a jump, and the hand-over
happens at different moments in different places, so there's never a pulse.
It's the trick behind those photographs where only one thing moves.

The first version drifted *along* the lines of swell. It was perfectly
smooth and you couldn't see that anything was moving. The water runs right
to left, toward the beach, and I had to correct that direction twice.

### The surf

Drifting alone was too subtle. I wanted the white line to crash on the shore
and fade. So swells now run in one behind another, and near the beach each
one turns to white water that is eaten away behind the front until it
dissolves.

That exposed the foam already in the photograph. It sat on the beach and
never left, while new foam came and went on top of it. A second version of
the water was made with that painted foam filled in, blue all the way to the
sand, and the shader fades between the two in time with each wave. The white
line washes up, thins to blue, and builds again.

### Edges

The water has to run right up to every trunk, frond and window post without
touching them. For three rounds I sent screenshots of white patches that
never faded, dead strips beside a palm, and pale outlines around the trees
on the beach. Each fix for one edge broke another. What finally worked was
throwing away all the special cases and having *one* soft cut-out decide
what is water and what isn't, for every layer that touches it.

### Rough weather

In wind and in storms the sea gets up: deeper bands of white, whitecaps
further out, and now and then the wind tears the top off a wave and throws
it toward the shore.

That last one started with a mistake. I pointed at a soft plume over the
dark water and said I liked the spray. It was the steam from the coffee mug.
But I did like it, so now there is real spray. It starts only where a
whitecap already is: after drawing each frame the ocean looks at its own
picture, finds the whitest water, and throws the spray from there.

---

## The Palm Breeze

The palm trees in the window needed to move. Not much — just the suggestion
of a breeze through the fronds. A completely static scene reads as a
photograph; the smallest, slowest motion is what makes it read as a *place*.

### The wrong tool first

The obvious approach for rustling fronds is an SVG turbulence filter —
`feTurbulence` and `feDisplacementMap`, animated. I tried it. It looked
plausible in isolation and stuttered badly in practice.

The reason is the single most useful thing I learned in this whole project:
**animated SVG filters re-rasterize on the main thread.** Every frame, the
browser recomputes the filter on the CPU. And the main thread is already
busy — the monitor's fake typewriter ticks out a character every 65
milliseconds. The two fought each other, and the fronds jittered.

### The compositor approach

The fix was to get the animation off the main thread and onto the GPU
compositor, where `transform` animations run. So each palm crown became a
copy of the scene image, clipped to that crown's silhouette, gently
*rotated* back and forth:

- One `<div>` per crown, its background the full scene image sized to the
  scene width (`background-size: 100cqw`), then shifted by the crown's
  bounding-box offset so the palm sits pixel-aligned over the static scene
  beneath it.
- A `palm-sway` keyframe that rocks the layer between a slight left lean and
  a slight right lean — `rotate(-sway)` to `rotate(+sway)`, `ease-in-out`,
  `alternate` — so it decelerates at each end the way a frond settles before
  the breeze pushes it back.
- `transform-origin` at the trunk base, so the crown pivots where it's
  actually anchored and the frond tips travel the most.

Because `clip-path` and `transform` both run on the compositor, the crowns
stay perfectly smooth even while the typewriter is hammering the main
thread. That was the whole point.

### Five crowns, all slightly different

There are five palm layers. Each gets its own sway amplitude (between 1.6
and 2.4 degrees), its own duration (5.6 to 7.2 seconds), and its own
negative animation-delay, so no two palms rock in sync. A formation of
identical, synchronized palms would feel as wrong as synchronized birds —
the eye catches the repetition even when it can't name it.

### The feathered edge

The first version clipped each crown with a hard `clip-path`, and the moving
copy ended on a visible one-pixel seam against the static scene. The fix was
to swap the hard clip for a *feathered mask*: the crown polygon, filled
white and blurred, so the layer's alpha falls off softly at the edges and
the swaying copy blends into the scene instead of cutting against it. The
blur is split per-axis so the feather stays an even few pixels even on the
tall, narrow palms.

### The palm split by the window

One palm is bisected by the window's center mullion. Clipped as a single
shape, half of it would sit on the wrong side of the frame divider. So it's
split into two fragments — left of the mullion and right of it — that share
one *absolute* pivot point (the real trunk base) and identical timing, so
the two halves rock as one rigid crown across the seam. Getting the shared
pivot expressed correctly in each fragment's own coordinate box took a few
tries.

Under `prefers-reduced-motion`, the palms simply stand still. (They used to
be dropped entirely, back when the scene underneath still had its own palms.)

### Ghosts in the crowns

The swaying crowns had a secret that only showed once the weather work
started making me stare at the window for hours. Each moving crown is a
copy laid over the scene image, and the scene image underneath *still has
the original crown painted in it*. When a palm swung far left, its real
leaves were still sitting there on the right, a frozen ghost beside the
moving tree.

The fix is a clean plate: a crop of the scene with the four tall crowns
painted out, laid between the scene and the swaying copies. A Python script
builds it per time of day. It erases every palm pixel inside each crown,
plus the photo's soft halo, then fills the holes from the nearest clean sky
in the same row.

The first version of the fill reached too far and went looking for "sky" in
the evening clouds:

> Robb: "that last image has you splitting the clouds in the distance!!!!"

So the halo is only erased within four pixels of a real frond, the fill
only borrows from clean pixels within 40, and it never samples a trunk,
another palm, or the glowing monitor. Earlier versions did, and smeared
them across the sky.

The palm split by the mullion was the stubborn one. When it swayed left,
the right half's leaves didn't follow, leaving a gap at the frame. When I
patched that, the frame above it distorted. When I fixed that, a bright
sliver opened on the other side. In the end both halves got their own
textures that run *under* the mullion, with the real fronds on either side
stretched smoothly across the gap, and a static copy of the whole mullion,
highlight and all, is painted on top of everything that moves. Nothing that
sways can ever drag the frame along with it now.

In the middle of all that, one of the rewrites quietly dropped the
Christmas lights wound up the trunks. I noticed. Loudly.

### Baked in

The clean plate turned out to be one layer too many. It was a still picture
laid over a still picture, and every time the scene changed it had to change
in perfect step with the photo beneath it. When it did not, its outline
showed: a rectangle on the water, a thin line down its right edge.

> Robb: "any masking that can be added to the background scene image, just
> bake it in! animation should be on top of the background scene"

So the plate went into the background itself. The served scene no longer has
the tall palms' crowns or trunks in it at all; they are drawn, always, by the
swaying layers, which take their texture from a second copy of the scene that
still has its palms. One less layer, and nothing left to fall out of step.

### Not one piece

For months each crown rocked as a single cut-out. Once I noticed that, I
couldn't stop noticing it:

> Robb: "i don't want the entire palm to move as one"

So each crown is now a fan of branches, six to ten to a layer, every one
rocking around the heart of the palm on its own period, with a second,
quicker flutter on top. The first try cut the crown into hard-edged wedges,
and light showed through every gap when two of them parted. Now they overlap
generously and the edge on top is feathered. The second try moved in bursts
and read as twitching. *Independent* turned out not to mean *erratic*. Each
branch is a plain, slow, smooth sway. There are just a lot of them, and no
two agree.

The trunks bend too. Each of the three tall ones is a stack of nine short
pieces, nearly still at the ground and leaning more toward the top, with the
crown riding on the tip. In December the trunks hold still, because the
Christmas lights wound around them don't bend.

### Gusts

In wind and in a storm the palms move together, the way one gust passes
through a row of trees, each a beat behind the one upwind of it. Then I
asked for bursts of wind that really blow them, and got palms that slammed
over in under a second. That was violent, and it was wrong:

> Robb: "should not suddenly go right then left... a slow bounce back...
> we're a few hundred yards away, so there's this slowness about them. not
> slow motion, just real"

A gust now takes about two and a half seconds to push a palm over, holds it
there, and lets it spring back slowly, a little past upright. Three of them,
of uneven strength, come around every half minute.

### The same tree in every weather

Late in December I noticed that the palms had fuller crowns in a storm than
on a clear day. It was an accident of layering: the storm happened to leave
a second copy of each crown showing, and every other weather was using a
harder cut-out that chopped off the feathery tips.

> Robb: "it should be the same in all, they just move more in wind and
> storm"

The crowns were cut again from the original photographs, with soft edges and
no sky in them, and every weather uses the same ones. The palm behind the
window post finally got an honest right half as well. There is nothing in
the photo behind that post, so we had been stretching the nearest leaves
across the gap, and in a strong gust you could see the smear. It now borrows
the right half of the palm next to it, which is whole and nearly the same
size.

---

## The Birds

This is the longest story in the project. I want to tell it properly.

### Pass 1: One Bird, Lots of Glitches

The original brief: birds should occasionally fly across the sky behind
the desk, right to left. I found an animated GIF of a stylized
silhouetted bird with wings flapping and dropped it on the scene. It
worked, in the sense that it appeared and translated across.

It looked terrible.

Problem one: the GIF had a solid white background. The first attempt to
chroma-key it out left awful fringing around the wing edges.

Problem two: the GIF had a watermark in the corner — a tiny
illegible artist credit. I tried to crop it out, but the wing tips
extended into the cropped region and got chopped on every frame.

Problem three: the wing animation looped, and the loop point was
visible — at the seam, the wings jolted backwards for a single frame
because the last frame and the first frame weren't perfectly aligned.

### Pass 2: The Python Pipeline

Each of those problems wanted a different tool, so I built a Python
pipeline using PIL and NumPy:

1. **Background removal via edge flood-fill.** For each frame, start a
   flood-fill from the canvas edges using the white background color.
   Anything reachable from an edge gets made transparent. Anything
   unreachable — the bird, surrounded by transparent — survives. This
   correctly handled the wing tips that the chroma-key was eating.

2. **Largest-connected-component extraction.** After flood-fill, the
   watermark was still there as an isolated pixel cluster. Take the
   largest connected component of remaining opaque pixels and discard
   everything else. The bird is one connected shape; the watermark is
   a separate one. Bye, watermark.

3. **Color normalization.** Any remaining white or pale-gray pixels
   along the wing edges got darkened to a uniform `#a9a9a9`. This
   eliminated the residual halo and gave the bird a consistent
   silhouette across all 14 frames.

4. **Frame ordering for the loop seam.** The original GIF's frame order
   was the source of the wing-jolt. By rotating the frame list so the
   last frame leads cleanly into the first, the seam disappeared. The
   wings now beat in a continuous loop.

The output was an animated WebP at ~90 KB, transparent background, no
watermark, no glitch. This took me two evenings.

### Pass 3: Companions

One bird looked lonely. I wanted a small formation — two or three birds
flying together, but not so close that they read as a single shape.

I generated `bird2.webp` and `bird3.webp` from the same source frames,
but with the frame list rotated by 3 and by 7 positions respectively.
That meant when the leader's wings were down, the first companion's
were mid-flap and the second companion's were up. Total wing
desynchronization across the formation. From the viewer's perspective,
the birds look like individual creatures, not three copies of one.

This is the kind of detail nobody will consciously notice. But if it
were *missing* — if all three birds beat their wings in perfect sync —
people would feel that it looked wrong without being able to articulate
why.

### Pass 4: Position Randomization

Now the formation always started in the same spot on the right edge of
the scene and flew the same path. After three or four flights you
noticed the repetition.

The fix was per-flight randomization. For each bird that's about to
fly, generate a random start position within `x ∈ [101, 110]cqw`
(off-screen right, in container-query units so the math scales with
the scene size) and `y ∈ [30, 40]cqh` (the upper third of the sky).
Enforce a minimum vertical separation of `2.5cqh` between any two
birds so they don't visually overlap.

CSS keyframes can't read JavaScript variables directly, but they *can*
read CSS custom properties. So the component sets `--start-x` and
`--start-y` as inline styles on each bird element. The keyframe
`from`-clause reads `var(--start-x)` / `var(--start-y)`. New
randomization per flight, no recompile, no animation restart trickery.

### Pass 5: Production Cadence

The final tuning: how often do the birds fly, and how many?

- **First flight (page load):** all three birds, full formation.
- **Subsequent flights (30–120 second random delay):** a random subset
  of 1, 2, or 3 birds, each with a randomized non-overlapping start
  position.

The asymmetry is deliberate. The first flight establishes that birds
are part of this world. Subsequent flights are surprises — sometimes a
lone straggler, sometimes a pair, occasionally another full formation.

### Pass 6: The Visible-Sky Clip Mask

The birds fly across the *entire* width of the scene. But the sky
isn't a continuous strip — the monitor, the curtain, the palm tree
trunks, and the window frames all block parts of it. A bird that
floated *through* the monitor would look like a hallucination.

The solution was an SVG `<clipPath>` with five disjoint polygons —
one for each visible piece of exterior sky. The bird-flight `<div>`
applies `clip-path: url(#bird-flight-mask)` so the birds get clipped
to those polygons. When a bird's path crosses behind the monitor, it
naturally disappears at the monitor's edge and reappears on the other
side. No bird logic involved; the clip-path handles it.

I captured those five polygons by hand in the debug mode polygon-capture
tool. Each one took a careful trace of one piece of visible sky.

### Pass 7: Persistence Across Navigation

The Landing component is destroyed when you navigate to a content page.
The birds — mid-flight, just animation — would restart from the right
edge when you came back. That broke the illusion.

I built a service (`DeskStateService`, `providedIn: 'root'`) that
outlives the component. It records `flightStartedAt` (wall-clock
timestamp when the current flight began) and `nextFlightAt` (wall-clock
timestamp when the next flight is scheduled).

On component remount, the constructor reads those values. If a flight
is in progress, the new bird elements receive a negative
`animation-delay` equal to the elapsed time — CSS picks up the
animation at exactly the position the bird was at when you left. If
the inter-flight wait is in progress, the next flight is scheduled for
the remaining time, not restarted from scratch.

The result is that you can click into the Resume page, read for ten
seconds, click back to the desk, and the birds are exactly where they
would have been if you'd never left.

---

## The Monitor

The monitor on the desk needed to feel alive. A static image would have
been fine, but a static image is *visibly* static, and that breaks the
trick.

I wanted it to look like a real coding session was happening — VS
Code-style, with a file tree on the left, a chat pane on the right,
the orange-bordered Claude Code input box at the bottom, code
streaming in via a typewriter effect.

### The VS Code Lookalike

The monitor overlay is a `<div class="monitor-code">` clipped to the
exact polygon of the monitor screen. Inside it: a sidebar with a fake
file tree, a tabbed main pane with a chat area, and the input box.
Everything is styled to evoke VS Code — the activity bar gray, the
sidebar slightly darker than the main pane, the orange border on the
input box that Claude Code uses to call out the prompt area.

The whole thing is blurred by 1.6 pixels via CSS `filter: blur()`. You
can read the *structure* — these are file rows, this is a chat
session, this is an input box — but you can't read the specific text.
The blur sells the realism: a real monitor at that resolution wouldn't
be pin-sharp.

### The Typewriter

A `<pre>` element inside the chat area receives one character per 65
milliseconds. The character source is a hardcoded string — a fake
Claude Code session showing me asking for a steam animation, getting
it built, deploying, asking for it to be "billowier," and so on. The
loop point at the end of the string is engineered so that when the
cursor wraps to position 0, the seam reads as a fresh user prompt.

The buffer is trimmed to the last 3000 characters so the `<pre>`
doesn't grow without bound. A bottom-anchored flex layout in the chat
pane auto-scrolls older content off the top — newest line is always
visible at the bottom.

A small CSS blink animation provides the cursor at the end.

### State Persistence Again

When you navigate away and come back, the typewriter doesn't restart
from the beginning. The same service that handles the birds also
records `codeBuffer` (the current rendered string) and `codeCursor`
(the next character to type). On remount, the component reads these
values and resumes mid-stream.

This is the kind of detail that nobody will notice consciously. But if
you navigated to Resume, came back, and the typewriter was empty
again? You'd feel that it had reset. You wouldn't know *why* it felt
fake, but you'd feel it.

### The Security Pass

The monitor text references file paths from this repo (`landing.html`,
`styles.scss`, the deploy script). None of that is sensitive — those
filenames are public, the deployment process is documented in the
project's own CLAUDE.md, and nothing in the text is a credential or
secret.

But you could drag-select from outside the monitor through it and
copy the text via keyboard. I didn't love that. So `.monitor-code`
got `user-select: none` (plus the `-webkit-` prefix). The text is now
decorative-only: you can see it, you can't select it, you can't copy
it, you can't right-click it.

---

## The Terminal

By December the desk had birds, planes, waves, steam, and swaying trees,
and I asked Claude the question I'd been circling for a while: *what else
can we do to make this site unique, interactive, fun?*

It came back with a long list. Fireworks over the ocean. A plane towing a
banner. Live weather. A seagull on the windowsill. A shooting star. Dust in
the afternoon sunbeam. I saved the whole thing to `artifacts/ideas.md` and
started working down it. Not everything survived. Dust drifting through
the light and glints of sun on the water both got built and both got cut
within minutes:

> Robb: "same with the dust. it looks fake."
>
> Robb: "nope! dust and glints are out!"

The first idea that stuck was the most on-brand one: the monitor already
shows a fake Claude Code session, so make it *real enough to type into*.

### The desk terminal

Click the Claude Code input box at the bottom of the monitor, or just
start typing anywhere on the desk, and a terminal zooms out of the screen.
The first keys you pressed are already in the prompt, so it feels like the
desk was listening.

It's canned, not a shell. `help` lists what it knows. `ls` shows the site's
sections as files. `cat resume.txt` prints a short resume, and
`cat the-desk.md` points you to this story. `open` or
`cd` with a section name takes you there. `whoami`, `neofetch`, and
`git log` do what you'd hope. `radio` toggles the music, `time night`
changes the scene, `rocket` launches the game. And `sudo make coffee`,
`vim`, and a few others have answers I'll let you find. Tab completion and
command history work the way your fingers expect.

Two small details mattered more than they look. Output stays pinned to the
bottom using `afterRenderEffect`, because scrolling in a microtask fired
before the new lines had rendered and always landed one line short. And
the analytics record only the *name* of a command, or `unknown`. Whatever a
visitor actually types never leaves the browser.

---

## Coffee Steam

The coffee mug sits on the right side of the desk, near the stacked books.
The mug image already had a faint suggestion of warmth, but I wanted
visible steam rising from it.

Eight `<span class="puff">` elements, absolutely positioned above the
mug. Each one has the same animation — a `puff-rise` keyframe that
translates upward, scales horizontally outward (the "billow"), and
fades to zero opacity. Each `<span>` has a different negative
`animation-delay` so they're spread across one full animation cycle.
The result is a continuous column of steam: at any moment, a puff is
forming, several are rising at various heights, and one is fading out
at the top.

The first version's puffs went straight up like a thin chimney. I
asked: *can it look billowier?* The answer was to increase the
`scale-X` growth in the keyframe and add a small horizontal drift to
each puff. The column now genuinely billows outward as it rises —
each puff bulges sideways before fading. Much more like real steam.

`pointer-events: none` on the steam container is critical. Without
it, the steam would block clicks on the underlying mug hotspot.

---

## The Phone

This is the second-longest story in the project, and it's mostly an
image-processing one.

The desk has an iPhone on it. The phone has a screen. Periodically, a
notification slides in across the top of the screen — a fake "New
Message" banner. The challenge was making that banner look like it was
*on* the phone, not floating above it.

The phone in the desk render is slightly tilted. The screen is a
parallelogram, not a rectangle. A flat rectangular notification image
placed on top of it would look like a sticker.

### Pass 1: Perspective Warp

I authored a notification image at 520×130 pixels — a flat banner with
the iOS green-bubble look. Then a Python script using PIL's perspective
transform mapped the four corners of that flat image onto the four
corners of the screen's parallelogram. The result was a properly
foreshortened banner that looked like it was *on* the screen surface.

The first try had black corners where the warp pulled the image away
from the canvas edges. The black corners screamed "fake." Filling
them with a cream color from the banner background fixed that.

### Pass 2: The Dark-Pixel Disaster

Then I tried to make the corner-fill transparent instead of cream so
the screen would show through. That seemed like a more elegant
solution.

It was a disaster. The bicubic resampling at the boundary between
"cream-colored banner" and "fully transparent" averaged the two, which
meant the banner's interior near the edges picked up the transparency
as a gradient. The colors looked washed-out and ghostly. Worse: when
I tried to flood-fill out the dark border pixels, my flood-fill caught
*all* dark pixels — including the text and icon inside the banner. The
text turned cream-colored on a cream background. The notification was
illegible.

### Pass 3: Edge-Only Flood-Fill

The fix was a BFS flood-fill that *only* starts from the canvas edges.
Pixels reachable from an edge (the unwanted dark border) get replaced
with cream. Pixels surrounded by cream (the interior text and icon)
are unreachable from any edge and survive untouched. This is the same
technique I used for the bird-background removal. It worked here too.

### Pass 4: Rounded Corners

The first warped version had hard corners that didn't match the
phone's screen radius. I added a 14-pixel corner radius via an alpha
mask applied at the very end of the pipeline — after the warp, after
the flood-fill, after the color normalization. Rounded source corners,
rounded by way of a mask, transparent outside.

### Pass 5: Softening

The notification colors were *too* vivid against the phone screen — the
banner felt like it was bleeding through. I dropped brightness to
0.86, contrast to 0.82, and saturation to 0.70 using PIL's
`ImageEnhance` (RGB only, alpha channel preserved). The banner now
sits on the screen like a real notification, slightly muted but
clearly legible.

The whole notification pipeline is one Python script I keep at
`/tmp/warp_notification.py`. I tweaked it half a dozen times. Each
tweak meant re-running the script, copying the output into
`code/public/`, bumping a cache-buster query string in the HTML, and
checking on the page. The cache-buster query string is now at `?v=16`.
That number is, roughly, the number of times we got it wrong before
getting it right.

### The Notification Timer

The fake notification slides in at random intervals — first one 15-30
seconds after page load, then every 120-360 seconds thereafter. A
quiet message-arrival buzz plays when it appears (autoplay-blocked on
the very first fire if the user hasn't interacted with the page yet,
which is fine).

The timer's wall-clock target is persisted in the same DeskStateService
that handles birds and the typewriter. If you click into a content
page mid-countdown and come back, the notification timer doesn't
restart from the 15-30 second "first" delay — it picks up where it
left off.

### The phone that opens its own apps

For months the phone only ever received messages. Now, every twenty or
thirty seconds, it wakes up and shows you what I build. It opens Life Clock,
swipes to TALC, swipes to Catch Fire, the one I'm working on now, gives each
about nine seconds, and closes again.

The screenshots are flat, and the phone on the desk is not. The obvious tool
is a CSS 3D transform, and in Safari it lost its perspective. So the picture
is bent onto the screen by hand, drawn on a canvas a few rows at a time, and
cut to the exact outline of the screen. That way a swipe slides *along the
phone* instead of across the photograph.

The "New Message" banner keeps its own schedule and always lies on top,
because that is what a real phone would do.

---

## The Loading Veil

Here's a problem I didn't see coming.

When you navigate from a content page back to the desk, Angular
remounts the Landing component. The desk PNG is in cache, so it loads
fast — but not instantly. The dynamic elements (birds, monitor code
typewriter, notification image, coffee steam, hotspots) mount and
start animating immediately. For a brief moment — maybe 50ms,
sometimes more on a cold cache — you'd see those dynamic elements
animating against a *black background* before the desk PNG painted.

Birds flying through nothing. A blurred VS Code overlay floating in
void. It looked broken for that single beat.

The fix was a "veil" — an opaque `<div>` matching the page background
color, layered above all the dynamic content but below the inset-shadow
pseudo-element. The veil is visible while the desk image loads. Once
the *real* desk image fires its `(load)` event (gated on the loaded
slot's `src` actually matching `sceneSrc()`, to prevent the blank
data-URL seed from prematurely flipping it), the veil fades to opacity
0 over 600 milliseconds. Everything is revealed at once — the desk PNG
plus all the dynamic elements that have been quietly mounting
underneath.

The user-facing effect: you click "home," there's a brief dark hold,
then the whole scene fades in cleanly. No more flash of disconnected
dynamic elements against a black background.

This is one of those changes that takes thirty lines of code and
takes the perceived quality of the site from "polished" to "feels
like a real production."

---

## Keeping It Smooth

By the end of December the desk had an ocean, clouds, palms with separate
branches, rain, lightning, birds, planes, a boat, a dove and a phone that
opened its own apps. I asked the obvious question:

> Robb: "do we have too much animations on the screen now? is it slowing
> things down? can we improve the code/logic/functionality without
> changing the experience for the user?"

### Measure first

The answer was no, not too many, but some of them were wasting a great deal
of work. So before anything was changed, everything was measured, with each
layer switched off in turn to see what it cost.

The surprise was *where* the cost was. The palms' motion is handed to the
graphics card, which is why it's smooth. But every time any script asks the
browser for a frame, the browser goes over every running animation as well,
and there are well over a hundred on the palms alone. The sky, the ocean,
the surf and the rain were each asking for a frame on every refresh of the
screen, 120 times a second on my laptop. The sky only draws 15 times a
second. The surf, back then, had 12 pictures a second.

Now they share one clock. Each layer says when it next has something to
draw, and in between nobody asks for anything.

A few of the other finds were almost funny. The plane's two blinking lights,
a pair of dots, were making the browser redo the page on every refresh, all
night. The fireworks were running every night of the year, with no
fireworks. The black palms that appear for half a second of lightning were
being animated through the entire storm.

With those fixed, the browser's main thread does about half the work it did
in Chrome: from 32 percent of a processor core to 16 on a clear day, and
from 95 to 54 in the middle of a storm.

### The dove noticed

Every check said nothing looked different. Then I double-tapped the window:

> Robb: "the way it scurries away now looks different. weird. it use to
> look more natural"

The dove's wings are an animated picture running at about ninety frames a
second, and the browser moves a picture like that along in step with the
page. We had just slowed the page down. About a third of the wingbeats were
being skipped, unevenly, in a flight that lasts less than a second.

The first film of it showed no difference at all, because *filming* the page
made it run at full speed again. Counting the wing pictures instead of
watching them found it. The page now goes back to full speed whenever the
dove is in the air, and slows down when it lands.

### Safari

For most of this project the checking was done in Chrome. Then I opened the
desk in Safari. The dove sat in front of the books instead of behind them.
The fireworks dragged the whole scene down to a few frames a second. The
jumping spider was a blur.

None of those were mistakes, exactly. They were three things Safari does
differently: it ignores a certain kind of mask, it works out certain filters
on the processor instead of the graphics card, and it draws a small picture
once and then stretches it. Each needed its own way around. The spider, for
example, is now drawn at its full, terrible size and shrunk down to sit on
its web.

The last one was the strangest: a black box around the surf in the left
window. Safari's image decoder was handing back every frame of the waves
with the see-through parts filled in solid black. The test browser that
stands in for Safari couldn't show it, because it doesn't have that decoder
at all. The page now asks, once, whether the browser keeps the see-through
parts. If it didn't, the waves played as an ordinary moving picture, and
Safari showed that perfectly well. (Those waves have since been replaced,
and the workaround went with them.)

---

## The Three-Tier Color Palette

This was the most back-and-forth chapter of the whole project, and the
final result is the most invisible.

The content pages — Resume, Novels, Code, etc. — needed a typographic
palette that worked across all of them. Cream background, walnut text,
warm accents. I started with `--parchment` as the page background and
moved on.

Then I realized the title cards (the sticky page header that minimizes
on scroll) and the content cards (the individual novel covers, music
albums, etc.) were all the same parchment color as the page
background. There was no visual hierarchy. The cards blended into the
page.

What followed was a multi-day negotiation about exactly how dark each
shade should be.

> *Robb: "we need to lighten the colors for the background and the
> title cards on all the content pages."*
>
> Done. Brightened both.
>
> *Robb: "the title cards can be a little more darker - it's blending
> into the background too much"*
>
> Made them slightly darker.
>
> *Robb: "more! it doesn't look like it changed much"*
>
> Darker still.
>
> *Robb: "way too much! anything in between?"*
>
> Backed off to a midpoint.
>
> *Robb: "now let's separate the title cards from cards within the
> content area. they should be lighter than the title cards."*
>
> Three tiers now — page background, content cards, title cards.
>
> *Robb: "the cards on the pages should be half way between the title
> cards and the page background"*
>
> Computed a literal arithmetic midpoint between the two hex colors.
>
> *Robb: "the novel (content) card should be half way between the
> title and background colors. THEY ARE NOT! and this needs to be
> applied to ALL content pages"*
>
> Audited every section page and fixed the ones that were still using
> the old token.

The final palette, frozen as CSS variables in `styles.scss`:

| Token | Use | Hex |
| --- | --- | --- |
| `--parchment` | Page background (lightest) | `#f8efd8` |
| `--parchment-card` | Content cards inside a page (midpoint) | `#ece1c4` |
| `--parchment-soft` | Title cards + inactive pill buttons (darkest) | `#e0d3b0` |

The midpoint isn't aesthetic; it's *arithmetic*. Average each RGB
channel of the lightest and darkest tokens and you get the midpoint
exactly. The eye reads the hierarchy: darkest = sticky title, mid =
content card, lightest = page background. It's the kind of small thing
that makes the page feel composed.

I lost more hours on this color negotiation than on most of the
animation work. There's no algorithm for "is this dark enough yet."
You just have to look at it and decide. And then your collaborator
disagrees, and you adjust, and they disagree again. Eventually you
land somewhere that feels right to both of you.

---

## The Photo Gallery

The "Take a Break" coffee mug on the desk routes to a photo gallery —
Southern California coastline. The original gallery had a mix of
photos from various locations that didn't all fit the visual brief.

I asked for 25 photos of the SoCal coast, all in 3:2 landscape format
matching the viewer dimensions. Some of the existing photos (numbers
2, 4, 8, 11-15, 19) already fit; we kept those nine and replaced the
rest.

The new set was sourced from Unsplash — Laguna Beach, Malibu, the
cliffs in between. Each photo carries the photographer's name and
their Unsplash username for credit, with the gallery rendering links
to their profiles.

Curating the new sixteen photos took several rounds. The first
sub-agent dispatch I made for this came back with a 529 Overloaded
error from Anthropic's API. I dispatched it again. Same error. So I
just did it directly — parallel `WebFetch` calls to search Unsplash
for landscape coast photos, parallel `curl` downloads, manually
checking each for the right aspect ratio and visual fit. Sometimes
the tools fail and you do the work the slow way.

---

## The Things You Don't See

These are the touches that don't have stories of their own but
deserve mention.

- **Inset drop shadows** on the left and right edges of the scene
  falling *inward* toward the desk. Pseudo-element rather than a
  box-shadow on `.scene` itself because the scene image fills the
  container at full opacity and would paint over a plain inset
  shadow. Small detail, real depth.

- **The mobile-apps hotspot** is a four-sided polygon with rounded
  corners drawn as quadratic Beziers in SVG path notation, mimicking
  the corner radius of an iPhone. The other rectangular-ish hotspots
  use straight polygons because their objects have sharp corners.

- **The radio's audio toggle** plays nine Bach-style pieces I made with
  AI, shuffled for each visit, via a service that persists playback state
  to `sessionStorage`. Click the radio, music starts; navigate away,
  navigate back, music keeps playing. The radio face also has a soft
  brass-colored glow that pulses while the audio is playing, clipped to
  the captured parallelogram of the radio's face panel. Since almost
  nobody guessed the radio played anything, on your first visit it now
  pulses three times, lighting up and reading "ON," as a hint.

- **The picture frame** on the desk has a portrait of me, masked to the
  frame's actual skewed polygon shape. The portrait has time-of-day
  variants that subtly shift to match the scene lighting: slightly cooler
  in evening, much darker in night. It darkens with the room in a storm,
  and in October it isn't quite me.

- **Nothing on the desk can be selected.** I double-tapped the window to
  scare the dove and the browser selected it, so it flew off inside a blue
  box. Text selection, image dragging and the long-press menu are now off
  for the whole scene.

- **The sticky page header** on every content page uses a
  `min-height: calc(100dvh + 20rem)` rule on the SectionShell wrapper.
  Without it, short pages would oscillate between minimized and
  expanded as the header shrunk the document height, then expanded
  back, then shrunk again. There's also a global
  `* { overflow-anchor: none }` rule that prevents Chrome and Edge
  from stuttering the sticky header. Both rules look like nonsense
  out of context. Both are load-bearing.

- **The mobile fallback** swaps the whole desk scene for a tap-to-cycle
  scene strip and a vertical link list. The cinematic version doesn't
  work below 760px — the polygons depend on the wide aspect ratio.

- **The scene fade behavior** is asymmetric: there is no fade-IN when
  you arrive at the desk view. The scene shows hard. The fade-OUT
  happens only when you click an object to navigate away. The
  `.opening` class is added just before `router.navigateByUrl()`
  fires, and a CSS rule transitions the scene's opacity to 0 over
  the duration of the route change. Fade-in on every arrival would
  add latency without adding meaning; fade-out on departure
  punctuates the transition.

- **Old links still work.** Two sections were renamed so their URLs
  match their labels on the desk: `/web-apps` became `/code` and `/blog`
  became `/thoughts`. The old paths redirect, because they're in Google's
  index and in whatever anyone ever linked. Both pages also take deep
  links now, so a specific topic or essay part can be shared directly.

---

## The Rocket Game

There's a tiny spot on the desk surface — easy to miss, labeled
**GAME** — and it's the one hotspot that doesn't take you to a *page*.
Click it and the whole site gets out of the way: a playable arcade
game fills the frame. Steer a rocket along the bottom, blast greyscale
asteroids falling from the top, catch ammo capsules before they drop
past you, chase a high score. There's an X in the corner to come back
to the desk when you're done.

And it has a history.

### Three lives of one game

This game started years ago as a NativeScript/Angular mobile app.
Later I rewrote it from scratch in Flutter — the canonical version,
the one that runs on my phone, living in its own repository with its
own game loop, its own asteroid physics, its own ammo rules. What
you're playing here is the *third* incarnation: a faithful web port of
that Flutter game, rebuilt in TypeScript to run in the browser.

"Faithful" is the operative word. I didn't reimagine the game for the
web — I ported the Dart game controller almost line-for-line. Same
tunables, same fall speeds, same fragmentation math, same per-life
ammo-capsule cascade. Large asteroids are worth 10 points and shatter
into two mediums and a small; mediums are worth 50 and split into two
smalls; smalls are worth 100 and the hardest to hit. Two lives to
start, plus one every 10,000 points. Run out of ammo and you lose a
life and refill to 25. All of it carried straight across from the
Flutter source — the only thing I deliberately changed was bumping the
asteroid speeds up 25% so the web version plays a touch hotter.

### Canvas, not DOM

The rest of this site is DOM and CSS — clip-paths, transitions,
keyframes. The game is the one place that approach would fall apart.
Dozens of asteroids, lasers, explosion particles, and a hundred-plus
parallax stars, all moving every frame? You don't animate that with
CSS. You draw it.

So the play area is a single HTML5 `<canvas>` driven by a
`requestAnimationFrame` loop. Every frame: advance the asteroids, move
the lasers, run the collision checks, age the explosions, spawn
replacements, then repaint the whole scene from scratch. The rocket and
the asteroids are drawn as *vector shapes* — there are no sprite
images. The rocket is a handful of canvas paths in the same teal accent
the rest of the site uses; each asteroid is a twelve-vertex polygon
perturbed from a circle so every rock gets its own irregular
silhouette.

The HUD (lives and score), the ammo bar, and the on-screen control pad
stay as DOM — they're text and buttons, and they should be crisp and
tappable. So the screen is a hybrid: imperative canvas for the
fast-moving game world, declarative DOM for the chrome around it.

### The details that make a canvas game feel right

- **It renders at device-pixel resolution.** The canvas backing store
  is scaled by `devicePixelRatio`, so the vector rocket and asteroids
  stay sharp on a Retina display instead of going soft and blocky.
- **It survives a backgrounded tab.** `requestAnimationFrame` stops
  firing while a tab is hidden; when you return, the first frame's
  time-delta is the entire gap. Left alone, that one frame would
  fast-forward every asteroid clean off the screen. So the loop skips a
  single delta after the tab becomes visible again, and caps any one
  frame at 100 milliseconds. The Flutter version had the identical
  problem with its `Ticker` — and the identical fix.
- **Two control schemes.** On desktop you steer with the arrow keys and
  fire with the space bar. On touch, the on-screen pad mirrors the
  Flutter game's gestures exactly: tap a button to fire, hold it past a
  threshold to steer, double-tap to fire on the press. Keyboard and pad
  both feed the same movement flags the game loop reads.
- **High scores persist in `localStorage`.** The Flutter app used the
  device's shared-preferences store; the web port uses the browser's —
  top ten, sorted, surviving across visits.

Nobody needs an arcade game on a portfolio site. That's exactly why
it's there. It's the same game I've now built three times across three
platforms — because some things are worth keeping alive wherever you
happen to land.

---

## The Night Sky

The night scene was the stillest of the four, and it shouldn't have been.
Real night skies are the most alive thing you can look at through a window.

### Stars

The brief: stars where it makes sense (there are clouds), slightly brighter
higher in the sky and dimmer toward the horizon, subtle, twinkling the way
real stars do. The first pass missed:

> Robb: "too cartoon-like! it needs to be more realistic. less stars."

Realistic meant *fewer, smaller, and placed by the sky itself*. A Python
script reads the night image and only puts a star where the pixel is open,
dark sky, never on a cloud or a palm. Brightness falls off with height.
Each star twinkles on its own slow, irregular cycle. Most visitors will
never consciously notice them. They'll just feel the night is deeper.

That held for months, and then the slider sent me back to the night scene
again and again, and the stars were a field of evenly sized white dots. I gave
Claude a photograph of a real clear sky over hills and asked for that.

Now there are a great many small stars, a fair number of middling ones, and a
few bright ones with a soft glow, spread evenly across the sky and dimming
into the haze above the skyline. Around the moon its glow takes the small ones
and only a few brighter stars show. They twinkle quickly and slightly, more
near the horizon than overhead. Getting the count right took rounds of 'still
too many' and 'now I don't see any by the moon.'

And they move. I first asked for them to drift up and to the right, then up
and to the left, then admitted I might have it all wrong and asked what a real
sky would do. The window looks west over the Pacific, where the sun sets in
the evening scene, and from San Diego's latitude the stars in the west are
setting: sliding down and to the right at about 57 degrees. So that is what
they do, at the real rate of 15 degrees an hour. You will not see them move.
Look away for a few minutes and the sky has shifted.

### Moonlight on the water

The night scene has a painted path of moonlight across the ocean. To make
it shimmer, a copy of *just that path's bright pixels* sits exactly over
the painted one, run through an animated turbulence displacement and
blended with `lighten`. The glints slide and flicker, but the path itself
never moves. It's the same kind of animated SVG filter I threw out for the
palms, but this time it covers a thin strip of water instead of five
crowns, and the strip is small enough to hold up.

That shimmering copy is gone now. It needed its own cut-out in the night
water, and the cut-out showed as a patch whenever the scene changed. The
moon's path is simply part of the ocean, and flows with it.

### A rare shooting star

The first shooting star slid a streak of fixed length across the sky, always
at nearly the same shallow angle, like a tracer round. A real meteor appears
at a point, draws out, brightens, and is gone. So now the light starts at a
point and the tail runs in after the head. Each one falls away from a
different spot high above the window, so some come nearly straight down and
some slant well to the left or right. Most are short, faint and over in a
third of a second; about one in six is a bright one. They live in a layer
masked to open sky only, so a meteor passes *behind* the palms, window frames,
and the curtain the way a real one would. One comes every minute or four. If
you see one, you were patient.

---

## The Planes

> Robb: "i want to have an airplane flying across the sky (from left to
> right) far off in the distance. it needs to leave a smoke (steam) trail
> that fades slowly behind it."

The plane itself is tiny, a few pixels of silhouette, and the contrail is a
constant-length wedge that widens and fades behind it. The whole flight is
one `transform` animation, which keeps it on the compositor next to the
palms, where nothing on the main thread can make it stutter. The lesson
from the palm breeze paid for itself again.

The look follows the time of day: a dark silhouette with a white trail by
day, a warm gold trail at sunset (my suggestion was "should we make the
trail more orange/yellow to match the scene?" and the answer was yes), and
at night, blinking red and white navigation lights with only a faint
moonlit trail.

### Out from behind the curtain

The left edge of the window has a sheer curtain over it, and I asked
whether the plane could start *behind* it and come into focus as it
cleared the fabric. It can. A second, synchronized copy of the flight is
drawn only on the far left, through an SVG filter that ripples it with the
weave and blurs it, at reduced opacity. The two copies hand off in an
eight-pixel band right on the curtain's edge, measured at the exact height
the trail crosses. The first version made the trail behind the curtain far
too obvious; it's now dimmed to almost nothing, so the jet emerges from the
fabric and its trail grows in behind it.

Window frames and the top of the monitor cut the flight with a clip path,
so the plane passes behind them. The right-hand window frame needed
tightening twice before there was no gap on either side.

### The second plane

> Robb: "is there a way to create another plane going from right to left
> that is a little higher in the sky and further away?"

There is, and then there were rules. The small plane flies right to left,
higher, smaller, with a shorter, thinner trail, and it takes five minutes
to cross the sky because distant things move slowly. And:

> Robb: "i don't want both planes on the screen at the same time."

So they strictly alternate. The big one flies on page load, like the
birds. When it finishes, the small one follows 23 to 33 seconds later. When
the small one finishes, the big one comes back after a minute and a half to
two and a half. Each flight queues the other only when it *finishes*, and
the timestamps live outside the component, so if a flight ends while you're
reading the resume, the hand-off still happens when you come back.

### Disappearing into blue sky

The plane flew across the palms, and it vanished behind them, which was
right for the leaves and wrong for the sky between them:

> Robb: "the planes still look like they are magically disappearing in the
> 'blue' sky"

The crown masks are rough outlines, and the sky gaps inside them were
being treated as tree. The fix was to paint the four tall crowns a *second*
time, on top of the plane, using a per-scene "fronds only" mask. A script
gives every pixel an alpha based on how far its color is from the sky in
that row: solid fronds are opaque, the photo's soft halo is partly
see-through, and sky is clear. Each cover layer shares its palm's sway, so
they move together. Now the jet slips behind the actual leaves and shows
through every gap.

### The banner plane that did not make it

I wanted an advertising plane towing a banner up the shore:
`https://robbmorgan.com` in red letters. The first one was drawn, and too
small to read as a plane. The second was a real photograph of a Piper Super
Cub from a museum collection, cut out and towing a rippling cloth sign.

> Robb: "get rid of that plane. it looks too cartoonish"

It is gone. A real photo of a plane is not the same thing as a plane that
looks real in this scene.

### The sailboat

The sailboat stayed. It is a public-domain photograph of a white sloop, cut
out along a hand-traced outline, and it sets sail from behind the monitor as
the page loads, then again every five to seven minutes.

It was the whitest, sharpest thing in a soft picture, so it looked too big
even though it was small. The fix was light, not size: the sun and the moon
stand to the right in every scene, so the boat is lit from the right, shaded
on the left, and hazed with the colour of the water around it. At sunset the
sails go dusky and warm. At night it is a dark shape with a masthead light and
a glow from the cabin.

I drew its course in red on a screenshot: a band of water that fans out from
the monitor's edge toward the lower right, so the boat sails from a small area
into a larger one, toward you, growing slightly as it comes. Each crossing
picks its own lane, some crossings come back the other way, and the hull lies
along its lane while the mast stays upright. It rides the swell, pitches, and
leans in the gusts; its sails fill and ease; on a windy day it sails half
again as fast. In a storm it stays in port, along with the birds, the dove and
the planes.

Watching it pass behind the palm trunks and the window post showed that their
cut-outs were two or three pixels too generous. The boat vanished early and
reappeared late. Every edge it crosses is now cut to the trunk or the post
itself.

---

## The Clouds

The clouds were part of the photographs too, and they were the hardest thing
on the desk to set free.

### Every way that did not work

The first idea was to slide the painted clouds across the sky. But the
clouds in a photo stop at the window frame, and go behind palms, and behind
the monitor. Move them, and you see where they were cut. We tried finishing
the hidden parts: mirroring them, blending them, blurring them. I sent back
a box, a cut-off cloud, a hard line, and a blur. I was not in favour of the
blur.

Next came clouds lifted from the mid-day picture and recoloured for the
other times of day. They looked like cartoon versions of themselves.

### An empty sky

The turn came from doing the opposite. Every background was repainted with
*no clouds at all*, and the clouds became something laid over it. That gave
us a clean sky to work with, and it fixed a flash as well: changing the time
of day used to show the photograph's clouds for a moment before the moving
ones arrived.

Morning has long soft wisps up high and a few small puffs down low, each
travelling at its own speed. At night the clouds are close to invisible
until they drift near the moon, and then their edges light up. When one
passes in front of the moon, its light on the water dims too.

### The bank on the mountain

Mid-day has the big one, a bank of white cumulus rolling over the ridge.
Nothing in it is a picture. It's generated live, lit from the side, with its
billows changing shape as they travel.

Getting it to behave took a long evening of small corrections. Two large
heads always seemed to stand in the same two places, because every cloud was
held to a minimum size and the outline of the bank never changed. The shapes
seemed to change on the spot instead of moving forward. Clouds piled up
against an invisible wall short of the window. Now and then one vanished in
plain view, because the list of clouds was cut off at forty and there were a
few more than that.

Now they come from behind the curtain, roll forward and down the mountain,
and get smaller as they go. They only ever arrive from off screen, and they
only ever leave behind the window frame.

---

## The Weather

From the ideas list: live weather on the window. Rain as drops running
down the glass, fog as marine-layer haze, wind pushing the palms harder.
Every visit could look a little different. I asked to see it before
deciding, with temporary buttons to flip between clear, rain, storm, fog,
and wind.

### The glass

Weather only belongs on the *glass*. Not on the frames, not on the
curtain (which is inside the room), not on the books or the mug. So each
time of day gets a hand-built mask of the window panes, and everything
weather-related is drawn through it.

Then I found the radio. It sits in front of the left window, and its
carrying handle arcs up into the glass. The view *under* that handle is
outside. Rain should fall through it. Fog should fill it. It took more
rounds than anything else in this chapter:

> Robb: "the rain and fog should also be seen under the radio handle!!!!!!"
>
> Robb: "make certain the rain can be seen falling in the space between the
> radio and window frame."
>
> Robb: "the 'weather' area should follow the line of the top of the radio
> better. it looks wobbly"

Every round was a screenshot with a red circle on it and one more
correction to the mask. The final mask runs at full strength right up to
the traced edge of the curtain, faintly behind the sheer fabric, with the
radio's body and handle cut out exactly.

### Rain and storm

Rain is a canvas. Drops bead on the glass, grow, and eventually run down
as teardrops, leaving a clear trail of water that dries over about four
seconds. Only the trail's two edges catch the light, one bright and one
dark, the way a real water trail does. The first trails were too strong
and had to come way down. Behind the drops, the view goes grey and soft
through wet glass, with distant streaks of rain falling over the bay.

Storm started as the same rain blown sideways: the streaks slant left to
right with the wind and the drops on the glass are pushed diagonally. The
palms sway harder and faster in a storm and in plain wind. That was not
enough. A storm at noon still looked like a sunny day with rain on the
window.

So the storm got its own sky. Two soft decks of dark cloud drift left to
right, whiter in the morning, a blue-ish white at mid-day, darker in the
evening. The whole view outside dims, and so does the room, because less
light is coming in. My first pass at the mood simply turned everything
outside grey:

> Robb: "don't remove the color outside!"

Fair. Now only the sky goes grey. The hills, the town and the ocean keep
their colour, just muted: the mid-day sea is less blue and the sunset loses
most of its orange. The far shore fades into mist.

Then lightning. Flashes inside the clouds come every eight to twelve
seconds, a bolt you can actually see every eleven to fourteen, and about
twice a minute a burst of three to six strikes in a row. A bolt is never a
straight line down: it leans, kinks and forks, and about half of them run
across the clouds and never come down at all.

At night, lightning behind the palms doesn't light them up. It shows them
black against the sky, so black copies of the crowns and trunks sit above
the storm and appear for exactly as long as the flash. By day the same
copies turn pale and the palms glow a little from the side nearest the
strike.

Some things had to go. A storm at night has no moon, but the moon and its
long reflection are painted into the night scene, so a layer clamps that
side of the sky and water down to their ordinary dark. The stars stay hidden
in a storm, and in rain and fog too. And nothing flies: no black birds, no
planes, and no dove. If the dove is on the sill when the storm breaks, it
leaves.

I also tried giving the clouds real shape, with generated cloud cells. They
looked like blotches and were pulled within minutes. The soft deck stayed.

The curtain was its own problem. In rain, I wanted the whole outside view
seen *through* the curtain softened too, but no drops on the fabric. So
rain uses two masks: one for the overcast that covers the full curtain,
including the part behind the succulent, and one for the drops that stops
exactly at the curtain's edge.

### What it sounds like

A silent storm felt like television with the sound off. So rain patters on
the glass, wind rises and falls, and thunder rolls, all of it muffled,
because you're indoors. None of it is a recording. It's made in the browser
as you listen. (Browsers don't allow a page to make noise until you've
clicked or typed something, so the storm starts out quiet.)

The thunder follows rules. A bolt that comes down to the land or the sea is
loud, and you hear it at once. Lightning that only runs through the clouds
makes no sound. A flash with no bolt is somewhere far off, so the rumble
arrives a couple of seconds later. And one strike in every burst is right on
top of you.

### The power flickers

Every three to five minutes, a bolt you can see takes the power with it. The
monitor drops out, stutters, and comes back. The radio's dial goes dark and
the music cuts out with it. The room dims, and so does the photo in the
frame.

The phone stays lit. It's on its own battery. That was an obvious thing to
say out loud and a fussy one to build, because the darkness has to go right
up to the edge of the phone's screen and stop there. The first version left
a thin rim of lit desk around it.

### Fog

The first fog was banks drifting along the shore. That wasn't it:

> Robb: "i'm talking the entire sky. i shouldn't see clouds. barely see the
> mountains. including the mountain outline behind the curtains."

The fog now socks in the whole sky, thinning below the skyline, with banks
drifting on the ridge and the shore. The hard part was behind the curtain.
You can't fog the curtain, because it's in the room. So the curtain's
view of outside is baked: below the ridge, the soft background seen
through the weave is lifted to the sky's brightness, and the fine weave
detail (which shows buildings and hillside through it) is replaced with
weave borrowed from above the ridge, shifted along the leaning folds and
eased in over 40 rows. Copying whole rows left seams. Not easing left
seams.

The fog layer also had a blur on it at first, and that blur smeared the
window frames into a stair-step. The blur is gone. And the Christmas lights
around the monitor are now drawn *after* the weather, because they're
inside the room, and fog had been washing them out.

### Whose weather?

I originally pictured the visitor's own weather. Then I changed my mind:

> Robb: "the current weather should be based on the current weather in San
> Diego California - not the user's location."

It's my desk, so it's my weather. Everyone sees the same live San Diego
conditions, pulled from Open-Meteo (free, no key), mapped from the weather
code and wind speed to clear, rain, storm, fog, or wind, and cached for
half an hour. The temporary buttons became a permanent row in the scene
picker behind the Scene button, so you can still see a storm on a sunny day.

The same reasoning later took the clock. The scene, its light and the
monitor's clock all follow San Diego time now. It's my desk.

---

## The Dove

This one started as a seagull, and the seagull is the reason everything on
the desk is now made from real footage.

The idea from the list was a gull that occasionally lands on the
windowsill and looks around. I had a specific picture: outside the window,
near the coffee mug, and *lower* than the desk, because the sill really is
lower than the desk. Fly in, land, look around, leave.

The first gull was drawn. It did not go well. My reaction opened with a
word I won't print here, and ended with:

> Robb: "everything on this site is realistic. you need a real seagull for
> this"

Harsh, but true, and that sentence became a rule for everything that came
after it.

### Real footage, and its edges

So we went looking for real video: birds on green screen, cut out frame by
frame in Python and baked into animated WebPs. The landing got a lot
better and a lot more argued over. The flapping needed to be slower in
flight and rapid on landing. The bird faded out mid-air and faded back in
already sitting, which read as a cut, so now it drops just below the sill
and pops up into place.

Then the edges. Green-screen keying leaves halos, dark fringe between the
wings, background between the legs. I went through the hover frames one by
one ("frame 1, 2, 3, 11, 13 and 14 needs cleaned up"), and every round of
cleanup took a little more bird with it:

> Robb: "nope! we need to get a better video of the gull. this isn't working
> out. i feel like we are just removing more and more of the gull"

### The pivot

I found a set of white dove clips on Pixabay and asked to try them for the
flight. The first look:

> Robb: "i LOVE the flight in!"

So the visitor became a white dove. For a while it was a dove flying in
and a gull sitting on the sill, and I asked for the gull's grey to be
whitened, naturally. It came back looking painted, and I said so, and it
went back. Then we found a real white dove on green screen standing still
and replaced the gull entirely. Its sitting loop is one continuous clip,
eased from its end back onto its start; swapping separate poses made the
head jump.

### Landing with purpose

The landing is about seven seconds. The dove comes in on a diagonal from
high up and off to the side with more room, growing as it approaches,
brakes short of the sill, pulls up, hovers, then drops in toward the glass.
What I kept saying was that it had to look like it *meant* it:

> Robb: "it needs to appear as if the bird is flying down toward the window
> with purpose."

That meant the wingbeat only ever gets faster, never slower. A bird braking
to land flaps hard. The frames run at 22, then 17, then 12 hundredths of a
second per wingbeat, and there's a floor I didn't know existed: browsers
play animation frames of 10 ms or less at 100 ms, so a frame that was
supposed to be "faster" would suddenly be ten times slower. The fastest
frames are 11 ms.

The end of the landing took the most rounds. It dropped too straight. It
dropped too far. It looked like *a video being moved down*, not a bird
landing. And there was a pause on the last frame, the wings frozen for a
beat before the sitting dove appeared:

> Robb: "we need to get rid of that pause COMPLETELY. i should barely (if
> at all) see the wings completely still."

The fix was to stop *holding* anything. The flying head ends exactly where
the sitting head begins, and the sitting dove replaces it in the same
render.

### The take-off

Double-tap the glass and the dove takes off. The flight away looked right
in speed and direction but showed the bird in profile, and a bird flying
away from you should show you its back. The only back view I could find
was a 3D render on black, and I'd said earlier I didn't think it could be
made to look real. We tried anyway: keyed by brightness, graded to the
real dove's warm white, softened, and given a little grain to sit with the
footage. It needed to be whiter. And then:

> Robb: "the moment i double tap (at the start of the take off), i was
> wanting craziness!"

So the take-off opens with a burst of panic: rocking 35 degrees each way
about 14 times a second, with jolts, dying away in the first half of the
flight while it bolts out, away, and down below the sill in one unbroken
motion. Every earlier version had a pause somewhere, at the furthest point
out, or at a pivot, and each pause was removed. The bird was just scared.
Scared birds don't pause.

> Robb: "PERFECT!"

### Living in the scene

The dove perches anywhere from the monitor to the mug, always at the same
height, so behind the books it's partly hidden. The window frames, the
leaning mullion, the book stack, and the *tilted* rim of the mug are all
traced into a mask so the dove is always behind them. Tap the glass once
and you'll hear a knock and the dove hops and lifts its head toward the
tap. Twice and it's gone. It visits at night too, darkened and cooled to
the moonlight, and in the evening it got a soft warm tint after the first
grade came out too dark and too orange. It also remembers: leave the desk
while it's sitting and come back in time, and it's still there.

---

## The Seasons

It started with one string of lights. In mid-December I sent a photo of
big old-fashioned C9 Christmas bulbs and asked for them around the
monitor, "just temporary until after the holidays." They go all the way
around the screen but tuck *behind* the sticky notes at the bottom, and
they twinkle at random.

Then I asked the question that turned one decoration into a system:

> Robb: "let's also tag the christmas lights so i can tell you to
> enable/disable them during the season. and as we add other seasonal
> things, we need to make them enable/disable aware"

### Tags, themes, and windows

Every seasonal touch on the desk is now registered under a short tag in
one file, `seasonal.ts`, and belongs to a theme: Christmas, New Year's,
St. Patrick's Day, the Fourth of July, Halloween, or Thanksgiving. Each
theme has a date window, and each tag has a mode: `auto` (show it inside
the window), `on`, or `off`. No component checks a date on its own. So
"turn the Christmas lights off" is a one-word change and a deploy.

Christmas grew fast. Warm white lights in the crowns of the three tall
palms, night only. My first request was vague enough that they went on the
trunks; once they were up in the fronds, I asked for the trunk lights back,
just thinner. The bulbs live *inside* the swaying crown layers, each one
tied to the branch it sits on, so they toss with the fronds. The radio plays
a Christmas playlist instead of its usual music, and I pruned it by ear: one
song went because it had ten seconds of silence at the end, a few more
because I didn't like them, and eventually the whole list was replaced with
instrumentals. And because nobody knew the radio played music at all, the
radio now pulses three times on your first visit, as a hint.

"Until after the holidays" turned out to mean the 25th. On December 26 the
lights come down and the carols stop, and the desk is just a desk until New
Year's Eve.

### The scene picker

The keyboard on the desk used to open a single row of time-of-day buttons.
Now a Scene button in the corner does, in any room, and it's three rows: weather, time of day, and season, with a None option
that turns every decoration off and puts Bach back on the radio. The
panel got a redesign along the way, slightly see-through, with buttons
that are rounded rectangles instead of ovals. I liked those buttons so
much that every pill on the site was restyled to match.

Your picks now stick. Choose night, fog, and Halloween, go read a novel,
come back, reload the page, and it's still a foggy Halloween night. Only
"Back to live" in the panel returns the desk to the real date, time, and
San Diego weather. Getting there took a few rounds of me reporting that
the season didn't come back the way time and weather did.

The Time row has since become a slider over the whole day, with a dot marking
San Diego's time right now, and the panel's header shows the live San Diego
time and weather. The story of that is back in the Time of Day chapter.

### Fireworks

New Year's Eve and the Fourth of July share a fireworks show over the bay in
the left window, after sunset. Rockets rise from the shoreline and burst as
peonies, chrysanthemums, willows, rings, and crackle shells, with gravity,
drag, glow, and a flash that lights the sky. They're limited to the open
part of the left pane, softened where you see them through the curtain, and
reflected on the water:

> Robb: "is there a way to show reflections off the water where
> appropriate?"

Yes: a third canvas, masked to the water, with the reflection rippling. New
Year's burns gold, silver, and green. The Fourth is red, white, and blue.
The show starts at sunset, San Diego's real one for that day. On December 31
it runs until 5 in the morning, and on the Fourth until midnight.

You hear them the way you'd hear a show from inside a house: a soft thud a
moment after each burst, because sound is slower than light. The show
remembers itself, too. Click into another page while it's running and it
carries on, quieter and duller, as if you had walked into the next room.
Come back and the sky is already full.

### The Fourth of July

A desk flag in the succulent pot, red, white, and blue bunting out on the
balcony, Sousa on the radio. The flag has a story. I gave Claude a photo of
the flag I wanted. It drew one instead:

> Robb: "WHAT??? are you serious? i gave you an image to use."

The flag on the desk now is that photo, cut out of its white background,
with the stick's base slipping behind the real leaves of the plant. Later it
became three flags fanned in the pot. The bunting is pleated fabric in swags
with rosettes, run through a cloth filter so it doesn't look drawn. It first
hung across the top of the office window. Once the desk had a whole
apartment around it, the bunting moved outside, along the edge of the
balcony's roof, where each swag swings in the same wind that moves the
balcony's plants.

### Light from the window

The Fourth is where I noticed the decorations didn't belong to the room's
light. They looked pasted on, especially in the evening. So every seasonal
piece now follows one lighting rule: it's lit from the window behind it.
Soft shade by day. One shared warm sunset grade in the evening. Dark at
night, and for things inside the room, night is a *darker evening*, not
grey. Anything sitting on the desk casts a shadow, and the light comes in
from the right, so shadows fall to the left. The coffee mug's shadow became
the reference for everything after it.

### New Year's

Blue Danube and Auld Lang Syne on the radio, and fireworks over the bay.
There used to be more. A tinsel garland was built first and retired when a
gold "HAPPY NEW YEAR" letter banner, cut from a photo I supplied, replaced
it across the middle window. A bouquet of foil balloons, also from my photo,
was tied to the succulent, the strings running down into the plant and the
real leaves drawn back over them. The banner and the balloons have since
come down too.

The monitor counts down. All day on December 31 its clock reads the time
left until *your* midnight, and from 23:59:50 the screen shows a big
glowing 10, 9, 8 down to 0, then "Happy New Year" and the year for two
minutes while the night fireworks run one long finale. During the
countdown the monitor's hotspots and the type-to-open terminal are locked,
so nobody accidentally clicks away from it.

There were also party hats. Two hats and a party blower on the desk
between the resume and the phone. They looked like they were floating. I
said so. They got a heavy shadow underneath, which made them look *more*
like they were floating. I pointed at the coffee mug's shadow as the
reference. Several rounds later:

> Robb: "just lose the hats and blow thing ... moving on..."

### St. Patrick's Day

Green vinyl shamrock clings on the office window and on the balcony's
sliding doors, slightly see-through and lit by the time of day. Slide the
doors open and the shamrocks go with the glass. On the radio, "Irish music
of course": The Irish Rover, Minstrel Boy, Garryowen.

### Thanksgiving

A garland of real autumn leaves along the edge of the balcony's roof, built
from photos of a maple leaf and a red oak leaf in three colors each, turned,
mirrored, and foreshortened at random. It's backlit: glowing by day,
orange-gold at sunset, a dark silhouette at night. It swings in the wind
like the bunting, and the leaves flutter on their own. Like the bunting, it
started out on the office window. Falling leaves outside the window were
tried and rejected. Maple leaves don't fall past palm trees in Southern
California.

The pumpkin on the book stack took the most care of any decoration. Several
versions were rejected, including a top-down mini pumpkin and a cluster
with a gourd. The one that stayed is a photo I supplied, and I wanted it
*unmodified*. The thin light outline left from its white backdrop is
removed by recoloring just the outer edge from the pumpkin just inside it,
without touching the shape. Then the light: a shade layer on the pumpkin's
left side modeled on the terracotta pot by the curtain, and a shadow on the
book modeled on the coffee mug's, spreading left along the cover and
carried right out to the book's front edge, where I drew a red line to show
it.

### The music

Every holiday playlist is either public domain or mine. The Christmas,
New Year's, St. Patrick's, Fourth of July, and Thanksgiving tracks are US
military band recordings, which are works of the federal government. The
sources for each are written down next to the files. One Thanksgiving
song, "This Land Is Your Land," was skipped because the song itself is
still under copyright. Halloween is different, and it gets its own
chapter.

---

## Halloween

Halloween is the theme where the desk stopped just *looking* at you and
started coming at you.

It begins quietly. The monitor's light strand turns orange and purple. The
picture frame swaps my portrait for a ghoulish version of the same photo:
violet hair, pale green-grey skin, sunken eyes, a green glow behind me,
recolored from a hand-traced outline of my head and hairline. And the radio
plays ten Halloween tracks I made myself in Suno. I asked Claude to find
some classic Halloween music, then realized I had something better, and
dropped a folder of my own songs into the project.

### The web and the spider

The first pass had a drawn web, a drawn spider, and drawn bats. All three
were rejected in one message, and the bats were described in terms I won't
repeat. Drawn things kept failing on this desk for the same reason the
seagull did.

The web is now a real photo of a dew-covered orb web, keyed out and faded
at the edges, with its anchor threads running naturally down to the bottom
of the window, sitting in the right-hand pane. It needed to be visible in
every scene but subtle by day: a light grey, barely there, until night.

The spider is cut from video of a real garden spider. It rests at the hub,
and now and then it really *walks* out along the silk, pauses, and walks
back. The first version slid the spider image across the web, and:

> Robb: "don't just move the spider image. make it look like it's walking
> if anything!!!"

### The jump

Then I asked for the scare:

> Robb: "can we make it so if i double-click the spider, the spider jumps
> toward me (in a scary way) and when it jumps forward it gets bigger."

Double-click the spider and a scream plays. It crouches, then lunges out
at you and down, swelling in under half a second until it fills the right
half of the screen. It holds there, twitching, for a second and a half, and
it's gone. A moment later the spider fades back in at the hub as if
nothing happened. (An early version jumped to the center of the screen. It
should come *straight at you* from where it is.)

The jumping spider can't be the walking one: a spider on a web is seen from
the side, and a spider jumping at you has to face you. So it's a different
image, a black spider I supplied, cut off white and split by a script into
a body and eight separate legs. Each leg swings around its own hip in an
alternating gait, so the legs flail the whole way. The hard part was the
hips. Swinging legs open gaps where they meet the body. So a solid black
underlay covers the hip zone, each leg carries a black stub that runs in
under the body, and the script composites every leg at both extremes of
its swing over white to prove no gap ever shows.

### The ghost

A white vinyl ghost cling with an orange "BOO!" sits on the left sliding
door of the balcony. It started on the office window. Double-click it and a
howl plays and the ghost peels off the glass and flies at you, swaying,
see-through and glowing, growing about nine times its size and fading away
without ever stopping. The "BOO!" stays on the glass. The cling fades back
in afterward.

> Robb: "the ghost should not pause when it tilts. it should be smoother"

That pause taught me something about CSS animation. Easing in CSS applies
*per keyframe*, so a path with several keyframes and an ease on each one
slows to a near-stop at every keyframe. The fix is to give the path, the
growth, and the fade each one single animation, and to drive the sway with
its own sine-paced animation on top.

### The bats

Eight black vinyl bat clings on the balcony's sliding doors, at different
sizes and angles. They began as five above the monitor. Double-click any one
and you'll hear squeaks and wing flutter, synthesized from scratch in
Python, and all eight peel off the glass and fly at you, fanning out and
down, staggered. Each bat's wings are the same shape clipped into two halves
that flap at the shoulders. They stay solid black until they're nearly full
size, then fade while still flying.

One detail ties the scares back to the rest of the desk. The double-clicks
are caught at the page, not on the decorations, so the glass underneath
still knocks, in the office the dove still hears it, and the cursor never
changes to give the secret away.

---

## The Process

I lost count of how many times we deployed. The deploy script
(`deploy.sh`) takes about 75 seconds end-to-end — build, zip, upload,
restart. I'd guess fifty deploys, maybe sixty. Every color tweak,
every polygon adjustment, every bird-timing change rode out to Azure
through that script.

I lost count of the iterations on the bird animation alone — at least
seven distinct passes, each one fixing something the previous pass
hadn't fully solved.

I lost count of the times I described what I wanted in three different
ways before the implementation finally matched the picture in my head.
"More billowy." "Darker — but not THIS dark." "It needs to look like
the screen is bleeding through, but not THIS much bleeding through."
There's no shared vocabulary for the difference between *not enough*
and *too much*. You just have to keep refining until both of you nod.

I lost count of the hours.

What I haven't lost count of is the number of times I sat back, looked
at the scene, and saw it just *work* — the birds arcing past behind
the monitor, the steam billowing over the mug, the keyboard ticking
out fake code, the notification fading in and out on the phone, and the
window beyond the desk showing the right time of day for whatever
moment I happened to be looking. Every one of those moments was paid
for in hours of struggle. Every one was worth it.

### The second act

I thought the desk was done in June. Then in December, over about five days,
it got a night sky, two planes, live weather, a terminal, a dove, and six
holidays. Then it kept going: a flowing ocean, live clouds, a sailboat, a
clock that moves the light through the whole day, thunder, and a phone that
opens its own apps. More than sixty commits in two weeks, many of them
deployed the same hour. Almost all of it went the same way as before: build
it, look at it, take a screenshot, draw a red circle around what's wrong,
say what should be there instead, repeat.

---

## What I Learned

A few things I'd say to anyone starting their own version of this:

**Pick something stupid and make it work.** A walnut-desk scene with
polygonal hotspots is not a sensible website. A LinkedIn-style
template would have taken me an afternoon. This took weeks of evenings.
The reason to do it is that the result is *yours* — nobody else has
this site. Nobody else can have this site. That's worth a lot.

**Working with a coding agent is a skill.** Claude can write a polygon
clip-path in seconds. It cannot read your mind about whether you want
the inset shadow at `-8px` or `-12px`. You will spend much of your
time learning how to describe what you want in language that converts
into pixels you like. This is a real skill and it gets better with
practice.

**The struggle is the work.** Most of this document is about things
that didn't work the first time. The bird wing jolting. The desk
disappearing on return navigation. The notification's faded colors.
The color hierarchy negotiation that took five separate rounds. None
of those are bugs in retrospect — they are the work. The polished
output is just the final frame of a long sequence of refinements.

**Invest in the debug tools early.** The polygon-capture panel paid
for itself ten times over. The same goes for the persistent state
service — building it once meant I never had to think again about how
to keep dynamic elements smooth across navigation.

**Notice the things nobody will notice.** The wing-frame rotation
that desynchronizes the birds. The arithmetic midpoint of the parchment
colors. The negative `animation-delay` that resumes a flight
mid-stream. None of these will get a compliment from a visitor — but
their absence would have been felt. The art is the sum of details
nobody points out.

**Real beats drawn.** The seagull, the bats, the web, the spider, the
flag, the party hats: every drawn version failed, and every real photo or
video clip that replaced it worked. On a scene built from a photographic
render, anything drawn looks like a sticker. Find the footage.

**A red circle beats a paragraph.** The fastest way to describe a visual
problem was a screenshot with the problem circled. "The rain stops just
above the radio handle" plus a circle got fixed in one round. The same
sentence without the picture took three.

**Know when to quit.** The dust in the sunbeam, the glints on the water, the
banner plane, the party hats, the falling leaves. Each got real effort and
each got cut. The desk is better for what isn't on it. The waves in the cove
were on this list too, twice, until they weren't. So write down why
something failed. Sometimes quitting is only for now.

**Trust your eye over the test.** Measurements found waste I could never
have seen. But the dove, the flashes when the scene changed, and the black
box in Safari all passed every check before I looked at the screen and said
something was off. Measure everything, then look at it anyway, in the
browser other people use.

---

## Tools

For the record, the tools that built this site:

- **Angular 21** + TypeScript 5.9, SCSS, signals, standalone components
- **Vitest** for unit tests
- **PIL** + NumPy for the image-processing pipelines (birds, notification,
  waves, palm plates, masks, every seasonal cut-out)
- **ffmpeg** for the dove footage and the sound files
- **Claude Code** as the pair-programmer
- **Azure App Service** + `pm2 serve --spa` for hosting
- A custom `deploy.sh` for one-command pushes
- **Unsplash** for the photo gallery
- **Pixabay** for the dove footage and the spider-web photo
- **Open-Meteo** for the live San Diego weather
- **Suno** for the Halloween songs, and US military band recordings
  (public domain) for the rest of the holiday radio

And one walnut desk, conceptually.

---

If you read this far, thank you. Click everything.
