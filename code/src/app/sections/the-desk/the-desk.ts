import { AfterViewInit, Component, computed, signal } from '@angular/core';
import { SectionShell } from '../section-shell/section-shell';
import { TabItem, TabNav } from '../tab-nav/tab-nav';

interface Chapter {
  slug: string;
  /** Short label shown in the chapter-selector pills. */
  label: string;
  /** Long title rendered at the top of the chapter body. */
  title: string;
  /** Pre-formatted HTML for the chapter body — paragraphs, lists, etc.
   *  Rendered via [innerHTML] in the template. */
  bodyHtml: string;
}

@Component({
  selector: 'app-the-desk',
  imports: [SectionShell, TabNav],
  templateUrl: './the-desk.html',
  styleUrl: './the-desk.scss',
})
export class TheDesk implements AfterViewInit {
  /** Document-Y of the page-head's top edge, captured once at mount
   *  when nothing is sticky-stuck. We can't recompute on each click:
   *  sticky elements' `offsetTop` returns the CURRENT stuck position
   *  once stuck, so re-reading drifts the value upward on each call. */
  private headTop = 0;

  readonly chapters: readonly Chapter[] = [
    {
      slug: 'vision',
      label: 'Vision',
      title: 'The Vision',
      bodyHtml: `
        <p class="lede">The story of building robbmorgan.com — a cinematic walnut-desk website I built with Claude Code as my pair-programmer over many late nights, many wrong turns, and more iterations than I'd care to admit.</p>
        <p>This isn't a tutorial. It's a record of the effort. The places where I knew exactly what I wanted and couldn't say it; the places where the first try was wrong and we threw it out; the moments where something finally clicked into place and I sat back and stared at the screen for a while.</p>
        <p>If you've ever wondered what it actually takes to build a personal site that isn't a template, this is the honest answer.</p>

        <h3>I didn't want a portfolio site.</h3>
        <p>There are a thousand of those, and they all look the same: hero section, three feature tiles, a contact form, a LinkedIn link. They're competent and forgettable.</p>
        <p>I wanted a <em>scene</em>. I wanted you to land on the page and feel like you had walked into a room. There would be a desk — my desk, conceptually — with things on it. A book stack. A monitor with code on the screen. A radio. A coffee mug with steam rising from it. A picture frame, a phone, a journal, a potted plant on the corner. Each thing would mean something. Each would be clickable. Each would take you somewhere.</p>
        <p>The idea was that the desk would <em>be</em> the navigation. No menu bar. No "About" tab. Just a place, rendered cinematically, with the implicit invitation: <em>look around</em>.</p>
        <p>That decision drove everything that followed.</p>

        <h3>The Stack</h3>
        <p>Angular 21, TypeScript, SCSS. No framework gymnastics — standalone components, signals for state, lazy-loaded routes for the content sub-pages. Esbuild via the unified <code>@angular/build:application</code> builder. Vitest for tests. The whole site is static after build and ships via <code>pm2 serve --spa</code> on an Azure Linux App Service. A custom <code>deploy.sh</code> zips the build, idempotently sets the SPA-fallback startup command, and pushes the zip up.</p>
        <p>The choice of Angular was deliberate but unromantic — I work in it daily, and I wanted to use the new signals primitives in anger on something that actually mattered to me.</p>
      `,
    },
    {
      slug: 'the-desk',
      label: 'The Desk',
      title: 'The Desk Scene',
      bodyHtml: `
        <p>The first decision was the art. The desk image is a single PNG — walnut surface, window behind it with a view of the Southern California coast, monitor, books, all the objects already in place. I rendered four variants: morning, mid-day, evening, night. The window's sky color, the light falling on the desk, the warmth of the sun — everything shifts.</p>
        <p>Then came the hard part: making the objects on that flat image <em>clickable as individual objects</em>.</p>
        <p>The naive solution would have been rectangular hit zones. But a book stack isn't a rectangle. A radio isn't a rectangle. The picture frame is <em>skewed</em>. A rectangular hotspot over a skewed picture frame either overshoots the desk or undershoots the frame, and either way it looks amateurish.</p>
        <p>So every hotspot became a polygon. Each interactive object on the desk is a <code>&lt;button&gt;</code> with a <code>clip-path</code> polygon that traces its actual silhouette. The book stack's polygon walks the outer perimeter of all three books with a 14-vertex shape. The terracotta plant pot is a 21-vertex shape. The radio uses an SVG path with quadratic Bezier curves for its rounded top corners.</p>

        <h3>The Outline Glow</h3>
        <p>Hover over any hotspot and a warm brass-colored outline traces the object's exact shape with a soft outer glow. Getting that right took longer than it should have. The trick was that the outline cannot be a child of the hotspot button — the button has <code>clip-path</code> applied, and anything inside it gets clipped too, which means the outer glow would be clipped right at the polygon boundary. The glow has to live <em>outside</em> the clip-path.</p>
        <p>The solution was a sibling structure: every polygon hotspot has a matching SVG element rendered as a sibling, not a child. Both share the same bounding box and the same polygon coordinates. The button receives clicks; the SVG draws the stroke and glow. On hover, the SVG fades up.</p>
        <p>This is the kind of thing that takes ten minutes to design correctly and forty minutes if you guess.</p>
      `,
    },
    {
      slug: 'polygon-tool',
      label: 'The Tool',
      title: 'The Polygon Capture Tool',
      bodyHtml: `
        <p>This deserves its own chapter, because the rest of the desk scene would not have been possible without it. There are eleven hotspots on the desk. Each one is a custom polygon with anywhere from four to twenty-one vertices traced around the silhouette of a real object in the rendered scene. Authoring those by eyeball was a non-starter.</p>
        <p>So we built a debugging mode.</p>
        <p>Append <code>?debug=1</code> to the URL and the entire scene shifts into a hotspot-authoring environment:</p>

        <figure class="chapter-figure">
          <img src="/debug-mode.webp" alt="The desk scene in debug mode — every hotspot polygon outlined in red, the polygon-capture panel docked in the upper-left, the live coordinate readout in the upper-right." loading="lazy" decoding="async" />
          <figcaption>Debug mode in action — red polygon outlines on every hotspot, the capture panel docked upper-left, the live coord readout upper-right.</figcaption>
        </figure>

        <h3>1. Every hotspot outline is drawn in red.</h3>
        <p>In production, the polygons are invisible — you only see them on hover via the brass outline. In debug mode, every polygon is permanently outlined so you can see exactly where each click target lives and whether it actually hugs its object. The first time I turned debug mode on, I discovered that half of my initial rectangle-approximations were drifting two or three pixels off their objects. The red outlines made the misalignment impossible to ignore.</p>

        <h3>2. A live coordinate readout in the upper-right corner.</h3>
        <p>As your cursor moves over the scene, it shows the current position as <code>x: NN.N% · y: NN.N%</code> in image-percentage units. Hover any pixel on the desk and you instantly know its coordinate in the same units the polygons use.</p>

        <h3>3. A polygon-capture panel in the upper-left.</h3>
        <p>This is the heart of the tool. The workflow:</p>
        <ul>
          <li>Click <strong>Start</strong>. The panel asks you to name the polygon (e.g. <code>book-stack</code>, <code>radio</code>, <code>picture-frame</code>).</li>
          <li>Click <strong>Begin</strong>. The mode switches to <em>capturing</em>. Now every click on the scene drops a numbered marker at that point.</li>
          <li>Click around the perimeter of the object you're outlining. Clockwise from the top-left, each click adds a vertex. The captured polygon is rendered live as a semi-transparent yellow overlay on top of the scene, with each vertex marked by a small numbered chip. You can see the shape building in real time. Need to undo a vertex? <strong>Undo</strong> pops the last point off. Get it wrong entirely? <strong>Cancel</strong> resets.</li>
          <li>When the outline is right, click <strong>Stop</strong>. The panel switches to a "done" state and renders a ready-to-paste output block.</li>
        </ul>

        <h3>4. The output block.</h3>
        <p>This was the killer feature. The panel doesn't just show coordinates — it formats them three ways:</p>
        <ul>
          <li>The image-percentage corner list (for reference).</li>
          <li>A computed bounding box (<code>left</code>, <code>top</code>, <code>width</code>, <code>height</code>) in image-percentage units, ready to paste into the SCSS file as the positioning rule for the hotspot.</li>
          <li>The polygon points expressed as percentages of <em>that bounding box</em>, ready to paste into the <code>spots[].polygon</code> array in <code>landing.ts</code>.</li>
          <li>A full CSS <code>clip-path: polygon(...)</code> declaration, one vertex per line, ready to drop into the SCSS file.</li>
        </ul>
        <p>The "Copy" button copies the whole formatted block to the clipboard. Every new polygon was: capture, copy, paste into SCSS, paste into landing.ts, refresh, verify the red outline matches the object, done.</p>

        <h3>5. Click-to-edit on existing hotspots.</h3>
        <p>Click any <em>existing</em> hotspot in debug mode and instead of navigating, an edit panel opens with two actions:</p>
        <ul>
          <li><strong>Update</strong> hides the spot for the session and pre-fills the capture flow with the spot's key, so you can immediately re-trace it from scratch. This is how every refinement happened — open debug mode, click the hotspot you want to improve, hit Update, re-capture with the cleaner outline, paste the new polygon over the old one in the source.</li>
          <li><strong>Delete</strong> hides the spot for the session (the actual entry in the <code>spots[]</code> array still needs to be removed from code). Useful for visually verifying "what would this scene look like without that hotspot."</li>
        </ul>

        <h3>6. The session-deleted tracking.</h3>
        <p>Spots deleted in debug mode go into a <code>deletedSpotKeys</code> set that the <code>visibleSpots()</code> computed signal filters against. The actual readonly <code>spots[]</code> array is never mutated — the deletions are session-only, which means you can experiment freely without worrying about losing the source-of-truth data.</p>

        <p>The full feature lives in <code>landing.ts</code> (the <code>captureState</code> / <code>capturePoints</code> signals, the <code>startCapture</code> / <code>beginCapturing</code> / <code>stopCapture</code> flow) and <code>landing.html</code> (the <code>&#64;if (debug())</code> block with the capture panel, edit panel, live preview SVG, and numbered markers). It's tucked away behind a query parameter — production visitors will never see it — but for me it's been one of the most important pieces of code in the entire project.</p>

        <p>A representative session, after I'd already shipped the site:</p>
        <blockquote>Robb: "key: notification-area, points: 4 [polygon coordinates] — that is the notification polygon and the proper skewing of the image — make it so."</blockquote>
        <p>The coordinates came straight from the debug panel. The tool produced them; my job was just to trace the right shape. Twenty seconds of debug-mode work replaced an hour of eyeballing and reverse-engineering CSS values.</p>
        <p>It probably saved me twenty hours over the project. The hotspot system as it exists today simply wouldn't have been buildable without it.</p>
      `,
    },
    {
      slug: 'time',
      label: 'Time',
      title: 'Time of Day',
      bodyHtml: `
        <p>Once the four scene variants existed, the question was how to switch between them. I wanted the site to automatically reflect the visitor's local time — if you visit at 6 PM, you see the evening scene. If you visit at 11 PM, you see the night scene.</p>
        <p>The rules:</p>
        <ul>
          <li>05:00–10:00 → morning</li>
          <li>10:00–17:00 → afternoon</li>
          <li>17:00–21:00 → evening</li>
          <li>21:00–05:00 → night</li>
        </ul>
        <p>This part was easy. A <code>signal&lt;TimeOfDay&gt;</code> initialized from <code>new Date().getHours()</code>, and a <code>setInterval</code> that re-checks every 60 seconds so a long session crosses the boundary cleanly.</p>
        <p>(Those fixed hours are gone now. The scene follows San Diego, where the desk is, whoever is looking and from wherever, and the four scenes hang on the real sun there: the site works out San Diego&rsquo;s sunrise and sunset for the day, so in late December it is dark by 5:30 PM, and in June the evening lasts until after 8:30.)</p>
        <p>But I also wanted the visitor to be able to <em>preview</em> the other times. The keyboard was a hotspot that opened a time-of-day picker overlay. Click Morning, Afternoon, Evening, or Night, and the scene swaps. (Today a Scene button in the corner of every view opens it, and it has three rows, weather, time of day, and season, and your picks stay until you choose "Back to live." More on that in the Weather and Seasons chapters.) On mobile, where the picker overlay doesn't fit ergonomically, tapping the strip cycles through the four variants.</p>

        <h3>The Crossfade</h3>
        <p>A naive scene swap would just change the <code>src</code> of the desk <code>&lt;img&gt;</code>. But the browser would blink-cut to the new image: hard, ugly, instantly breaks the spell. I wanted a soft crossfade.</p>
        <p>The solution was two stacked <code>&lt;img&gt;</code> elements, both absolutely positioned. The active one is at opacity 1; the inactive one preloads the next scene's PNG. When the new image's <code>(load)</code> event fires, the inactive slot becomes active — opacity 1 — and the previously-active slot fades to 0. The CSS transition handles the visual blend.</p>
        <p>This sounds simple. It hid a subtle bug.</p>

        <h3>The Bug Where the Desk Disappeared</h3>
        <p>When you click on an object on the desk, the site navigates to a content page (Resume, Novels, whatever). Angular destroys the Landing component. When you click the home link to return to the desk, it remounts.</p>
        <p>After this round-trip, sometimes the desk wouldn't show up. The scene area would be black, the dynamic elements (birds, notification, coffee steam) would be rendering on top of nothing, and the actual desk PNG would be invisible.</p>
        <p>The cause was the inactive slot's seed image. To avoid having to special-case the very first load, I'd seeded the inactive slot with a 1×1 transparent GIF data URL. The browser loads that data URL instantly — it fires <code>(load)</code> the moment the element mounts. The <code>onSlotLoad</code> handler dutifully promoted that slot to active, hiding the real desk image that was still loading in the other slot.</p>
        <p>The fix was a guard: only promote a slot to active if its current <code>src</code> actually matches the target <code>sceneSrc()</code>. The blank GIF doesn't match, so it doesn't steal active.</p>
        <p>I spent the better part of an evening on this. The symptom — the desk sometimes goes black on return — was annoyingly intermittent and only happened on the return trip, never on the first load. Once I understood what was happening I felt foolish, but that's how it always goes.</p>

        <h3>A clock, not four buttons</h3>
        <p>Four scenes meant four moments. At 4:59 in the afternoon the desk looked exactly as it did at noon, and one minute later it was sunset. I wanted the day to actually pass.</p>
        <p>So the time of day stopped being one of four names and became a point on a 24-hour clock. The Time row in the scene picker is now a slider from 00:00 to 24:00. Each photograph still owns its stretch of the day, and at the <em>middle</em> of its stretch it is shown exactly as it is. Slide away from the middle and the light across the whole view is turned toward the neighbouring scene: late afternoon warms and dims toward sunset, early evening is still a little bright. Cross a boundary and you land on a lighter or darker version of the next scene, not its plain photo, and the dissolve carries what is left.</p>
        <p>The amounts are measured, not guessed. For every pair of neighbours a script works out the average colour of the view through the glass and of the room, and each scene is turned half-way toward the other, so the two meet in the middle. The window and the room are graded separately, and the monitor's screen is left alone, because it makes its own light.</p>
        <p>The same thing happens with no slider touched: as the real day goes on, the desk slowly drifts from one scene's light toward the next.</p>

        <h3>Whose clock?</h3>
        <p>The first version followed the visitor's own clock. Once the weather was San Diego's, that stopped making sense: a visitor in London at noon got a sunny mid-day desk under San Diego's 4 AM weather. I asked whether the clock on the monitor should stay local, and answered my own question:</p>
        <blockquote>
          <p>Robb: "let's make it my time. it's my office. my desk!"</p>
        </blockquote>
        <p>So everything follows San Diego now: the scene, its light, the weather, and the little clock on the monitor's chin. The picker's header says so, with the current San Diego time and conditions.</p>

        <h3>One dissolve</h3>
        <p>The slider made scene changes something you do on purpose, over and over, and that exposed every seam in them. The desk is a stack of layers, and several hold their own picture of the scene: the sky, the ocean on the right, the surf on the left, the palms. When the scene changed, each of those changed on its own schedule. For a fraction of a second the sky, the strip of low sky beneath it and the water were three different blends of old and new. I saw bands along the horizon, a block on the bay, a line down the right window. I reported them. Many times.</p>
        <p>Claude kept fixing what its test browser showed, and I kept seeing flashes anyway. Two things were hiding the problem. Its screenshots were too slow to catch the first fifth of a second, and its browser drew in software while mine drew with the graphics card, which decodes a mask image the first time it is painted. A layer whose mask changed with the time of day simply was not there for a few frames. A video on a slowed-down, graphics-card browser finally showed what I was seeing.</p>
        <p>The fix has two steps. First, <em>prepare</em>: when a new time is chosen, every layer loads and decodes the coming scene out of sight, and nothing on screen changes until all of them say they are ready. Then, <em>one dissolve</em>: a single clock drives the scene, the sky, the water, the surf, the palms and the hour's light, frame by frame, so every layer is the same blend in every frame. A slow machine gets a later dissolve, not a broken one. And no mask is allowed to change during a scene change at all.</p>
        <p>Somewhere in the middle of that I wrote down the rule the whole desk has to answer to:</p>
        <blockquote>
          <p>Robb: "The scenes, imagery, animation, experience should ALWAYS look and feel REAL!"</p>
        </blockquote>
      `,
    },
    {
      slug: 'steam',
      label: 'Steam',
      title: 'Coffee Steam',
      bodyHtml: `
        <p>The coffee mug sits on the right side of the desk, near the stacked books. The mug image already had a faint suggestion of warmth, but I wanted visible steam rising from it.</p>
        <p>Eight <code>&lt;span class="puff"&gt;</code> elements, absolutely positioned above the mug. Each one has the same animation — a <code>puff-rise</code> keyframe that translates upward, scales horizontally outward (the "billow"), and fades to zero opacity. Each <code>&lt;span&gt;</code> has a different negative <code>animation-delay</code> so they're spread across one full animation cycle. The result is a continuous column of steam: at any moment, a puff is forming, several are rising at various heights, and one is fading out at the top.</p>
        <p>The first version's puffs went straight up like a thin chimney. I asked: <em>can it look billowier?</em> The answer was to increase the <code>scale-X</code> growth in the keyframe and add a small horizontal drift to each puff. The column now genuinely billows outward as it rises — each puff bulges sideways before fading. Much more like real steam.</p>
        <p><code>pointer-events: none</code> on the steam container is critical. Without it, the steam would block clicks on the underlying mug hotspot.</p>
      `,
    },
    {
      slug: 'monitor',
      label: 'Monitor',
      title: 'The Monitor',
      bodyHtml: `
        <p>The monitor on the desk needed to feel alive. A static image would have been fine, but a static image is <em>visibly</em> static, and that breaks the trick.</p>
        <p>I wanted it to look like a real coding session was happening — VS Code-style, with a file tree on the left, a chat pane on the right, the orange-bordered Claude Code input box at the bottom, code streaming in via a typewriter effect.</p>

        <h3>The VS Code Lookalike</h3>
        <p>The monitor overlay is a <code>&lt;div class="monitor-code"&gt;</code> clipped to the exact polygon of the monitor screen. Inside it: a sidebar with a fake file tree, a tabbed main pane with a chat area, and the input box. Everything is styled to evoke VS Code — the activity bar gray, the sidebar slightly darker than the main pane, the orange border on the input box that Claude Code uses to call out the prompt area.</p>
        <p>The whole thing is blurred by 1.6 pixels via CSS <code>filter: blur()</code>. You can read the <em>structure</em> — these are file rows, this is a chat session, this is an input box — but you can't read the specific text. The blur sells the realism: a real monitor at that resolution wouldn't be pin-sharp.</p>

        <h3>The Typewriter</h3>
        <p>A <code>&lt;pre&gt;</code> element inside the chat area receives one character per 65 milliseconds. The character source is a hardcoded string — a fake Claude Code session showing me asking for a steam animation, getting it built, deploying, asking for it to be "billowier," and so on. The loop point at the end of the string is engineered so that when the cursor wraps to position 0, the seam reads as a fresh user prompt.</p>
        <p>The buffer is trimmed to the last 3000 characters so the <code>&lt;pre&gt;</code> doesn't grow without bound. A bottom-anchored flex layout in the chat pane auto-scrolls older content off the top — newest line is always visible at the bottom.</p>
        <p>A small CSS blink animation provides the cursor at the end.</p>

        <h3>State Persistence Again</h3>
        <p>When you navigate away and come back, the typewriter doesn't restart from the beginning. The same service that handles the birds also records <code>codeBuffer</code> (the current rendered string) and <code>codeCursor</code> (the next character to type). On remount, the component reads these values and resumes mid-stream.</p>
        <p>This is the kind of detail that nobody will notice consciously. But if you navigated to Resume, came back, and the typewriter was empty again? You'd feel that it had reset. You wouldn't know <em>why</em> it felt fake, but you'd feel it.</p>

        <h3>The Security Pass</h3>
        <p>The monitor text references file paths from this repo (<code>landing.html</code>, <code>styles.scss</code>, the deploy script). None of that is sensitive — those filenames are public, the deployment process is documented in the project's own CLAUDE.md, and nothing in the text is a credential or secret.</p>
        <p>But you could drag-select from outside the monitor through it and copy the text via keyboard. I didn't love that. So <code>.monitor-code</code> got <code>user-select: none</code> (plus the <code>-webkit-</code> prefix). The text is now decorative-only: you can see it, you can't select it, you can't copy it, you can't right-click it.</p>
      `,
    },
    {
      slug: 'terminal',
      label: 'Terminal',
      title: 'The Terminal',
      bodyHtml: `
        <p>By December the desk had birds, planes, waves, steam, and swaying trees, and I asked Claude the question I'd been circling for a while: <em>what else can we do to make this site unique, interactive, fun?</em></p>
        <p>It came back with a long list. Fireworks over the ocean. A plane towing a banner. Live weather. A seagull on the windowsill. A shooting star. Dust in the afternoon sunbeam. I saved the whole thing to <code>artifacts/ideas.md</code> and started working down it. Not everything survived. Dust drifting through the light and glints of sun on the water both got built and both got cut within minutes:</p>
        <blockquote>
          <p>Robb: "same with the dust. it looks fake."</p>
          <p>Robb: "nope! dust and glints are out!"</p>
        </blockquote>
        <p>The first idea that stuck was the most on-brand one: the monitor already shows a fake Claude Code session, so make it <em>real enough to type into</em>.</p>

        <h3>The desk terminal</h3>
        <p>Click the Claude Code input box at the bottom of the monitor, or just start typing anywhere on the desk, and a terminal zooms out of the screen. The first keys you pressed are already in the prompt, so it feels like the desk was listening.</p>
        <p>It's canned, not a shell. <code>help</code> lists what it knows. <code>ls</code> shows the site's sections as files. <code>cat resume.txt</code> prints a short resume, and <code>cat the-desk.md</code> points you to this story. <code>open</code> or <code>cd</code> with a section name takes you there. <code>whoami</code>, <code>neofetch</code>, and <code>git log</code> do what you'd hope. <code>radio</code> toggles the music, <code>time night</code> changes the scene, <code>rocket</code> launches the game. And <code>sudo make coffee</code>, <code>vim</code>, and a few others have answers I'll let you find. Tab completion and command history work the way your fingers expect.</p>
        <p>Two small details mattered more than they look. Output stays pinned to the bottom using <code>afterRenderEffect</code>, because scrolling in a microtask fired before the new lines had rendered and always landed one line short. And the analytics record only the <em>name</em> of a command, or <code>unknown</code>. Whatever a visitor actually types never leaves the browser.</p>
      `,
    },
    {
      slug: 'phone',
      label: 'Phone',
      title: 'The Phone',
      bodyHtml: `
        <p>This is the second-longest story in the project, and it's mostly an image-processing one.</p>
        <p>The desk has an iPhone on it. The phone has a screen. Periodically, a notification fades in across the top of the screen — a fake "New Message" banner. The challenge was making that banner look like it was <em>on</em> the phone, not floating above it.</p>
        <p>The phone in the desk render is slightly tilted. The screen is a parallelogram, not a rectangle. A flat rectangular notification image placed on top of it would look like a sticker.</p>

        <h3>Pass 1: Perspective Warp</h3>
        <p>I authored a notification image at 520×130 pixels — a flat banner with the iOS green-bubble look. Then a Python script using PIL's perspective transform mapped the four corners of that flat image onto the four corners of the screen's parallelogram. The result was a properly foreshortened banner that looked like it was <em>on</em> the screen surface.</p>
        <p>The first try had black corners where the warp pulled the image away from the canvas edges. The black corners screamed "fake." Filling them with a cream color from the banner background fixed that.</p>

        <h3>Pass 2: The Dark-Pixel Disaster</h3>
        <p>Then I tried to make the corner-fill transparent instead of cream so the screen would show through. That seemed like a more elegant solution.</p>
        <p>It was a disaster. The bicubic resampling at the boundary between "cream-colored banner" and "fully transparent" averaged the two, which meant the banner's interior near the edges picked up the transparency as a gradient. The colors looked washed-out and ghostly. Worse: when I tried to flood-fill out the dark border pixels, my flood-fill caught <em>all</em> dark pixels — including the text and icon inside the banner. The text turned cream-colored on a cream background. The notification was illegible.</p>

        <h3>Pass 3: Edge-Only Flood-Fill</h3>
        <p>The fix was a BFS flood-fill that <em>only</em> starts from the canvas edges. Pixels reachable from an edge (the unwanted dark border) get replaced with cream. Pixels surrounded by cream (the interior text and icon) are unreachable from any edge and survive untouched. This is the same technique I used for the bird-background removal. It worked here too.</p>

        <h3>Pass 4: Rounded Corners</h3>
        <p>The first warped version had hard corners that didn't match the phone's screen radius. I added a 14-pixel corner radius via an alpha mask applied at the very end of the pipeline — after the warp, after the flood-fill, after the color normalization. Rounded source corners, rounded by way of a mask, transparent outside.</p>

        <h3>Pass 5: Softening</h3>
        <p>The notification colors were <em>too</em> vivid against the phone screen — the banner felt like it was bleeding through. I dropped brightness to 0.86, contrast to 0.82, and saturation to 0.70 using PIL's <code>ImageEnhance</code> (RGB only, alpha channel preserved). The banner now sits on the screen like a real notification, slightly muted but clearly legible.</p>
        <p>The whole notification pipeline is one Python script I keep at <code>/tmp/warp_notification.py</code>. I tweaked it half a dozen times. Each tweak meant re-running the script, copying the output into <code>code/public/</code>, bumping a cache-buster query string in the HTML, and checking on the page. The cache-buster query string is now at <code>?v=16</code>. That number is, roughly, the number of times we got it wrong before getting it right.</p>

        <h3>The Notification Timer</h3>
        <p>The fake notification fades in at random intervals — first one 15-30 seconds after page load, then every 120-360 seconds thereafter. A quiet message-arrival buzz plays when it appears (autoplay-blocked on the very first fire if the user hasn't interacted with the page yet, which is fine).</p>
        <p>The timer's wall-clock target is persisted in the same DeskStateService that handles birds and the typewriter. If you click into a content page mid-countdown and come back, the notification timer doesn't restart from the 15-30 second "first" delay — it picks up where it left off.</p>

        <h3>The phone that opens its own apps</h3>
        <p>For months the phone only ever received messages. Now, every twenty or thirty seconds, it wakes up and shows you what I build. It opens Life Clock, swipes to TALC, swipes to Catch Fire, the one I'm working on now, gives each about nine seconds, and closes again.</p>
        <p>The screenshots are flat, and the phone on the desk is not. The obvious tool is a CSS 3D transform, and in Safari it lost its perspective. So the picture is bent onto the screen by hand, drawn on a canvas a few rows at a time, and cut to the exact outline of the screen. That way a swipe slides <em>along the phone</em> instead of across the photograph.</p>
        <p>The "New Message" banner keeps its own schedule and always lies on top, because that is what a real phone would do.</p>
      `,
    },
    {
      slug: 'birds',
      label: 'Birds',
      title: 'The Birds',
      bodyHtml: `
        <p>This is the longest story in the project. I want to tell it properly.</p>

        <h3>Pass 1: One Bird, Lots of Glitches</h3>
        <p>The original brief: birds should occasionally fly across the sky behind the desk, right to left. I found an animated GIF of a stylized silhouetted bird with wings flapping and dropped it on the scene. It worked, in the sense that it appeared and translated across.</p>
        <p>It looked terrible.</p>
        <p>Problem one: the GIF had a solid white background. The first attempt to chroma-key it out left awful fringing around the wing edges.</p>
        <p>Problem two: the GIF had a watermark in the corner — a tiny illegible artist credit. I tried to crop it out, but the wing tips extended into the cropped region and got chopped on every frame.</p>
        <p>Problem three: the wing animation looped, and the loop point was visible — at the seam, the wings jolted backwards for a single frame because the last frame and the first frame weren't perfectly aligned.</p>

        <h3>Pass 2: The Python Pipeline</h3>
        <p>Each of those problems wanted a different tool, so I built a Python pipeline using PIL and NumPy:</p>
        <ol>
          <li><strong>Background removal via edge flood-fill.</strong> For each frame, start a flood-fill from the canvas edges using the white background color. Anything reachable from an edge gets made transparent. Anything unreachable — the bird, surrounded by transparent — survives. This correctly handled the wing tips that the chroma-key was eating.</li>
          <li><strong>Largest-connected-component extraction.</strong> After flood-fill, the watermark was still there as an isolated pixel cluster. Take the largest connected component of remaining opaque pixels and discard everything else. The bird is one connected shape; the watermark is a separate one. Bye, watermark.</li>
          <li><strong>Color normalization.</strong> Any remaining white or pale-gray pixels along the wing edges got darkened to a uniform <code>#a9a9a9</code>. This eliminated the residual halo and gave the bird a consistent silhouette across all 14 frames.</li>
          <li><strong>Frame ordering for the loop seam.</strong> The original GIF's frame order was the source of the wing-jolt. By rotating the frame list so the last frame leads cleanly into the first, the seam disappeared. The wings now beat in a continuous loop.</li>
        </ol>
        <p>The output was an animated WebP at ~90 KB, transparent background, no watermark, no glitch. This took me two evenings.</p>

        <h3>Pass 3: Companions</h3>
        <p>One bird looked lonely. I wanted a small formation — two or three birds flying together, but not so close that they read as a single shape.</p>
        <p>I generated <code>bird2.webp</code> and <code>bird3.webp</code> from the same source frames, but with the frame list rotated by 3 and by 7 positions respectively. That meant when the leader's wings were down, the first companion's were mid-flap and the second companion's were up. Total wing desynchronization across the formation. From the viewer's perspective, the birds look like individual creatures, not three copies of one.</p>
        <p>This is the kind of detail nobody will consciously notice. But if it were <em>missing</em> — if all three birds beat their wings in perfect sync — people would feel that it looked wrong without being able to articulate why.</p>

        <h3>Pass 4: Position Randomization</h3>
        <p>Now the formation always started in the same spot on the right edge of the scene and flew the same path. After three or four flights you noticed the repetition.</p>
        <p>The fix was per-flight randomization. For each bird that's about to fly, generate a random start position within <code>x ∈ [101, 110]cqw</code> (off-screen right, in container-query units so the math scales with the scene size) and <code>y ∈ [30, 40]cqh</code> (the upper third of the sky). Enforce a minimum vertical separation of <code>2.5cqh</code> between any two birds so they don't visually overlap.</p>
        <p>CSS keyframes can't read JavaScript variables directly, but they <em>can</em> read CSS custom properties. So the component sets <code>--start-x</code> and <code>--start-y</code> as inline styles on each bird element. The keyframe <code>from</code>-clause reads <code>var(--start-x)</code> / <code>var(--start-y)</code>. New randomization per flight, no recompile, no animation restart trickery.</p>

        <h3>Pass 5: Production Cadence</h3>
        <p>The final tuning: how often do the birds fly, and how many?</p>
        <ul>
          <li><strong>First flight (page load):</strong> all three birds, full formation.</li>
          <li><strong>Subsequent flights (30–120 second random delay):</strong> a random subset of 1, 2, or 3 birds, each with a randomized non-overlapping start position.</li>
        </ul>
        <p>The asymmetry is deliberate. The first flight establishes that birds are part of this world. Subsequent flights are surprises — sometimes a lone straggler, sometimes a pair, occasionally another full formation.</p>

        <h3>Pass 6: The Visible-Sky Clip Mask</h3>
        <p>The birds fly across the <em>entire</em> width of the scene. But the sky isn't a continuous strip — the monitor, the curtain, the palm tree trunks, and the window frames all block parts of it. A bird that floated <em>through</em> the monitor would look like a hallucination.</p>
        <p>The solution was an SVG <code>&lt;clipPath&gt;</code> with five disjoint polygons — one for each visible piece of exterior sky. The bird-flight <code>&lt;div&gt;</code> applies <code>clip-path: url(#bird-flight-mask)</code> so the birds get clipped to those polygons. When a bird's path crosses behind the monitor, it naturally disappears at the monitor's edge and reappears on the other side. No bird logic involved; the clip-path handles it.</p>
        <p>I captured those five polygons by hand in the debug mode polygon-capture tool. Each one took a careful trace of one piece of visible sky.</p>

        <h3>Pass 7: Persistence Across Navigation</h3>
        <p>The Landing component is destroyed when you navigate to a content page. The birds — mid-flight, just animation — would restart from the right edge when you came back. That broke the illusion.</p>
        <p>I built a service (<code>DeskStateService</code>, <code>providedIn: 'root'</code>) that outlives the component. It records <code>flightStartedAt</code> (wall-clock timestamp when the current flight began) and <code>nextFlightAt</code> (wall-clock timestamp when the next flight is scheduled).</p>
        <p>On component remount, the constructor reads those values. If a flight is in progress, the new bird elements receive a negative <code>animation-delay</code> equal to the elapsed time — CSS picks up the animation at exactly the position the bird was at when you left. If the inter-flight wait is in progress, the next flight is scheduled for the remaining time, not restarted from scratch.</p>
        <p>The result is that you can click into the Resume page, read for ten seconds, click back to the desk, and the birds are exactly where they would have been if you'd never left.</p>
      `,
    },
    {
      slug: 'palms',
      label: 'Palms',
      title: 'The Palm Breeze',
      bodyHtml: `
        <p>The palm trees in the window needed to move. Not much — just the suggestion of a breeze through the fronds. A completely static scene reads as a photograph; the smallest, slowest motion is what makes it read as a <em>place</em>.</p>

        <h3>The wrong tool first</h3>
        <p>The obvious approach for rustling fronds is an SVG turbulence filter — <code>feTurbulence</code> and <code>feDisplacementMap</code>, animated. I tried it. It looked plausible in isolation and stuttered badly in practice.</p>
        <p>The reason is the single most useful thing I learned in this whole project: <strong>animated SVG filters re-rasterize on the main thread.</strong> Every frame, the browser recomputes the filter on the CPU. And the main thread is already busy — the monitor's fake typewriter ticks out a character every 65 milliseconds. The two fought each other, and the fronds jittered.</p>

        <h3>The compositor approach</h3>
        <p>The fix was to get the animation off the main thread and onto the GPU compositor, where <code>transform</code> animations run. So each palm crown became a copy of the scene image, clipped to that crown's silhouette, gently <em>rotated</em> back and forth:</p>
        <ul>
          <li>One <code>&lt;div&gt;</code> per crown, its background the full scene image sized to the scene width (<code>background-size: 100cqw</code>), then shifted by the crown's bounding-box offset so the palm sits pixel-aligned over the static scene beneath it.</li>
          <li>A <code>palm-sway</code> keyframe that rocks the layer between a slight left lean and a slight right lean — <code>rotate(-sway)</code> to <code>rotate(+sway)</code>, <code>ease-in-out</code>, <code>alternate</code> — so it decelerates at each end the way a frond settles before the breeze pushes it back.</li>
          <li><code>transform-origin</code> at the trunk base, so the crown pivots where it's actually anchored and the frond tips travel the most.</li>
        </ul>
        <p>Because <code>clip-path</code> and <code>transform</code> both run on the compositor, the crowns stay perfectly smooth even while the typewriter is hammering the main thread. That was the whole point.</p>

        <h3>Five crowns, all slightly different</h3>
        <p>There are five palm layers. Each gets its own sway amplitude (between 1.6 and 2.4 degrees), its own duration (5.6 to 7.2 seconds), and its own negative animation-delay, so no two palms rock in sync. A formation of identical, synchronized palms would feel as wrong as synchronized birds — the eye catches the repetition even when it can't name it.</p>

        <h3>The feathered edge</h3>
        <p>The first version clipped each crown with a hard <code>clip-path</code>, and the moving copy ended on a visible one-pixel seam against the static scene. The fix was to swap the hard clip for a <em>feathered mask</em>: the crown polygon, filled white and blurred, so the layer's alpha falls off softly at the edges and the swaying copy blends into the scene instead of cutting against it. The blur is split per-axis so the feather stays an even few pixels even on the tall, narrow palms.</p>

        <h3>The palm split by the window</h3>
        <p>One palm is bisected by the window's center mullion. Clipped as a single shape, half of it would sit on the wrong side of the frame divider. So it's split into two fragments — left of the mullion and right of it — that share one <em>absolute</em> pivot point (the real trunk base) and identical timing, so the two halves rock as one rigid crown across the seam. Getting the shared pivot expressed correctly in each fragment's own coordinate box took a few tries.</p>

        <p>Under <code>prefers-reduced-motion</code>, the palms simply stand still. (They used to be dropped entirely, back when the scene underneath still had its own palms.)</p>

        <h3>Ghosts in the crowns</h3>
        <p>The swaying crowns had a secret that only showed once the weather work started making me stare at the window for hours. Each moving crown is a copy laid over the scene image, and the scene image underneath <em>still has the original crown painted in it</em>. When a palm swung far left, its real leaves were still sitting there on the right, a frozen ghost beside the moving tree.</p>
        <p>The fix is a clean plate: a crop of the scene with the four tall crowns painted out, laid between the scene and the swaying copies. A Python script builds it per time of day. It erases every palm pixel inside each crown, plus the photo's soft halo, then fills the holes from the nearest clean sky in the same row.</p>
        <p>The first version of the fill reached too far and went looking for "sky" in the evening clouds:</p>
        <blockquote>
          <p>Robb: "that last image has you splitting the clouds in the distance!!!!"</p>
        </blockquote>
        <p>So the halo is only erased within four pixels of a real frond, the fill only borrows from clean pixels within 40, and it never samples a trunk, another palm, or the glowing monitor. Earlier versions did, and smeared them across the sky.</p>
        <p>The palm split by the mullion was the stubborn one. When it swayed left, the right half's leaves didn't follow, leaving a gap at the frame. When I patched that, the frame above it distorted. When I fixed that, a bright sliver opened on the other side. In the end both halves got their own textures that run <em>under</em> the mullion, with the real fronds on either side stretched smoothly across the gap, and a static copy of the whole mullion, highlight and all, is painted on top of everything that moves. Nothing that sways can ever drag the frame along with it now.</p>
        <p>In the middle of all that, one of the rewrites quietly dropped the Christmas lights wound up the trunks. I noticed. Loudly.</p>

        <h3>Baked in</h3>
        <p>The clean plate turned out to be one layer too many. It was a still picture laid over a still picture, and every time the scene changed it had to change in perfect step with the photo beneath it. When it did not, its outline showed: a rectangle on the water, a thin line down its right edge.</p>
        <blockquote>
          <p>Robb: "any masking that can be added to the background scene image, just bake it in! animation should be on top of the background scene"</p>
        </blockquote>
        <p>So the plate went into the background itself. The served scene no longer has the tall palms' crowns or trunks in it at all; they are drawn, always, by the swaying layers, which take their texture from a second copy of the scene that still has its palms. One less layer, and nothing left to fall out of step.</p>

        <h3>Not one piece</h3>
        <p>For months each crown rocked as a single cut-out. Once I noticed that, I couldn't stop noticing it:</p>
        <blockquote>
          <p>Robb: "i don't want the entire palm to move as one"</p>
        </blockquote>
        <p>So each crown is now a fan of branches, six to ten to a layer, every one rocking around the heart of the palm on its own period, with a second, quicker flutter on top. The first try cut the crown into hard-edged wedges, and light showed through every gap when two of them parted. Now they overlap generously and the edge on top is feathered. The second try moved in bursts and read as twitching. <em>Independent</em> turned out not to mean <em>erratic</em>. Each branch is a plain, slow, smooth sway. There are just a lot of them, and no two agree.</p>
        <p>The trunks bend too. Each of the three tall ones is a stack of nine short pieces, nearly still at the ground and leaning more toward the top, with the crown riding on the tip. In December the trunks hold still, because the Christmas lights wound around them don't bend.</p>

        <h3>Gusts</h3>
        <p>In wind and in a storm the palms move together, the way one gust passes through a row of trees, each a beat behind the one upwind of it. Then I asked for bursts of wind that really blow them, and got palms that slammed over in under a second. That was violent, and it was wrong:</p>
        <blockquote>
          <p>Robb: "should not suddenly go right then left... a slow bounce back... we're a few hundred yards away, so there's this slowness about them. not slow motion, just real"</p>
        </blockquote>
        <p>A gust now takes about two and a half seconds to push a palm over, holds it there, and lets it spring back slowly, a little past upright. Three of them, of uneven strength, come around every half minute.</p>

        <h3>The same tree in every weather</h3>
        <p>Late in December I noticed that the palms had fuller crowns in a storm than on a clear day. It was an accident of layering: the storm happened to leave a second copy of each crown showing, and every other weather was using a harder cut-out that chopped off the feathery tips.</p>
        <blockquote>
          <p>Robb: "it should be the same in all, they just move more in wind and storm"</p>
        </blockquote>
        <p>The crowns were cut again from the original photographs, with soft edges and no sky in them, and every weather uses the same ones. The palm behind the window post finally got an honest right half as well. There is nothing in the photo behind that post, so we had been stretching the nearest leaves across the gap, and in a strong gust you could see the smear. It now borrows the right half of the palm next to it, which is whole and nearly the same size.</p>
      `,
    },
    {
      slug: 'waves',
      label: 'Waves',
      title: 'The Rolling Waves',
      bodyHtml: `
        <p>This is the one that nearly broke me. It took an entire session of back-and-forth — false starts, a couple of genuinely frustrated messages from me, and a detour through a previous session's memory — before it finally clicked. It might be my favorite thing on the whole desk.</p>
        <p>The brief was simple to say and brutal to build: the beach in the window should have <em>rolling waves</em>. Surf that washes up the sand, crashes, recedes, and dissolves — continuously, the way real surf never stops.</p>

        <h3>Everything CSS could do, and why none of it worked</h3>
        <p>I started where any web developer would: CSS. I had a polygon for the wave (captured in debug mode, naturally) and a polygon for the beach. Surely I could animate one into the other.</p>
        <p>I tried morphing a <code>clip-path</code> from the resting wave to a washed-up wave. I tried <code>scaleX</code> from the shoreline edge. I tried sampling the scene a little seaward so the wave region showed the painted foam. I tried a feathered SVG mask for the foam edge, then a <code>filter: blur()</code> when that looked wrong. Each one I pushed to the dev server, looked at, and rejected. "It looks like you're moving the whole image." "That's the wrong approach." "You're feathering too early." At one point, in frustration, I told it plainly it wasn't getting this.</p>
        <p>The thing neither of us wanted to admit for an hour: <strong>the effect is physically a per-pixel mesh warp</strong> — the surf texture being dragged up the sand and stretched — and CSS cannot do that. <code>clip-path</code>, <code>transform</code>, and masks can translate, scale, rotate, and reveal. They cannot warp an image like taffy. Every CSS attempt was a different way of approximating something that has no CSS primitive.</p>

        <h3>The session that had already solved it</h3>
        <p>Then I remembered something. Days earlier, in a previous session, we'd gotten <em>close</em> to a wave before abandoning it. That session had been compacted — its details summarized and the raw history mostly gone — but the summary survived. We went back and read it.</p>
        <p>There it was: the approach that had worked before getting reverted. Not CSS at all. <strong>Bake the warp into an animated WebP, offline, with Python.</strong></p>

        <h3>The warp</h3>
        <p>The generator (<code>artifacts/make-beach-wave.py</code>) is a few dozen lines of NumPy and PIL. It loads the desk scene, crops the beach region, and for each frame computes a displacement field: control points on the wave's leading edge move from their resting positions toward the shore, and every pixel is sampled from a source location pulled along by those points, weighted by distance. It's an inverse-distance (Shepard) warp — the surf physically drags up the sand.</p>
        <p>Three things made it read as real water:</p>
        <ul>
          <li><strong>The warp is localized.</strong> The first version used a long-tailed weighting that dragged the entire bay — the ocean, the coastline, everything smeared. I switched to a gaussian falloff with a zero-displacement baseline so only the surf band deforms and the deep water stays still.</li>
          <li><strong>The trees are punched out.</strong> A vegetation mask (green-ish or dark pixels) is subtracted from the wave's transparency, so the palms along the shoreline show through and the surf passes <em>behind</em> them — no z-index trick, it's baked into the alpha.</li>
          <li><strong>The foam is a feather, not a color.</strong> An early version drew a white foam edge; it looked fine at midday and wrong at night, where white doesn't belong. The fix was to feather the leading edge to <em>transparency</em> instead — revealing the scene beneath, so it blends in every time-of-day variant automatically.</li>
        </ul>

        <h3>The negotiation</h3>
        <p>Then came the part that always comes: describing, in words, the difference between almost-right and right.</p>
        <blockquote>
          <p>Robb: "2-6 left and slightly up. 7-10 left. 11-14 left and slightly down. 15-17 down."</p>
          <p><em>The leading edge fans out perpendicular to the curved shore — captured as direction groups, point by point.</em></p>
          <p>Robb: "it's choppy on the fade in/out."</p>
          <p><em>Choppiness is frame rate, not frame count. Spread the fade across the whole motion with smoothstep curves.</em></p>
          <p>Robb: "the speed needs to be cut in half."</p>
          <p><em>Double the frame count, not the per-frame duration — otherwise you just get a slower slideshow.</em></p>
          <p>Robb: "the end is way too deformed. is this bad warping?"</p>
          <p><em>Yes. Localize the warp.</em></p>
        </blockquote>

        <h3>Rolling, not washing</h3>
        <p>A single wave washing in and out is a loop with a dead beat — the moment it's fully receded, before the next one starts. Real surf never has that gap. The final move was to composite <em>two</em> wave instances, half a cycle apart: as one recedes and dissolves, the other forms and advances, the two crossing at the midway point — the outgoing one fully gone, the incoming one fully formed and drawn on top. Because the instances are identical and offset by exactly half a period, the whole thing repeats every half-cycle, which let me bake half as many frames for the same motion.</p>
        <p>Two final touches: the incoming wave starts <em>moving</em> the instant it begins fading in (linear motion, not eased — easing made it linger), and the cross-fade uses smoothstep so it never stutters.</p>
        <p>When it finally rolled — two waves chasing each other up the sand, behind the palms, foam dissolving into the beach, in the right light for the time of day — I sat back and just watched it loop. It got it. Some things are worth the fight.</p>
        <p>The four baked loops (one per time of day) were about a megabyte each, so they were served from Azure Blob storage rather than bundled into the site — the same place the video files live.</p>

        <h3>The wave that didn't make it</h3>
        <p>Months later I went back for more. Behind the surf there's a second wave line painted into the bay, a dark ridge of swell that never moves. I wanted it in the animation too: crest white, fold down into the blue, and drift toward the shore in step with the front waves, fizzling out halfway as they recede, then quietly reform in its original spot as the new set comes in.</p>
        <p>We spent an evening on it. It only addressed the middle of the wave. Then it just dropped off instead of spreading toward the shore. Then it ran too fast and out of sync. Then, after one rewrite, it was a constant white curve that sat there until the loop restarted, which was worse than what we'd had before, and I said so in words I won't repeat here. I drew a yellow line on a screenshot to show the curve I wanted, explained that the ends should move a quarter as far as the middle, then changed my mind about the left end.</p>
        <p>Around midnight I gave up on it:</p>
        <blockquote>
          <p>Robb: "let's just hide the back wave completely. this is not working out like i wanted. i was hoping to show a multi-tiered wave animation but it's not working"</p>
        </blockquote>
        <p>What shipped instead was the opposite of an animation. Those painted swell lines were static, and next to two rolling waves a static wave looks wrong. So they're washed out and blended into the water around them in the day scenes. Sometimes the fix is to take something away.</p>

        <h3>The second time it didn't make it</h3>
        <p>In December I tried again. If the ocean on the right could have several waves coming in, surely the cove on the left could. We spent an evening drawing them: first copies of the existing foam, then waves made from a formula. I called the results three arcs moving together, hard-shaped lines, and an object being dragged across the screen.</p>
        <p>Then we tried pictures instead: new images of the cove in calm and in wind, with their lines of surf carried in toward the beach. The calm one was nearly there. The windy one turned into stripes.</p>
        <p>So the original loop came back, the one I sat and watched in June, with a note explaining why each attempt failed, so that next time we'd at least fail at something new.</p>

        <h3>The third time</h3>
        <p>The third try started in another room. By the end of December the apartment had a balcony and a bedroom, and both look out over the same bay. This time I looked at the waves the way I'd look at the real thing, and said what was wrong with them one screenshot at a time. The far end ran straight on where the beach bends away. It moved too fast. A dark shadow ran ahead of it. It came to a point. And it was too big:</p>
        <blockquote>
          <p>Robb: "i don't want some thin line or anything, just think about how far it is, the buildings in that area. we need to size the wave appropriately"</p>
        </blockquote>
        <p>That turned out to be the answer. The houses on the far shore are about fourteen pixels tall, so a wave beside them can only be a few pixels deep. Things that far away also move slowly. And every wave takes the shape of the beach it is heading for, so instead of drawing curves, Claude traced the shoreline and moved that line out into the water.</p>
        <p>Then I looked back at the desk:</p>
        <blockquote>
          <p>Robb: "you did such an amazing job on the balcony and bedroom waves. why can't we do that for the office?"</p>
        </blockquote>
        <p>It was the same bay, so the same waves fit. The baked loop from June is retired, along with its four megabytes. Now there is one sea outside every window: a wave that breaks in the office is breaking at the same moment on the balcony and in the bedroom, and wind and storms make all of them rougher. I told Claude to ship it in words I mostly won't repeat here. One of them was "finally."</p>
      `,
    },
    {
      slug: 'ocean',
      label: 'Ocean',
      title: 'The Open Ocean',
      bodyHtml: `
        <p>The cove on the left had waves. The rest of the Pacific, filling the middle and right windows, was a photograph. Once the palms were moving properly, the still water behind them looked frozen.</p>
        <p>I gave this one a single rule: it had to look natural or not ship.</p>

        <h3>Only the photo moves</h3>
        <p>Nothing in the water is drawn from scratch. A small shader takes the photo's own water and lets it drift toward the shore. Two copies travel half a cycle apart and fade into one another, so there's never a jump, and the hand-over happens at different moments in different places, so there's never a pulse. It's the trick behind those photographs where only one thing moves.</p>
        <p>The first version drifted <em>along</em> the lines of swell. It was perfectly smooth and you couldn't see that anything was moving. The water runs right to left, toward the beach, and I had to correct that direction twice.</p>

        <h3>The surf</h3>
        <p>Drifting alone was too subtle. I wanted the white line to crash on the shore and fade. So swells now run in one behind another, and near the beach each one turns to white water that is eaten away behind the front until it dissolves.</p>
        <p>That exposed the foam already in the photograph. It sat on the beach and never left, while new foam came and went on top of it. A second version of the water was made with that painted foam filled in, blue all the way to the sand, and the shader fades between the two in time with each wave. The white line washes up, thins to blue, and builds again.</p>

        <h3>Edges</h3>
        <p>The water has to run right up to every trunk, frond and window post without touching them. For three rounds I sent screenshots of white patches that never faded, dead strips beside a palm, and pale outlines around the trees on the beach. Each fix for one edge broke another. What finally worked was throwing away all the special cases and having <em>one</em> soft cut-out decide what is water and what isn't, for every layer that touches it.</p>

        <h3>Rough weather</h3>
        <p>In wind and in storms the sea gets up: deeper bands of white, whitecaps further out, and now and then the wind tears the top off a wave and throws it toward the shore.</p>
        <p>That last one started with a mistake. I pointed at a soft plume over the dark water and said I liked the spray. It was the steam from the coffee mug. But I did like it, so now there is real spray. It starts only where a whitecap already is: after drawing each frame the ocean looks at its own picture, finds the whitest water, and throws the spray from there.</p>
      `,
    },
    {
      slug: 'photos',
      label: 'Photos',
      title: 'The Photo Gallery',
      bodyHtml: `
        <p>The "Take a Break" coffee mug on the desk routes to a photo gallery — Southern California coastline. The original gallery had a mix of photos from various locations that didn't all fit the visual brief.</p>
        <p>I asked for 25 photos of the SoCal coast, all in 3:2 landscape format matching the viewer dimensions. Some of the existing photos (numbers 2, 4, 8, 11-15, 19) already fit; we kept those nine and replaced the rest.</p>
        <p>The new set was sourced from Unsplash — Laguna Beach, Malibu, the cliffs in between. Each photo carries the photographer's name and their Unsplash username for credit, with the gallery rendering links to their profiles.</p>
        <p>Curating the new sixteen photos took several rounds. The first sub-agent dispatch I made for this came back with a 529 Overloaded error from Anthropic's API. I dispatched it again. Same error. So I just did it directly — parallel <code>WebFetch</code> calls to search Unsplash for landscape coast photos, parallel <code>curl</code> downloads, manually checking each for the right aspect ratio and visual fit. Sometimes the tools fail and you do the work the slow way.</p>
      `,
    },
    {
      slug: 'rocket',
      label: 'The Game',
      title: 'The Rocket Game',
      bodyHtml: `
        <p>There's a tiny spot on the desk surface — easy to miss, labeled <strong>GAME</strong> — and it's the one hotspot that doesn't take you to a <em>page</em>. Click it and the whole site gets out of the way: a playable arcade game fills the frame. Steer a rocket along the bottom, blast greyscale asteroids falling from the top, catch ammo capsules before they drop past you, chase a high score. There's an X in the corner to come back to the desk when you're done.</p>
        <p>And it has a history.</p>

        <h3>Three lives of one game</h3>
        <p>This game started years ago as a NativeScript/Angular mobile app. Later I rewrote it from scratch in Flutter — the canonical version, the one that runs on my phone, living in its own repository with its own game loop, its own asteroid physics, its own ammo rules. What you're playing here is the <em>third</em> incarnation: a faithful web port of that Flutter game, rebuilt in TypeScript to run in the browser.</p>
        <p>"Faithful" is the operative word. I didn't reimagine the game for the web — I ported the Dart game controller almost line-for-line. Same tunables, same fall speeds, same fragmentation math, same per-life ammo-capsule cascade. Large asteroids are worth 10 points and shatter into two mediums and a small; mediums are worth 50 and split into two smalls; smalls are worth 100 and the hardest to hit. Two lives to start, plus one every 10,000 points. Run out of ammo and you lose a life and refill to 25. All of it carried straight across from the Flutter source — the only thing I deliberately changed was bumping the asteroid speeds up 25% so the web version plays a touch hotter.</p>

        <h3>Canvas, not DOM</h3>
        <p>The rest of this site is DOM and CSS — clip-paths, transitions, keyframes. The game is the one place that approach would fall apart. Dozens of asteroids, lasers, explosion particles, and a hundred-plus parallax stars, all moving every frame? You don't animate that with CSS. You draw it.</p>
        <p>So the play area is a single HTML5 <code>&lt;canvas&gt;</code> driven by a <code>requestAnimationFrame</code> loop. Every frame: advance the asteroids, move the lasers, run the collision checks, age the explosions, spawn replacements, then repaint the whole scene from scratch. The rocket and the asteroids are drawn as <em>vector shapes</em> — there are no sprite images. The rocket is a handful of canvas paths in the same teal accent the rest of the site uses; each asteroid is a twelve-vertex polygon perturbed from a circle so every rock gets its own irregular silhouette.</p>
        <p>The HUD (lives and score), the ammo bar, and the on-screen control pad stay as DOM — they're text and buttons, and they should be crisp and tappable. So the screen is a hybrid: imperative canvas for the fast-moving game world, declarative DOM for the chrome around it.</p>

        <h3>The details that make a canvas game feel right</h3>
        <ul>
          <li><strong>It renders at device-pixel resolution.</strong> The canvas backing store is scaled by <code>devicePixelRatio</code>, so the vector rocket and asteroids stay sharp on a Retina display instead of going soft and blocky.</li>
          <li><strong>It survives a backgrounded tab.</strong> <code>requestAnimationFrame</code> stops firing while a tab is hidden; when you return, the first frame's time-delta is the entire gap. Left alone, that one frame would fast-forward every asteroid clean off the screen. So the loop skips a single delta after the tab becomes visible again, and caps any one frame at 100 milliseconds. The Flutter version had the identical problem with its <code>Ticker</code> — and the identical fix.</li>
          <li><strong>Two control schemes.</strong> On desktop you steer with the arrow keys and fire with the space bar. On touch, the on-screen pad mirrors the Flutter game's gestures exactly: tap a button to fire, hold it past a threshold to steer, double-tap to fire on the press. Keyboard and pad both feed the same movement flags the game loop reads.</li>
          <li><strong>High scores persist in <code>localStorage</code>.</strong> The Flutter app used the device's shared-preferences store; the web port uses the browser's — top ten, sorted, surviving across visits.</li>
        </ul>

        <p>Nobody needs an arcade game on a portfolio site. That's exactly why it's there. It's the same game I've now built three times across three platforms — because some things are worth keeping alive wherever you happen to land.</p>
      `,
    },
    {
      slug: 'night-sky',
      label: 'Night Sky',
      title: 'The Night Sky',
      bodyHtml: `
        <p>The night scene was the stillest of the four, and it shouldn't have been. Real night skies are the most alive thing you can look at through a window.</p>

        <h3>Stars</h3>
        <p>The brief: stars where it makes sense (there are clouds), slightly brighter higher in the sky and dimmer toward the horizon, subtle, twinkling the way real stars do. The first pass missed:</p>
        <blockquote>
          <p>Robb: "too cartoon-like! it needs to be more realistic. less stars."</p>
        </blockquote>
        <p>Realistic meant <em>fewer, smaller, and placed by the sky itself</em>. A Python script reads the night image and only puts a star where the pixel is open, dark sky, never on a cloud or a palm. Brightness falls off with height. Each star twinkles on its own slow, irregular cycle. Most visitors will never consciously notice them. They'll just feel the night is deeper.</p>
        <p>That held for months, and then the slider sent me back to the night scene again and again, and the stars were a field of evenly sized white dots. I gave Claude a photograph of a real clear sky over hills and asked for that.</p>
        <p>Now there are a great many small stars, a fair number of middling ones, and a few bright ones with a soft glow, spread evenly across the sky and dimming into the haze above the skyline. Around the moon its glow takes the small ones and only a few brighter stars show. They twinkle quickly and slightly, more near the horizon than overhead. Getting the count right took rounds of 'still too many' and 'now I don't see any by the moon.'</p>
        <p>And they move. I first asked for them to drift up and to the right, then up and to the left, then admitted I might have it all wrong and asked what a real sky would do. The window looks west over the Pacific, where the sun sets in the evening scene, and from San Diego's latitude the stars in the west are setting: sliding down and to the right at about 57 degrees. So that is what they do, at the real rate of 15 degrees an hour. You will not see them move. Look away for a few minutes and the sky has shifted.</p>

        <h3>Moonlight on the water</h3>
        <p>The night scene has a painted path of moonlight across the ocean. To make it shimmer, a copy of <em>just that path's bright pixels</em> sits exactly over the painted one, run through an animated turbulence displacement and blended with <code>lighten</code>. The glints slide and flicker, but the path itself never moves. It's the same kind of animated SVG filter I threw out for the palms, but this time it covers a thin strip of water instead of five crowns, and the strip is small enough to hold up.</p>
        <p>That shimmering copy is gone now. It needed its own cut-out in the night water, and the cut-out showed as a patch whenever the scene changed. The moon's path is simply part of the ocean, and flows with it.</p>

        <h3>A rare shooting star</h3>
        <p>The first shooting star slid a streak of fixed length across the sky, always at nearly the same shallow angle, like a tracer round. A real meteor appears at a point, draws out, brightens, and is gone. So now the light starts at a point and the tail runs in after the head. Each one falls away from a different spot high above the window, so some come nearly straight down and some slant well to the left or right. Most are short, faint and over in a third of a second; about one in six is a bright one. They live in a layer masked to open sky only, so a meteor passes <em>behind</em> the palms, window frames, and the curtain the way a real one would. One comes every minute or four. If you see one, you were patient.</p>
      `,
    },
    {
      slug: 'planes',
      label: 'Planes',
      title: 'The Planes',
      bodyHtml: `
        <blockquote>
          <p>Robb: "i want to have an airplane flying across the sky (from left to right) far off in the distance. it needs to leave a smoke (steam) trail that fades slowly behind it."</p>
        </blockquote>
        <p>The plane itself is tiny, a few pixels of silhouette, and the contrail is a constant-length wedge that widens and fades behind it. The whole flight is one <code>transform</code> animation, which keeps it on the compositor next to the palms, where nothing on the main thread can make it stutter. The lesson from the palm breeze paid for itself again.</p>
        <p>The look follows the time of day: a dark silhouette with a white trail by day, a warm gold trail at sunset (my suggestion was "should we make the trail more orange/yellow to match the scene?" and the answer was yes), and at night, blinking red and white navigation lights with only a faint moonlit trail.</p>

        <h3>Out from behind the curtain</h3>
        <p>The left edge of the window has a sheer curtain over it, and I asked whether the plane could start <em>behind</em> it and come into focus as it cleared the fabric. It can. A second, synchronized copy of the flight is drawn only on the far left, through an SVG filter that ripples it with the weave and blurs it, at reduced opacity. The two copies hand off in an eight-pixel band right on the curtain's edge, measured at the exact height the trail crosses. The first version made the trail behind the curtain far too obvious; it's now dimmed to almost nothing, so the jet emerges from the fabric and its trail grows in behind it.</p>
        <p>Window frames and the top of the monitor cut the flight with a clip path, so the plane passes behind them. The right-hand window frame needed tightening twice before there was no gap on either side.</p>

        <h3>The second plane</h3>
        <blockquote>
          <p>Robb: "is there a way to create another plane going from right to left that is a little higher in the sky and further away?"</p>
        </blockquote>
        <p>There is, and then there were rules. The small plane flies right to left, higher, smaller, with a shorter, thinner trail, and it takes five minutes to cross the sky because distant things move slowly. And:</p>
        <blockquote>
          <p>Robb: "i don't want both planes on the screen at the same time."</p>
        </blockquote>
        <p>So they strictly alternate. The big one flies on page load, like the birds. When it finishes, the small one follows 23 to 33 seconds later. When the small one finishes, the big one comes back after a minute and a half to two and a half. Each flight queues the other only when it <em>finishes</em>, and the timestamps live outside the component, so if a flight ends while you're reading the resume, the hand-off still happens when you come back.</p>

        <h3>Disappearing into blue sky</h3>
        <p>The plane flew across the palms, and it vanished behind them, which was right for the leaves and wrong for the sky between them:</p>
        <blockquote>
          <p>Robb: "the planes still look like they are magically disappearing in the 'blue' sky"</p>
        </blockquote>
        <p>The crown masks are rough outlines, and the sky gaps inside them were being treated as tree. The fix was to paint the four tall crowns a <em>second</em> time, on top of the plane, using a per-scene "fronds only" mask. A script gives every pixel an alpha based on how far its color is from the sky in that row: solid fronds are opaque, the photo's soft halo is partly see-through, and sky is clear. Each cover layer shares its palm's sway, so they move together. Now the jet slips behind the actual leaves and shows through every gap.</p>

        <h3>The banner plane that did not make it</h3>
        <p>I wanted an advertising plane towing a banner up the shore: <code>https://robbmorgan.com</code> in red letters. The first one was drawn, and too small to read as a plane. The second was a real photograph of a Piper Super Cub from a museum collection, cut out and towing a rippling cloth sign.</p>
        <blockquote>
          <p>Robb: "get rid of that plane. it looks too cartoonish"</p>
        </blockquote>
        <p>It is gone. A real photo of a plane is not the same thing as a plane that looks real in this scene.</p>

        <h3>The sailboat</h3>
        <p>The sailboat stayed. It is a public-domain photograph of a white sloop, cut out along a hand-traced outline, and it sets sail from behind the monitor as the page loads, then again every five to seven minutes.</p>
        <p>It was the whitest, sharpest thing in a soft picture, so it looked too big even though it was small. The fix was light, not size: the sun and the moon stand to the right in every scene, so the boat is lit from the right, shaded on the left, and hazed with the colour of the water around it. At sunset the sails go dusky and warm. At night it is a dark shape with a masthead light and a glow from the cabin.</p>
        <p>I drew its course in red on a screenshot: a band of water that fans out from the monitor's edge toward the lower right, so the boat sails from a small area into a larger one, toward you, growing slightly as it comes. Each crossing picks its own lane, some crossings come back the other way, and the hull lies along its lane while the mast stays upright. It rides the swell, pitches, and leans in the gusts; its sails fill and ease; on a windy day it sails half again as fast. In a storm it stays in port, along with the birds, the dove and the planes.</p>
        <p>Watching it pass behind the palm trunks and the window post showed that their cut-outs were two or three pixels too generous. The boat vanished early and reappeared late. Every edge it crosses is now cut to the trunk or the post itself.</p>
      `,
    },
    {
      slug: 'clouds',
      label: 'Clouds',
      title: 'The Clouds',
      bodyHtml: `
        <p>The clouds were part of the photographs too, and they were the hardest thing on the desk to set free.</p>

        <h3>Every way that did not work</h3>
        <p>The first idea was to slide the painted clouds across the sky. But the clouds in a photo stop at the window frame, and go behind palms, and behind the monitor. Move them, and you see where they were cut. We tried finishing the hidden parts: mirroring them, blending them, blurring them. I sent back a box, a cut-off cloud, a hard line, and a blur. I was not in favour of the blur.</p>
        <p>Next came clouds lifted from the mid-day picture and recoloured for the other times of day. They looked like cartoon versions of themselves.</p>

        <h3>An empty sky</h3>
        <p>The turn came from doing the opposite. Every background was repainted with <em>no clouds at all</em>, and the clouds became something laid over it. That gave us a clean sky to work with, and it fixed a flash as well: changing the time of day used to show the photograph's clouds for a moment before the moving ones arrived.</p>
        <p>Morning has long soft wisps up high and a few small puffs down low, each travelling at its own speed. At night the clouds are close to invisible until they drift near the moon, and then their edges light up. When one passes in front of the moon, its light on the water dims too.</p>

        <h3>The bank on the mountain</h3>
        <p>Mid-day has the big one, a bank of white cumulus rolling over the ridge. Nothing in it is a picture. It's generated live, lit from the side, with its billows changing shape as they travel.</p>
        <p>Getting it to behave took a long evening of small corrections. Two large heads always seemed to stand in the same two places, because every cloud was held to a minimum size and the outline of the bank never changed. The shapes seemed to change on the spot instead of moving forward. Clouds piled up against an invisible wall short of the window. Now and then one vanished in plain view, because the list of clouds was cut off at forty and there were a few more than that.</p>
        <p>Now they come from behind the curtain, roll forward and down the mountain, and get smaller as they go. They only ever arrive from off screen, and they only ever leave behind the window frame.</p>
      `,
    },
    {
      slug: 'weather',
      label: 'Weather',
      title: 'The Weather',
      bodyHtml: `
        <p>From the ideas list: live weather on the window. Rain as drops running down the glass, fog as marine-layer haze, wind pushing the palms harder. Every visit could look a little different. I asked to see it before deciding, with temporary buttons to flip between clear, rain, storm, fog, and wind.</p>

        <h3>The glass</h3>
        <p>Weather only belongs on the <em>glass</em>. Not on the frames, not on the curtain (which is inside the room), not on the books or the mug. So each time of day gets a hand-built mask of the window panes, and everything weather-related is drawn through it.</p>
        <p>Then I found the radio. It sits in front of the left window, and its carrying handle arcs up into the glass. The view <em>under</em> that handle is outside. Rain should fall through it. Fog should fill it. It took more rounds than anything else in this chapter:</p>
        <blockquote>
          <p>Robb: "the rain and fog should also be seen under the radio handle!!!!!!"</p>
          <p>Robb: "make certain the rain can be seen falling in the space between the radio and window frame."</p>
          <p>Robb: "the 'weather' area should follow the line of the top of the radio better. it looks wobbly"</p>
        </blockquote>
        <p>Every round was a screenshot with a red circle on it and one more correction to the mask. The final mask runs at full strength right up to the traced edge of the curtain, faintly behind the sheer fabric, with the radio's body and handle cut out exactly.</p>

        <h3>Rain and storm</h3>
        <p>Rain is a canvas. Drops bead on the glass, grow, and eventually run down as teardrops, leaving a clear trail of water that dries over about four seconds. Only the trail's two edges catch the light, one bright and one dark, the way a real water trail does. The first trails were too strong and had to come way down. Behind the drops, the view goes grey and soft through wet glass, with distant streaks of rain falling over the bay.</p>
        <p>Storm started as the same rain blown sideways: the streaks slant left to right with the wind and the drops on the glass are pushed diagonally. The palms sway harder and faster in a storm and in plain wind. That was not enough. A storm at noon still looked like a sunny day with rain on the window.</p>
        <p>So the storm got its own sky. Two soft decks of dark cloud drift left to right, whiter in the morning, a blue-ish white at mid-day, darker in the evening. The whole view outside dims, and so does the room, because less light is coming in. My first pass at the mood simply turned everything outside grey:</p>
        <blockquote>
          <p>Robb: "don't remove the color outside!"</p>
        </blockquote>
        <p>Fair. Now only the sky goes grey. The hills, the town and the ocean keep their colour, just muted: the mid-day sea is less blue and the sunset loses most of its orange. The far shore fades into mist.</p>
        <p>Then lightning. Flashes inside the clouds come every eight to twelve seconds, a bolt you can actually see every eleven to fourteen, and about twice a minute a burst of three to six strikes in a row. A bolt is never a straight line down: it leans, kinks and forks, and about half of them run across the clouds and never come down at all.</p>
        <p>At night, lightning behind the palms doesn't light them up. It shows them black against the sky, so black copies of the crowns and trunks sit above the storm and appear for exactly as long as the flash. By day the same copies turn pale and the palms glow a little from the side nearest the strike.</p>
        <p>Some things had to go. A storm at night has no moon, but the moon and its long reflection are painted into the night scene, so a layer clamps that side of the sky and water down to their ordinary dark. The stars stay hidden in a storm, and in rain and fog too. And nothing flies: no black birds, no planes, and no dove. If the dove is on the sill when the storm breaks, it leaves.</p>
        <p>I also tried giving the clouds real shape, with generated cloud cells. They looked like blotches and were pulled within minutes. The soft deck stayed.</p>
        <p>The curtain was its own problem. In rain, I wanted the whole outside view seen <em>through</em> the curtain softened too, but no drops on the fabric. So rain uses two masks: one for the overcast that covers the full curtain, including the part behind the succulent, and one for the drops that stops exactly at the curtain's edge.</p>

        <h3>What it sounds like</h3>
        <p>A silent storm felt like television with the sound off. So rain patters on the glass, wind rises and falls, and thunder rolls, all of it muffled, because you're indoors. None of it is a recording. It's made in the browser as you listen. (Browsers don't allow a page to make noise until you've clicked or typed something, so the storm starts out quiet.)</p>
        <p>The thunder follows rules. A bolt that comes down to the land or the sea is loud, and you hear it at once. Lightning that only runs through the clouds makes no sound. A flash with no bolt is somewhere far off, so the rumble arrives a couple of seconds later. And one strike in every burst is right on top of you.</p>

        <h3>The power flickers</h3>
        <p>Every three to five minutes, a bolt you can see takes the power with it. The monitor drops out, stutters, and comes back. The radio's dial goes dark and the music cuts out with it. The room dims, and so does the photo in the frame.</p>
        <p>The phone stays lit. It's on its own battery. That was an obvious thing to say out loud and a fussy one to build, because the darkness has to go right up to the edge of the phone's screen and stop there. The first version left a thin rim of lit desk around it.</p>

        <h3>Fog</h3>
        <p>The first fog was banks drifting along the shore. That wasn't it:</p>
        <blockquote>
          <p>Robb: "i'm talking the entire sky. i shouldn't see clouds. barely see the mountains. including the mountain outline behind the curtains."</p>
        </blockquote>
        <p>The fog now socks in the whole sky, thinning below the skyline, with banks drifting on the ridge and the shore. The hard part was behind the curtain. You can't fog the curtain, because it's in the room. So the curtain's view of outside is baked: below the ridge, the soft background seen through the weave is lifted to the sky's brightness, and the fine weave detail (which shows buildings and hillside through it) is replaced with weave borrowed from above the ridge, shifted along the leaning folds and eased in over 40 rows. Copying whole rows left seams. Not easing left seams.</p>
        <p>The fog layer also had a blur on it at first, and that blur smeared the window frames into a stair-step. The blur is gone. And the Christmas lights around the monitor are now drawn <em>after</em> the weather, because they're inside the room, and fog had been washing them out.</p>

        <h3>Whose weather?</h3>
        <p>I originally pictured the visitor's own weather. Then I changed my mind:</p>
        <blockquote>
          <p>Robb: "the current weather should be based on the current weather in San Diego California - not the user's location."</p>
        </blockquote>
        <p>It's my desk, so it's my weather. Everyone sees the same live San Diego conditions, pulled from Open-Meteo (free, no key), mapped from the weather code and wind speed to clear, rain, storm, fog, or wind, and cached for half an hour. The temporary buttons became a permanent row in the scene picker behind the Scene button, so you can still see a storm on a sunny day.</p>
        <p>The same reasoning later took the clock. The scene, its light and the monitor's clock all follow San Diego time now. It's my desk.</p>
      `,
    },
    {
      slug: 'dove',
      label: 'Dove',
      title: 'The Dove',
      bodyHtml: `
        <p>This one started as a seagull, and the seagull is the reason everything on the desk is now made from real footage.</p>
        <p>The idea from the list was a gull that occasionally lands on the windowsill and looks around. I had a specific picture: outside the window, near the coffee mug, and <em>lower</em> than the desk, because the sill really is lower than the desk. Fly in, land, look around, leave.</p>
        <p>The first gull was drawn. It did not go well. My reaction opened with a word I won't print here, and ended with:</p>
        <blockquote>
          <p>Robb: "everything on this site is realistic. you need a real seagull for this"</p>
        </blockquote>
        <p>Harsh, but true, and that sentence became a rule for everything that came after it.</p>

        <h3>Real footage, and its edges</h3>
        <p>So we went looking for real video: birds on green screen, cut out frame by frame in Python and baked into animated WebPs. The landing got a lot better and a lot more argued over. The flapping needed to be slower in flight and rapid on landing. The bird faded out mid-air and faded back in already sitting, which read as a cut, so now it drops just below the sill and pops up into place.</p>
        <p>Then the edges. Green-screen keying leaves halos, dark fringe between the wings, background between the legs. I went through the hover frames one by one ("frame 1, 2, 3, 11, 13 and 14 needs cleaned up"), and every round of cleanup took a little more bird with it:</p>
        <blockquote>
          <p>Robb: "nope! we need to get a better video of the gull. this isn't working out. i feel like we are just removing more and more of the gull"</p>
        </blockquote>

        <h3>The pivot</h3>
        <p>I found a set of white dove clips on Pixabay and asked to try them for the flight. The first look:</p>
        <blockquote>
          <p>Robb: "i LOVE the flight in!"</p>
        </blockquote>
        <p>So the visitor became a white dove. For a while it was a dove flying in and a gull sitting on the sill, and I asked for the gull's grey to be whitened, naturally. It came back looking painted, and I said so, and it went back. Then we found a real white dove on green screen standing still and replaced the gull entirely. Its sitting loop is one continuous clip, eased from its end back onto its start; swapping separate poses made the head jump.</p>

        <h3>Landing with purpose</h3>
        <p>The landing is about seven seconds. The dove comes in on a diagonal from high up and off to the side with more room, growing as it approaches, brakes short of the sill, pulls up, hovers, then drops in toward the glass. What I kept saying was that it had to look like it <em>meant</em> it:</p>
        <blockquote>
          <p>Robb: "it needs to appear as if the bird is flying down toward the window with purpose."</p>
        </blockquote>
        <p>That meant the wingbeat only ever gets faster, never slower. A bird braking to land flaps hard. The frames run at 22, then 17, then 12 hundredths of a second per wingbeat, and there's a floor I didn't know existed: browsers play animation frames of 10 ms or less at 100 ms, so a frame that was supposed to be "faster" would suddenly be ten times slower. The fastest frames are 11 ms.</p>
        <p>The end of the landing took the most rounds. It dropped too straight. It dropped too far. It looked like <em>a video being moved down</em>, not a bird landing. And there was a pause on the last frame, the wings frozen for a beat before the sitting dove appeared:</p>
        <blockquote>
          <p>Robb: "we need to get rid of that pause COMPLETELY. i should barely (if at all) see the wings completely still."</p>
        </blockquote>
        <p>The fix was to stop <em>holding</em> anything. The flying head ends exactly where the sitting head begins, and the sitting dove replaces it in the same render.</p>

        <h3>The take-off</h3>
        <p>Double-tap the glass and the dove takes off. The flight away looked right in speed and direction but showed the bird in profile, and a bird flying away from you should show you its back. The only back view I could find was a 3D render on black, and I'd said earlier I didn't think it could be made to look real. We tried anyway: keyed by brightness, graded to the real dove's warm white, softened, and given a little grain to sit with the footage. It needed to be whiter. And then:</p>
        <blockquote>
          <p>Robb: "the moment i double tap (at the start of the take off), i was wanting craziness!"</p>
        </blockquote>
        <p>So the take-off opens with a burst of panic: rocking 35 degrees each way about 14 times a second, with jolts, dying away in the first half of the flight while it bolts out, away, and down below the sill in one unbroken motion. Every earlier version had a pause somewhere, at the furthest point out, or at a pivot, and each pause was removed. The bird was just scared. Scared birds don't pause.</p>
        <blockquote>
          <p>Robb: "PERFECT!"</p>
        </blockquote>

        <h3>Living in the scene</h3>
        <p>The dove perches anywhere from the monitor to the mug, always at the same height, so behind the books it's partly hidden. The window frames, the leaning mullion, the book stack, and the <em>tilted</em> rim of the mug are all traced into a mask so the dove is always behind them. Tap the glass once and you'll hear a knock and the dove hops and lifts its head toward the tap. Twice and it's gone. It visits at night too, darkened and cooled to the moonlight, and in the evening it got a soft warm tint after the first grade came out too dark and too orange. It also remembers: leave the desk while it's sitting and come back in time, and it's still there.</p>
      `,
    },
    {
      slug: 'seasons',
      label: 'Seasons',
      title: 'The Seasons',
      bodyHtml: `
        <p>It started with one string of lights. In mid-December I sent a photo of big old-fashioned C9 Christmas bulbs and asked for them around the monitor, "just temporary until after the holidays." They go all the way around the screen but tuck <em>behind</em> the sticky notes at the bottom, and they twinkle at random.</p>
        <p>Then I asked the question that turned one decoration into a system:</p>
        <blockquote>
          <p>Robb: "let's also tag the christmas lights so i can tell you to enable/disable them during the season. and as we add other seasonal things, we need to make them enable/disable aware"</p>
        </blockquote>

        <h3>Tags, themes, and windows</h3>
        <p>Every seasonal touch on the desk is now registered under a short tag in one file, <code>seasonal.ts</code>, and belongs to a theme: Christmas, New Year's, St. Patrick's Day, the Fourth of July, Halloween, or Thanksgiving. Each theme has a date window, and each tag has a mode: <code>auto</code> (show it inside the window), <code>on</code>, or <code>off</code>. No component checks a date on its own. So "turn the Christmas lights off" is a one-word change and a deploy.</p>
        <p>Christmas grew fast. Warm white lights in the crowns of the three tall palms, night only. My first request was vague enough that they went on the trunks; once they were up in the fronds, I asked for the trunk lights back, just thinner. The bulbs live <em>inside</em> the swaying crown layers, each one tied to the branch it sits on, so they toss with the fronds. The radio plays a Christmas playlist instead of its usual music, and I pruned it by ear: one song went because it had ten seconds of silence at the end, a few more because I didn't like them, and eventually the whole list was replaced with instrumentals. And because nobody knew the radio played music at all, the radio now pulses three times on your first visit, as a hint.</p>
        <p>"Until after the holidays" turned out to mean the 25th. On December 26 the lights come down and the carols stop, and the desk is just a desk until New Year's Eve.</p>

        <h3>The scene picker</h3>
        <p>The keyboard on the desk used to open a single row of time-of-day buttons. Now a Scene button in the corner does, in any room, and it's three rows: weather, time of day, and season, with a None option that turns every decoration off and puts Bach back on the radio. The panel got a redesign along the way, slightly see-through, with buttons that are rounded rectangles instead of ovals. I liked those buttons so much that every pill on the site was restyled to match.</p>
        <p>Your picks now stick. Choose night, fog, and Halloween, go read a novel, come back, reload the page, and it's still a foggy Halloween night. Only "Back to live" in the panel returns the desk to the real date, time, and San Diego weather. Getting there took a few rounds of me reporting that the season didn't come back the way time and weather did.</p>
        <p>The Time row has since become a slider over the whole day, with a dot marking San Diego's time right now, and the panel's header shows the live San Diego time and weather. The story of that is back in the Time of Day chapter.</p>

        <h3>Fireworks</h3>
        <p>New Year's Eve and the Fourth of July share a fireworks show over the bay in the left window, after sunset. Rockets rise from the shoreline and burst as peonies, chrysanthemums, willows, rings, and crackle shells, with gravity, drag, glow, and a flash that lights the sky. They're limited to the open part of the left pane, softened where you see them through the curtain, and reflected on the water:</p>
        <blockquote>
          <p>Robb: "is there a way to show reflections off the water where appropriate?"</p>
        </blockquote>
        <p>Yes: a third canvas, masked to the water, with the reflection rippling. New Year's burns gold, silver, and green. The Fourth is red, white, and blue. The show starts at sunset, San Diego's real one for that day. On December 31 it runs until 5 in the morning, and on the Fourth until midnight.</p>

        <p>You hear them the way you'd hear a show from inside a house: a soft thud a moment after each burst, because sound is slower than light. The show remembers itself, too. Click into another page while it's running and it carries on, quieter and duller, as if you had walked into the next room. Come back and the sky is already full.</p>

        <h3>The Fourth of July</h3>
        <p>A desk flag in the succulent pot, red, white, and blue bunting out on the balcony, Sousa on the radio. The flag has a story. I gave Claude a photo of the flag I wanted. It drew one instead:</p>
        <blockquote>
          <p>Robb: "WHAT??? are you serious? i gave you an image to use."</p>
        </blockquote>
        <p>The flag on the desk now is that photo, cut out of its white background, with the stick's base slipping behind the real leaves of the plant. Later it became three flags fanned in the pot. The bunting is pleated fabric in swags with rosettes, run through a cloth filter so it doesn't look drawn. It first hung across the top of the office window. Once the desk had a whole apartment around it, the bunting moved outside, along the edge of the balcony's roof, where each swag swings in the same wind that moves the balcony's plants.</p>

        <h3>Light from the window</h3>
        <p>The Fourth is where I noticed the decorations didn't belong to the room's light. They looked pasted on, especially in the evening. So every seasonal piece now follows one lighting rule: it's lit from the window behind it. Soft shade by day. One shared warm sunset grade in the evening. Dark at night, and for things inside the room, night is a <em>darker evening</em>, not grey. Anything sitting on the desk casts a shadow, and the light comes in from the right, so shadows fall to the left. The coffee mug's shadow became the reference for everything after it.</p>

        <h3>New Year's</h3>
        <p>Blue Danube and Auld Lang Syne on the radio, and fireworks over the bay. There used to be more. A tinsel garland was built first and retired when a gold "HAPPY NEW YEAR" letter banner, cut from a photo I supplied, replaced it across the middle window. A bouquet of foil balloons, also from my photo, was tied to the succulent, the strings running down into the plant and the real leaves drawn back over them. The banner and the balloons have since come down too.</p>
        <p>The monitor counts down. All day on December 31 its clock reads the time left until <em>your</em> midnight, and from 23:59:50 the screen shows a big glowing 10, 9, 8 down to 0, then "Happy New Year" and the year for two minutes while the night fireworks run one long finale. During the countdown the monitor's hotspots and the type-to-open terminal are locked, so nobody accidentally clicks away from it.</p>
        <p>There were also party hats. Two hats and a party blower on the desk between the resume and the phone. They looked like they were floating. I said so. They got a heavy shadow underneath, which made them look <em>more</em> like they were floating. I pointed at the coffee mug's shadow as the reference. Several rounds later:</p>
        <blockquote>
          <p>Robb: "just lose the hats and blow thing ... moving on..."</p>
        </blockquote>

        <h3>St. Patrick's Day</h3>
        <p>Green vinyl shamrock clings on the office window and on the balcony's sliding doors, slightly see-through and lit by the time of day. Slide the doors open and the shamrocks go with the glass. On the radio, "Irish music of course": The Irish Rover, Minstrel Boy, Garryowen.</p>

        <h3>Thanksgiving</h3>
        <p>A garland of real autumn leaves along the edge of the balcony's roof, built from photos of a maple leaf and a red oak leaf in three colors each, turned, mirrored, and foreshortened at random. It's backlit: glowing by day, orange-gold at sunset, a dark silhouette at night. It swings in the wind like the bunting, and the leaves flutter on their own. Like the bunting, it started out on the office window. Falling leaves outside the window were tried and rejected. Maple leaves don't fall past palm trees in Southern California.</p>
        <p>The pumpkin on the book stack took the most care of any decoration. Several versions were rejected, including a top-down mini pumpkin and a cluster with a gourd. The one that stayed is a photo I supplied, and I wanted it <em>unmodified</em>. The thin light outline left from its white backdrop is removed by recoloring just the outer edge from the pumpkin just inside it, without touching the shape. Then the light: a shade layer on the pumpkin's left side modeled on the terracotta pot by the curtain, and a shadow on the book modeled on the coffee mug's, spreading left along the cover and carried right out to the book's front edge, where I drew a red line to show it.</p>

        <h3>The music</h3>
        <p>Every holiday playlist is either public domain or mine. The Christmas, New Year's, St. Patrick's, Fourth of July, and Thanksgiving tracks are US military band recordings, which are works of the federal government. The sources for each are written down next to the files. One Thanksgiving song, "This Land Is Your Land," was skipped because the song itself is still under copyright. Halloween is different, and it gets its own chapter.</p>
      `,
    },
    {
      slug: 'halloween',
      label: 'Halloween',
      title: 'Halloween',
      bodyHtml: `
        <p>Halloween is the theme where the desk stopped just <em>looking</em> at you and started coming at you.</p>
        <p>It begins quietly. The monitor's light strand turns orange and purple. The picture frame swaps my portrait for a ghoulish version of the same photo: violet hair, pale green-grey skin, sunken eyes, a green glow behind me, recolored from a hand-traced outline of my head and hairline. And the radio plays ten Halloween tracks I made myself in Suno. I asked Claude to find some classic Halloween music, then realized I had something better, and dropped a folder of my own songs into the project.</p>

        <h3>The web and the spider</h3>
        <p>The first pass had a drawn web, a drawn spider, and drawn bats. All three were rejected in one message, and the bats were described in terms I won't repeat. Drawn things kept failing on this desk for the same reason the seagull did.</p>
        <p>The web is now a real photo of a dew-covered orb web, keyed out and faded at the edges, with its anchor threads running naturally down to the bottom of the window, sitting in the right-hand pane. It needed to be visible in every scene but subtle by day: a light grey, barely there, until night.</p>
        <p>The spider is cut from video of a real garden spider. It rests at the hub, and now and then it really <em>walks</em> out along the silk, pauses, and walks back. The first version slid the spider image across the web, and:</p>
        <blockquote>
          <p>Robb: "don't just move the spider image. make it look like it's walking if anything!!!"</p>
        </blockquote>

        <h3>The jump</h3>
        <p>Then I asked for the scare:</p>
        <blockquote>
          <p>Robb: "can we make it so if i double-click the spider, the spider jumps toward me (in a scary way) and when it jumps forward it gets bigger."</p>
        </blockquote>
        <p>Double-click the spider and a scream plays. It crouches, then lunges out at you and down, swelling in under half a second until it fills the right half of the screen. It holds there, twitching, for a second and a half, and it's gone. A moment later the spider fades back in at the hub as if nothing happened. (An early version jumped to the center of the screen. It should come <em>straight at you</em> from where it is.)</p>
        <p>The jumping spider can't be the walking one: a spider on a web is seen from the side, and a spider jumping at you has to face you. So it's a different image, a black spider I supplied, cut off white and split by a script into a body and eight separate legs. Each leg swings around its own hip in an alternating gait, so the legs flail the whole way. The hard part was the hips. Swinging legs open gaps where they meet the body. So a solid black underlay covers the hip zone, each leg carries a black stub that runs in under the body, and the script composites every leg at both extremes of its swing over white to prove no gap ever shows.</p>

        <h3>The ghost</h3>
        <p>A white vinyl ghost cling with an orange "BOO!" sits on the left sliding door of the balcony. It started on the office window. Double-click it and a howl plays and the ghost peels off the glass and flies at you, swaying, see-through and glowing, growing about nine times its size and fading away without ever stopping. The "BOO!" stays on the glass. The cling fades back in afterward.</p>
        <blockquote>
          <p>Robb: "the ghost should not pause when it tilts. it should be smoother"</p>
        </blockquote>
        <p>That pause taught me something about CSS animation. Easing in CSS applies <em>per keyframe</em>, so a path with several keyframes and an ease on each one slows to a near-stop at every keyframe. The fix is to give the path, the growth, and the fade each one single animation, and to drive the sway with its own sine-paced animation on top.</p>

        <h3>The bats</h3>
        <p>Eight black vinyl bat clings on the balcony's sliding doors, at different sizes and angles. They began as five above the monitor. Double-click any one and you'll hear squeaks and wing flutter, synthesized from scratch in Python, and all eight peel off the glass and fly at you, fanning out and down, staggered. Each bat's wings are the same shape clipped into two halves that flap at the shoulders. They stay solid black until they're nearly full size, then fade while still flying.</p>
        <p>One detail ties the scares back to the rest of the desk. The double-clicks are caught at the page, not on the decorations, so the glass underneath still knocks, in the office the dove still hears it, and the cursor never changes to give the secret away.</p>
      `,
    },
    {
      slug: 'veil',
      label: 'Veil',
      title: 'The Loading Veil',
      bodyHtml: `
        <p>Here's a problem I didn't see coming.</p>
        <p>When you navigate from a content page back to the desk, Angular remounts the Landing component. The desk PNG is in cache, so it loads fast — but not instantly. The dynamic elements (birds, monitor code typewriter, notification image, coffee steam, hotspots) mount and start animating immediately. For a brief moment — maybe 50ms, sometimes more on a cold cache — you'd see those dynamic elements animating against a <em>black background</em> before the desk PNG painted.</p>
        <p>Birds flying through nothing. A blurred VS Code overlay floating in void. It looked broken for that single beat.</p>
        <p>The fix was a "veil" — an opaque <code>&lt;div&gt;</code> matching the page background color, layered above all the dynamic content but below the inset-shadow pseudo-element. The veil is visible while the desk image loads. Once the <em>real</em> desk image fires its <code>(load)</code> event (gated on the loaded slot's <code>src</code> actually matching <code>sceneSrc()</code>, to prevent the blank data-URL seed from prematurely flipping it), the veil fades to opacity 0 over 600 milliseconds. Everything is revealed at once — the desk PNG plus all the dynamic elements that have been quietly mounting underneath.</p>
        <p>The user-facing effect: you click "home," there's a brief dark hold, then the whole scene fades in cleanly. No more flash of disconnected dynamic elements against a black background.</p>
        <p>This is one of those changes that takes thirty lines of code and takes the perceived quality of the site from "polished" to "feels like a real production."</p>
      `,
    },
    {
      slug: 'smooth',
      label: 'Smooth',
      title: 'Keeping It Smooth',
      bodyHtml: `
        <p>By the end of December the desk had an ocean, clouds, palms with separate branches, rain, lightning, birds, planes, a boat, a dove and a phone that opened its own apps. I asked the obvious question:</p>
        <blockquote>
          <p>Robb: "do we have too much animations on the screen now? is it slowing things down? can we improve the code/logic/functionality without changing the experience for the user?"</p>
        </blockquote>

        <h3>Measure first</h3>
        <p>The answer was no, not too many, but some of them were wasting a great deal of work. So before anything was changed, everything was measured, with each layer switched off in turn to see what it cost.</p>
        <p>The surprise was <em>where</em> the cost was. The palms' motion is handed to the graphics card, which is why it's smooth. But every time any script asks the browser for a frame, the browser goes over every running animation as well, and there are well over a hundred on the palms alone. The sky, the ocean, the surf and the rain were each asking for a frame on every refresh of the screen, 120 times a second on my laptop. The sky only draws 15 times a second. The surf, back then, had 12 pictures a second.</p>
        <p>Now they share one clock. Each layer says when it next has something to draw, and in between nobody asks for anything.</p>
        <p>A few of the other finds were almost funny. The plane's two blinking lights, a pair of dots, were making the browser redo the page on every refresh, all night. The fireworks were running every night of the year, with no fireworks. The black palms that appear for half a second of lightning were being animated through the entire storm.</p>
        <p>With those fixed, the browser's main thread does about half the work it did in Chrome: from 32 percent of a processor core to 16 on a clear day, and from 95 to 54 in the middle of a storm.</p>

        <h3>The dove noticed</h3>
        <p>Every check said nothing looked different. Then I double-tapped the window:</p>
        <blockquote>
          <p>Robb: "the way it scurries away now looks different. weird. it use to look more natural"</p>
        </blockquote>
        <p>The dove's wings are an animated picture running at about ninety frames a second, and the browser moves a picture like that along in step with the page. We had just slowed the page down. About a third of the wingbeats were being skipped, unevenly, in a flight that lasts less than a second.</p>
        <p>The first film of it showed no difference at all, because <em>filming</em> the page made it run at full speed again. Counting the wing pictures instead of watching them found it. The page now goes back to full speed whenever the dove is in the air, and slows down when it lands.</p>

        <h3>Safari</h3>
        <p>For most of this project the checking was done in Chrome. Then I opened the desk in Safari. The dove sat in front of the books instead of behind them. The fireworks dragged the whole scene down to a few frames a second. The jumping spider was a blur.</p>
        <p>None of those were mistakes, exactly. They were three things Safari does differently: it ignores a certain kind of mask, it works out certain filters on the processor instead of the graphics card, and it draws a small picture once and then stretches it. Each needed its own way around. The spider, for example, is now drawn at its full, terrible size and shrunk down to sit on its web.</p>
        <p>The last one was the strangest: a black box around the surf in the left window. Safari's image decoder was handing back every frame of the waves with the see-through parts filled in solid black. The test browser that stands in for Safari couldn't show it, because it doesn't have that decoder at all. The page now asks, once, whether the browser keeps the see-through parts. If it didn't, the waves played as an ordinary moving picture, and Safari showed that perfectly well. (Those waves have since been replaced, and the workaround went with them.)</p>
      `,
    },
    {
      slug: 'palette',
      label: 'Palette',
      title: 'The Three-Tier Color Palette',
      bodyHtml: `
        <p>This was the most back-and-forth chapter of the whole project, and the final result is the most invisible.</p>
        <p>The content pages — Resume, Novels, Code, etc. — needed a typographic palette that worked across all of them. Cream background, walnut text, warm accents. I started with <code>--parchment</code> as the page background and moved on.</p>
        <p>Then I realized the title cards (the sticky page header that minimizes on scroll) and the content cards (the individual novel covers, music albums, etc.) were all the same parchment color as the page background. There was no visual hierarchy. The cards blended into the page.</p>
        <p>What followed was a multi-day negotiation about exactly how dark each shade should be.</p>

        <blockquote>
          <p>Robb: "we need to lighten the colors for the background and the title cards on all the content pages."</p>
          <p><em>Done. Brightened both.</em></p>
          <p>Robb: "the title cards can be a little more darker - it's blending into the background too much"</p>
          <p><em>Made them slightly darker.</em></p>
          <p>Robb: "more! it doesn't look like it changed much"</p>
          <p><em>Darker still.</em></p>
          <p>Robb: "way too much! anything in between?"</p>
          <p><em>Backed off to a midpoint.</em></p>
          <p>Robb: "now let's separate the title cards from cards within the content area. they should be lighter than the title cards."</p>
          <p><em>Three tiers now — page background, content cards, title cards.</em></p>
          <p>Robb: "the cards on the pages should be half way between the title cards and the page background"</p>
          <p><em>Computed a literal arithmetic midpoint between the two hex colors.</em></p>
          <p>Robb: "the novel (content) card should be half way between the title and background colors. THEY ARE NOT! and this needs to be applied to ALL content pages"</p>
          <p><em>Audited every section page and fixed the ones that were still using the old token.</em></p>
        </blockquote>

        <p>The final palette, frozen as CSS variables in <code>styles.scss</code>:</p>

        <table>
          <thead>
            <tr><th>Token</th><th>Use</th><th>Hex</th></tr>
          </thead>
          <tbody>
            <tr><td><code>--parchment</code></td><td>Page background (lightest)</td><td><code>#f8efd8</code></td></tr>
            <tr><td><code>--parchment-card</code></td><td>Content cards inside a page (midpoint)</td><td><code>#ece1c4</code></td></tr>
            <tr><td><code>--parchment-soft</code></td><td>Title cards + inactive pill buttons (darkest)</td><td><code>#e0d3b0</code></td></tr>
          </tbody>
        </table>

        <p>The midpoint isn't aesthetic; it's <em>arithmetic</em>. Average each RGB channel of the lightest and darkest tokens and you get the midpoint exactly. The eye reads the hierarchy: darkest = sticky title, mid = content card, lightest = page background. It's the kind of small thing that makes the page feel composed.</p>
        <p>I lost more hours on this color negotiation than on most of the animation work. There's no algorithm for "is this dark enough yet." You just have to look at it and decide. And then your collaborator disagrees, and you adjust, and they disagree again. Eventually you land somewhere that feels right to both of you.</p>
      `,
    },
    {
      slug: 'details',
      label: 'Details',
      title: 'The Things You Don\'t See',
      bodyHtml: `
        <p>These are the touches that don't have stories of their own but deserve mention.</p>
        <ul>
          <li><strong>Inset drop shadows</strong> on the left and right edges of the scene falling <em>inward</em> toward the desk. Pseudo-element rather than a box-shadow on <code>.scene</code> itself because the scene image fills the container at full opacity and would paint over a plain inset shadow. Small detail, real depth.</li>
          <li><strong>The mobile-apps hotspot</strong> is a four-sided polygon with rounded corners drawn as quadratic Beziers in SVG path notation, mimicking the corner radius of an iPhone. The other rectangular-ish hotspots use straight polygons because their objects have sharp corners.</li>
          <li><strong>The radio's audio toggle</strong> plays nine Bach-style pieces I made with AI, shuffled for each visit, via a service that persists playback state to <code>sessionStorage</code>. Click the radio, music starts; navigate away, navigate back, music keeps playing. The radio face also has a soft brass-colored glow that pulses while the audio is playing, clipped to the captured parallelogram of the radio's face panel. Since almost nobody guessed the radio played anything, on your first visit it now pulses three times, lighting up and reading "ON," as a hint.</li>
          <li><strong>The picture frame</strong> on the desk has a portrait of me, masked to the frame's actual skewed polygon shape. The portrait has time-of-day variants that subtly shift to match the scene lighting: slightly cooler in evening, much darker in night. It darkens with the room in a storm, and in October it isn't quite me.</li>
          <li><strong>Nothing on the desk can be selected.</strong> I double-tapped the window to scare the dove and the browser selected it, so it flew off inside a blue box. Text selection, image dragging and the long-press menu are now off for the whole scene.</li>
          <li><strong>The sticky page header</strong> on every content page uses a <code>min-height: calc(100dvh + 20rem)</code> rule on the SectionShell wrapper. Without it, short pages would oscillate between minimized and expanded as the header shrunk the document height, then expanded back, then shrunk again. There's also a global <code>* { overflow-anchor: none }</code> rule that prevents Chrome and Edge from stuttering the sticky header. Both rules look like nonsense out of context. Both are load-bearing.</li>
          <li><strong>The mobile fallback</strong> swaps the whole desk scene for a tap-to-cycle scene strip and a vertical link list. The cinematic version doesn't work below 760px — the polygons depend on the wide aspect ratio.</li>
          <li><strong>The scene fade behavior</strong> is asymmetric: there is no fade-IN when you arrive at the desk view. The scene shows hard. The fade-OUT happens only when you click an object to navigate away. The <code>.opening</code> class is added just before <code>router.navigateByUrl()</code> fires, and a CSS rule transitions the scene's opacity to 0 over the duration of the route change. Fade-in on every arrival would add latency without adding meaning; fade-out on departure punctuates the transition.</li>
          <li><strong>Old links still work.</strong> Two sections were renamed so their URLs match their labels on the desk: <code>/web-apps</code> became <code>/code</code> and <code>/blog</code> became <code>/thoughts</code>. The old paths redirect, because they're in Google's index and in whatever anyone ever linked. Both pages also take deep links now, so a specific topic or essay part can be shared directly.</li>
        </ul>
      `,
    },
    {
      slug: 'process',
      label: 'The Process',
      title: 'The Process & What I Learned',
      bodyHtml: `
        <p>I lost count of how many times we deployed. The deploy script (<code>deploy.sh</code>) takes about 75 seconds end-to-end — build, zip, upload, restart. I'd guess fifty deploys, maybe sixty. Every color tweak, every polygon adjustment, every bird-timing change rode out to Azure through that script.</p>
        <p>I lost count of the iterations on the bird animation alone — at least seven distinct passes, each one fixing something the previous pass hadn't fully solved.</p>
        <p>I lost count of the times I described what I wanted in three different ways before the implementation finally matched the picture in my head. "More billowy." "Darker — but not THIS dark." "It needs to look like the screen is bleeding through, but not THIS much bleeding through." There's no shared vocabulary for the difference between <em>not enough</em> and <em>too much</em>. You just have to keep refining until both of you nod.</p>
        <p>I lost count of the hours.</p>
        <p>What I haven't lost count of is the number of times I sat back, looked at the scene, and saw it just <em>work</em> — the birds arcing past behind the monitor, the steam billowing over the mug, the typewriter ticking out fake code, the notification fading in and out on the phone, and the window beyond the desk showing the right time of day for whatever moment I happened to be looking. Every one of those moments was paid for in hours of struggle. Every one was worth it.</p>

        <h3>The second act</h3>
        <p>I thought the desk was done in June. Then in December, over about five days, it got a night sky, two planes, live weather, a terminal, a dove, and six holidays. Then it kept going: a flowing ocean, live clouds, a sailboat, a clock that moves the light through the whole day, thunder, and a phone that opens its own apps. More than sixty commits in two weeks, many of them deployed the same hour. Almost all of it went the same way as before: build it, look at it, take a screenshot, draw a red circle around what's wrong, say what should be there instead, repeat.</p>

        <h3>What I Learned</h3>
        <p>A few things I'd say to anyone starting their own version of this:</p>
        <p><strong>Pick something stupid and make it work.</strong> A walnut-desk scene with polygonal hotspots is not a sensible website. A LinkedIn-style template would have taken me an afternoon. This took weeks of evenings. The reason to do it is that the result is <em>yours</em> — nobody else has this site. Nobody else can have this site. That's worth a lot.</p>
        <p><strong>Working with a coding agent is a skill.</strong> Claude can write a polygon clip-path in seconds. It cannot read your mind about whether you want the inset shadow at <code>-8px</code> or <code>-12px</code>. You will spend much of your time learning how to describe what you want in language that converts into pixels you like. This is a real skill and it gets better with practice.</p>
        <p><strong>The struggle is the work.</strong> Most of this document is about things that didn't work the first time. The bird wing jolting. The desk disappearing on return navigation. The notification's faded colors. The color hierarchy negotiation that took five separate rounds. None of those are bugs in retrospect — they are the work. The polished output is just the final frame of a long sequence of refinements.</p>
        <p><strong>Invest in the debug tools early.</strong> The polygon-capture panel paid for itself ten times over. The same goes for the persistent state service — building it once meant I never had to think again about how to keep dynamic elements smooth across navigation.</p>
        <p><strong>Notice the things nobody will notice.</strong> The wing-frame rotation that desynchronizes the birds. The arithmetic midpoint of the parchment colors. The negative <code>animation-delay</code> that resumes a flight mid-stream. None of these will get a compliment from a visitor — but their absence would have been felt. The art is the sum of details nobody points out.</p>

        <p><strong>Real beats drawn.</strong> The seagull, the bats, the web, the spider, the flag, the party hats: every drawn version failed, and every real photo or video clip that replaced it worked. On a scene built from a photographic render, anything drawn looks like a sticker. Find the footage.</p>
        <p><strong>A red circle beats a paragraph.</strong> The fastest way to describe a visual problem was a screenshot with the problem circled. "The rain stops just above the radio handle" plus a circle got fixed in one round. The same sentence without the picture took three.</p>
        <p><strong>Know when to quit.</strong> The dust in the sunbeam, the glints on the water, the banner plane, the party hats, the falling leaves. Each got real effort and each got cut. The desk is better for what isn't on it. The waves in the cove were on this list too, twice, until they weren't. So write down why something failed. Sometimes quitting is only for now.</p>
        <p><strong>Trust your eye over the test.</strong> Measurements found waste I could never have seen. But the dove, the flashes when the scene changed, and the black box in Safari all passed every check before I looked at the screen and said something was off. Measure everything, then look at it anyway, in the browser other people use.</p>

        <h3>Tools</h3>
        <p>For the record, the tools that built this site:</p>
        <ul>
          <li><strong>Angular 21</strong> + TypeScript 5.9, SCSS, signals, standalone components</li>
          <li><strong>Vitest</strong> for unit tests</li>
          <li><strong>PIL</strong> + NumPy for the image-processing pipelines (birds, notification, waves, palm plates, masks, every seasonal cut-out)</li>
          <li><strong>ffmpeg</strong> for the dove footage and the sound files</li>
          <li><strong>Claude Code</strong> as the pair-programmer</li>
          <li><strong>Azure App Service</strong> + <code>pm2 serve --spa</code> for hosting</li>
          <li>A custom <code>deploy.sh</code> for one-command pushes</li>
          <li><strong>Unsplash</strong> for the photo gallery</li>
          <li><strong>Pixabay</strong> for the dove footage and the spider-web photo</li>
          <li><strong>Open-Meteo</strong> for the live San Diego weather</li>
          <li><strong>Suno</strong> for the Halloween songs, and US military band recordings (public domain) for the rest of the holiday radio</li>
        </ul>
        <p>And one walnut desk, conceptually.</p>

        <p class="closing">If you read this far, thank you. Click everything.</p>
      `,
    },
  ];

