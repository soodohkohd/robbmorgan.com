/**
 * Content for the "Catch Fire" topic on the Code page.
 *
 * Adapted from the project's own documents, in the separate PRIVATE repo at
 * ../../fire: docs/concept.md (the rules, and what the simulations found),
 * docs/design.html (how it runs) and the code. When the game changes, those
 * are the source of truth: change them first, then mirror it here.
 *
 * What must stay OUT of this file: the inbox's address, the private test page,
 * the signal threshold, trouble reports, known weak spots, and anything about
 * the testers.
 *
 * Public wording rules (../../fire/CLAUDE.md): people meeting comes first; say
 * "device", not "phone"; nothing that pictures a wildfire (a flame is passed,
 * handed, carried; it is lit and it goes out); no em-dashes.
 *
 * Markup is the plain .topic-body set (h2 / h3 / p / ul / table / pre / code):
 * no new SCSS, and it stays on the sanitized [innerHTML] path (so no <svg>).
 */

interface CatchFireTab {
  slug: string;
  label: string;
  bodyHtml: string;
}

/** Blurb under the topic title. */
export const CATCH_FIRE_INTRO =
  'Catch Fire is a mobile game you can only play face to face. Everyone starts with one flame, and the only way to pass it on is to stand next to someone and hold your devices together. One Flutter codebase for iPhone, iPad and Android, a small service on Cloudflare, and a design built around one idea: <strong>the device is the game</strong>. Two devices settle everything between themselves, with no internet, and what happens online is only counting. It is with a small group of testers now. <a href="https://playcatchfire.com" target="_blank" rel="noopener">playcatchfire.com</a>';

export const CATCH_FIRE_TABS: readonly CatchFireTab[] = [
  { slug: 'fire-idea',    label: 'The Idea',            bodyHtml: ideaHtml() },
  { slug: 'fire-light',   label: 'One Light',           bodyHtml: lightHtml() },
  { slug: 'fire-device',  label: 'The Device',          bodyHtml: deviceHtml() },
  { slug: 'fire-count',   label: 'The Count',           bodyHtml: countHtml() },
  { slug: 'fire-rules',   label: 'Simulating the Rules', bodyHtml: rulesHtml() },
  { slug: 'fire-privacy', label: 'Privacy',             bodyHtml: privacyHtml() },
];

/* ---------- The Idea ---------- */
function ideaHtml(): string {
  return `
    <h2>Two reasons</h2>
    <p>Most of what is on your device is built to keep you looking at it. I wanted to build something that makes you look up. Two reasons settle most of the design arguments:</p>
    <ul>
      <li><strong>You have to meet people in person.</strong> It uses technology, but it requires a real interaction.</li>
      <li><strong>It shows the effect one person can have on the world.</strong> Your flame goes on without you, from the people you met to the people they meet, and you can see how far it gets.</li>
    </ul>

    <h2>The game in one paragraph</h2>
    <p>Install it and you have one flame, with its own name and its own look. Meet another player, tap your flames, hold your devices close, and each of you hands the other every flame you are carrying. A flame you are handed stays lit on your device for about a week and then goes out. Your own never does. So a flame lives by reaching new people, and the goal is to see how far yours travels: cities, states, countries, continents.</p>

    <h2>What those reasons rule out</h2>
    <p>Taken seriously, "in person" is a hard constraint, and it does most of the architecture:</p>
    <table>
      <thead><tr><th>If it has to be true that&hellip;</th><th>Then the design needs</th></tr></thead>
      <tbody>
        <tr><td>You can play anywhere two people meet, signal or no signal</td><td>Two devices that finish a pass by themselves, offline</td></tr>
        <tr><td>Nobody is lit without taking part</td><td>Both people tap first. Nothing is ever passed between devices in pockets</td></tr>
        <tr><td>A claim about where a flame has been means something</td><td>Every pass signed by both devices, and every number traced back to where it began</td></tr>
        <tr><td>I can afford it if people like it</td><td>As little online as possible. I pay for the hosting myself</td></tr>
      </tbody>
    </table>

    <h2>Four parts</h2>
    <pre><code>  Ana's device  &lt;---- Bluetooth ----&gt;  Ben's device
       |        (the whole pass, offline)    |
       |                                     |
       +------ one small note each, later ---+
                         |
                         v
                     The inbox      checks signatures, saves the note
                         |
                         v
                     The count      follows each flame from its start
                         |
                         v
                  Your flame's numbers and its map</code></pre>
    <p>The app holds the game. The inbox receives a note after two people have met. The count turns notes into numbers. There is no game server deciding what happened, because by the time anything reaches the internet it has already happened.</p>
  `;
}