  readonly tabItems: readonly TabItem[] = this.chapters.map((c, i) => ({ slug: c.slug, label: c.label, num: i + 1 }));

  selectedSlug = signal<string>(this.chapters[0].slug);

  selectedChapter = computed<Chapter>(
    () => this.chapters.find(c => c.slug === this.selectedSlug()) ?? this.chapters[0],
  );

  selectedIndex = computed<number>(
    () => this.chapters.findIndex(c => c.slug === this.selectedSlug()),
  );

  prevChapter = computed<Chapter | null>(() => {
    const i = this.selectedIndex();
    return i > 0 ? this.chapters[i - 1] : null;
  });

  nextChapter = computed<Chapter | null>(() => {
    const i = this.selectedIndex();
    return i >= 0 && i < this.chapters.length - 1 ? this.chapters[i + 1] : null;
  });

  ngAfterViewInit(): void {
    if (typeof window === 'undefined') return;
    // Measured at mount, before any scroll restoration could glue the
    // page-head to top:0. getBoundingClientRect().top + scrollY gives
    // the page-head's true document-Y while it's still in flow.
    const head = document.querySelector('.page-head') as HTMLElement | null;
    if (head) {
      this.headTop = head.getBoundingClientRect().top + window.scrollY;
    }
  }

  /** Switch chapter and scroll the page.
   *
   *  - Default (pills, Next button): smooth-scroll to 1px past the
   *    shell's minimize threshold so the title shrinks and the user
   *    lands at the top of the new chapter.
   *  - `scrollToBottom = true` (Previous button): scroll to the bottom
   *    of the new chapter so the user lands on the prev/next nav —
   *    i.e., right where they would have been when they clicked Next
   *    out of that chapter. requestAnimationFrame waits for Angular to
   *    render the new content so scrollHeight reflects the new chapter
   *    rather than the outgoing one. */
  select(slug: string, scrollToBottom = false): void {
    this.selectedSlug.set(slug);
    if (typeof window === 'undefined') return;
    if (scrollToBottom) {
      // rAF races Angular's change detection on long chapters: the
      // callback can fire BEFORE the new chapter has rendered, so
      // scrollHeight is still the old (shorter or longer) value. A
      // short setTimeout lands us after CD + layout settle so the
      // scroll target reflects the new chapter's true bottom.
      setTimeout(() => {
        window.scrollTo({
          top: document.documentElement.scrollHeight,
          behavior: 'smooth',
        });
      }, 150);
    } else {
      window.scrollTo({ top: this.headTop + 25, behavior: 'smooth' });
    }
  }
}