/* ---------- One Light ---------- */
function lightHtml(): string {
  return `
    <p>Passing flames is called a <em>light</em>. It is the whole game in about two seconds, and everything else exists to support it.</p>

    <h2>Ana lights Ben</h2>
    <ol>
      <li><strong>Both people tap their own flame.</strong> Each device starts sending a short random name that lasts only for this light, and listens for others.</li>
      <li><strong>They hold the devices close.</strong> Each one measures how strong the other's Bluetooth signal is over about a second, and each decides for itself. One of the two connects: the pair of random names settles which, so they never both try.</li>
      <li><strong>The devices swap lists.</strong> Each sends the flames it is carrying, and each checks the other's list against its own history.</li>
      <li><strong>Both say Lit, and both buzz.</strong> Each keeps the other's signature as a receipt.</li>
    </ol>
    <p>On two iPhones the swap takes about a second and a half.</p>

    <h2>Three messages</h2>
    <p>Every player is a key pair, made on the device the first time the app opens. The swap is three signed messages, and each one covers everything before it:</p>
    <pre><code>  hello     Ana -&gt; Ben    signed by Ana
            who I am, this light's code, the time,
            and the flames I am carrying

  answer    Ben -&gt; Ana    signed by Ben
            the same about me, signed over the hello too

  receipt   Ana -&gt; Ben    signed by Ana
            a signature over both</code></pre>
    <p>After that neither device can deny the meeting, and neither can change its story. Together the three messages are proof of a light that can be checked again at any time by anyone who holds them.</p>

    <h2>What each device works out</h2>
    <p>There is no referee. Both devices run the same rules on the two lists and reach the same answer:</p>
    <table>
      <thead><tr><th>The flame offered</th><th>What happens</th></tr></thead>
      <tbody>
        <tr><td>One you have never carried</td><td>You catch it</td></tr>
        <tr><td>One you are both carrying</td><td>It rekindles: more time for both of you</td></tr>
        <tr><td>One that already went out on you</td><td>Refused, unless it comes from the person it began with, after a wait</td></tr>
      </tbody>
    </table>

    <h2>What Bluetooth can and cannot say</h2>
    <p>Bluetooth can tell you that two devices are near each other. It was never meant to tell you how far apart they are: the reading changes with the device, the case and the hand holding it. So closeness is averaged rather than read once, each side has to agree on its own, and there is a second way. If holding close does not work, one device shows a code that keeps changing and the other scans it with the camera. A screenshot of the code is refused.</p>
    <p>An iPhone app in the background also hides its Bluetooth signal in a form Android cannot read. For many apps that would be a problem to work around. Here it agreed with the point of the game: passing a flame is something two people do on purpose, with the app open in front of them.</p>

    <h2>A group</h2>
    <p>Any number of people can tap their flames and huddle. Each close pair swaps in turn, one pair at a time, while the screen counts up. "Everyone in range" was considered and dropped. Signal strength cannot tell a circle of friends from the far side of the room.</p>
  `;
}

/* ---------- The Device ---------- */
function deviceHtml(): string {
  return `
    <h2>No account</h2>
    <p>There is nothing to sign up for. The key made on first launch <em>is</em> the player, and the public half of it is also the id of their flame. Your flames, your history and the people you have met live on your device.</p>

    <h2>One note, when there is signal</h2>
    <p>After a light each device owes the inbox one small note: the three signed messages, what it caught, and roughly where. If there is no signal the note waits. A few lines of design carry most of the weight:</p>
    <ul>
      <li><strong>The place is rounded before it leaves the device</strong>, to a square about 5&nbsp;km across. The exact location is never sent, so it can never leak.</li>
      <li><strong>Saying no to location still works.</strong> The person counts. The map just doesn't get a city.</li>
      <li><strong>The first note about a light stands.</strong> It cannot be edited later.</li>
      <li><strong>The inbox checks every signature</strong> before saving, and refuses a note that claims a flame the other person was not carrying.</li>
    </ul>

    <h2>A name nobody else has</h2>
    <p>Every flame has a three-word name: a mood, a look and a thing, like <em>Quiet Amber Heron</em>. The lists hold 500, 500 and 1,000 words, which gives 250 million names. The first time you open the app, three reels spin and land on yours.</p>
    <p>No two flames ever share a name, and that is the one moment the game needs the internet before you can play. The inbox hands the device a few free names and holds them while you spin. Keep one and the rest go back. The rule itself is a single uniqueness constraint in the database, which is the right place for a promise like that.</p>

    <h2>A mark drawn from a number</h2>
    <p>Each flame also has a picture, and no picture is stored anywhere. The flame's id seeds a small random number generator, and that decides the shape, the number of tongues, the lean, the colours, the sign at its heart, and where the embers fly. The generator is written out in the app rather than borrowed from the language, so the same id draws the same flame on every device and in every future version.</p>

    <h2>Settings that arrive a day early</h2>
    <p>How long a flame stays lit is a number I expect to tune, so it lives online instead of in the app. But two devices that disagree about the rules would disagree about who caught what. So a change takes effect 24 hours after it is made, which gives every device time to hear about it, and it never touches a flame already caught. Each catch keeps the rules that were in force at that moment, on the device and in the count.</p>
  `;
}

/* ---------- The Count ---------- */
function countHtml(): string {
  return `
    <h2>One rule decides what counts</h2>
    <p><strong>A catch counts only if the person who gave you the flame was carrying it at that moment.</strong> The person it began with always is. Anyone else is only if their own catch counted, and hasn't gone out since.</p>
    <p>That rule is recursive, and the recursion is the security. Every number ends in an unbroken chain of real meetings back to where the flame began. A modified app can claim whatever it likes on its own device. A claim with no chain behind it changes nothing anyone else can see.</p>

    <h2>Counted from the start, every time</h2>
    <p>There are no running totals. When a note arrives, each flame in it is counted again from the beginning, light by light, in time order:</p>
    <pre><code>for each light about this flame, oldest first:
    judge both devices' claims on how things stood before it
        giver not carrying the flame then?     ignore the claim
        never carried it before?               a new person,
                                               one handoff further out
        both carrying it?                      more time, never less
        went out here long ago, and this is
          the person it began with?            lit again, same person
    then apply both together</code></pre>
    <p>That sounds wasteful next to adding one to a counter. It is also what makes the hard cases disappear:</p>
    <ul>
      <li><strong>Notes arrive out of order.</strong> Someone spends a week with no signal, and their note is the missing link for ten people downstream. When it lands, the flame is counted again and all ten start to count. No repair code.</li>
      <li><strong>Counters drift. This can't.</strong> Alive, people reached, places, handoffs: all of them are answers worked out from the same saved notes, so they can never disagree with each other.</li>
      <li><strong>A rule can change without a migration.</strong> Count again.</li>
    </ul>

    <h2>Two notes at once</h2>
    <p>A flame marked for counting carries a stamp that goes up with every new note. The result is written only if the stamp has not moved since the count began, so a slow count can never overwrite a newer one. A sweep every few minutes picks up anything that was missed.</p>

    <h2>A place needs two witnesses</h2>
    <p>A city goes on the map only if both devices put the meeting in the same 5&nbsp;km square, or in two that touch. The city name comes from a table of about 70,000 towns and cities from GeoNames, the same list the app carries, so nobody has to ask a mapping service where a player is.</p>

    <h2>What it runs on</h2>
    <p>One Cloudflare Worker and a small SQL database. The first designs used heavier hosting and were dropped on cost. Because the devices do the work and a note is sent only when two people meet, the load follows people meeting, not people looking at a screen. That may be the only kind of growth I could afford to pay for myself.</p>
  `;
}

/* ---------- Simulating the Rules ---------- */
function rulesHtml(): string {
  return `
    <p>You cannot playtest a game about reaching other countries at your kitchen table. So before the app existed, the rules were run in a toy world written in plain Python: 3,000 players, 60 cities, 20 countries, 120 days. Every number in that world is invented. It shows the shape of a rule, not a forecast, and it changed the design more than once.</p>

    <h2>Why a flame has to go out</h2>
    <table>
      <thead><tr><th>The rule</th><th>What the toy world did</th></tr></thead>
      <tbody>
        <tr><td>Pass everything, keep it forever</td><td>Every flame reached all 20 countries by day 90, in a dead tie. Nobody's mattered</td></tr>
        <tr><td>Pass only your own, plus a few others</td><td>No ties, but nothing went anywhere</td></tr>
        <tr><td>Pass everything, and each goes out after about a week</td><td>The typical flame reached 3 countries, the top tenth 8 or more, the best 18. Nobody tied</td></tr>
      </tbody>
    </table>
    <p>My worry was that a flame going out would make people lose interest. The simulation says it is the reason any of them mean something.</p>

    <h2>The number it all hangs on</h2>
    <p>With flames lasting a week, a meeting every 20 days and nothing moves. Every 10 days is the sweet spot. Every 5 days and everything ends up everywhere. The game is fragile to one thing, how often players really meet, and that can't be simulated because it is the thing nobody knows. The test with real people exists mainly to measure it, and it is why the timings are settings and not constants.</p>

    <h2>Keeping friends in it</h2>
    <p>I asked whether friends who meet once or twice a month could keep each other's flames lit. The obvious rule is to let a flame that went out be caught again after a while. Run for a simulated year, with circles of friends:</p>
    <ul>
      <li><strong>Caught again from anyone:</strong> fine at a gentle pace. At a faster one, players ended up carrying 120 to 560 flames at once and nearly every flame tied.</li>
      <li><strong>Caught again only from the person it began with:</strong> safe at every pace tried. Players carried one to three, and a flame was alive for 69 to 98 percent of the year, against 22 to 53 percent without the rule.</li>
    </ul>
    <p>The second one is in the game. The first sounds friendlier, and it would have quietly ruined it.</p>

    <h2>More time, but less each time</h2>
    <p>When two people already carrying the same flame meet, it gets more time: five days, then three, then one. After that it has to find someone new. A flame can last sixteen days with you at the very most, so an office that meets every morning can't keep one going forever.</p>
  `;
}

/* ---------- Privacy ---------- */
function privacyHtml(): string {
  return `
    <h2>The most sensitive thing in the game</h2>
    <p>A record of who physically met whom, and when, is about as private as data gets. The game can't work without it, because the count follows real meetings. So the design starts from one line: <strong>show counts and cities, never people</strong>. Nobody is ever shown the chain between two players, including the two players.</p>

    <h2>What goes where</h2>
    <table>
      <thead><tr><th>Where</th><th>What it holds</th><th>What it never holds</th></tr></thead>
      <tbody>
        <tr><td>Your device</td><td>Your key, your flames, your history, the people you meet again and again</td><td></td></tr>
        <tr><td>A note</td><td>Two player ids, the time, a 5&nbsp;km square, the flames that changed hands, the signatures</td><td>Names, contacts, an exact location</td></tr>
        <tr><td>What other people can see</td><td>How many, which cities, how many handoffs</td><td>Who met whom</td></tr>
      </tbody>
    </table>

    <h2>Someone nearby is playing</h2>
    <p>The app can tell you another player is around, so that you can go and ask. A signal like that can turn into a way to follow someone if you are careless. So every device sends the same id. The one part that differs is a short code that changes every quarter of an hour, and only a device already carrying your flame can recognise it. That is there so the app can stay quiet about people you have already met. It never says who is nearby, and it never passes a flame.</p>

    <h2>Sharing, kept small</h2>
    <p>By default you share nothing. An adult can choose to share a name and a town picked from a list, seen only by people who have caught their flame. An earlier version had a line about yourself and a link. Both were cut. The surest way to moderate open text is not to have any. There is no photo either: your flame is your photo.</p>
    <p>What is left has a report button, a hide button, and limits that act without waiting for me to be awake.</p>

    <h2>What isn't there</h2>
    <p>No feed, no followers, no likes, no messages. That isn't only a privacy decision. Every one of those would be a reason to keep looking at the screen, and the point of this one is the person standing in front of you.</p>
  `;
}
