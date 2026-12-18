import {
  AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef,
  afterRenderEffect, inject, input, output, signal, viewChild,
} from '@angular/core';

import { AmbientAudioService } from '../../ambient-audio.service';
import { Analytics } from '../../analytics.service';

/**
 * A small, real (if pretend) terminal styled after a Claude Code session,
 * opened from the monitor's input box (the `terminal` hotspot) or by simply
 * starting to type on the desk. It zooms out of the monitor into a readable
 * window; Esc / `exit` / a click outside closes it.
 *
 * Everything is client-side and canned: a handful of shell-ish commands that
 * map onto the site (ls = the sections, cat resume.txt, open / cd = navigate)
 * plus a few jokes (sudo make coffee, vim). Free text never leaves the page;
 * analytics only records the command NAME (or 'unknown'), never what was typed.
 */

type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';

/** One rendered output line: a list of styled segments. */
interface Seg { t: string; c?: string; }
type Line = Seg[];

/** The "filesystem": what ls shows, and where each entry routes. */
const FILES: readonly { name: string; kind: 'dir' | 'file' | 'exe'; route: string }[] = [
  { name: 'resume.txt',   kind: 'file', route: '/resume' },
  { name: 'code',         kind: 'dir',  route: '/code' },
  { name: 'mobile-apps',  kind: 'dir',  route: '/mobile-apps' },
  { name: 'novels',       kind: 'dir',  route: '/novels' },
  { name: 'thoughts',     kind: 'dir',  route: '/thoughts' },
  { name: 'music',        kind: 'dir',  route: '/music' },
  { name: 'photos',       kind: 'dir',  route: '/photos' },
  { name: 'certs',        kind: 'dir',  route: '/certs' },
  { name: 'contact.txt',  kind: 'file', route: '/contact' },
  { name: 'the-desk.md',  kind: 'file', route: '/the-desk' },
  { name: 'rocket',       kind: 'exe',  route: '/rocket' },
];

const COMMANDS = [
  'help', 'ls', 'cat', 'open', 'cd', 'whoami', 'pwd', 'date', 'echo', 'clear',
  'history', 'radio', 'time', 'rocket', 'sudo', 'make', 'uname', 'neofetch',
  'git', 'vim', 'claude', 'hire', 'exit',
];

const HELP: readonly [string, string][] = [
  ['ls', 'list what\'s on the desk'],
  ['cat <file>', 'read a file (try resume.txt)'],
  ['open <name>', 'go to a section (also: cd)'],
  ['whoami', 'who are you, anyway?'],
  ['radio', 'toggle the radio'],
  ['time <morning|afternoon|evening|night>', 'change the light outside'],
  ['rocket', 'play the arcade game'],
  ['sudo make coffee', 'you know you want to'],
  ['clear / exit', 'clear the screen / close the terminal'],
];

const RESUME: readonly string[] = [
  'Principal AI Architect. I build the platform layer that gets AI into',
  'production at enterprise scale and keeps it governable once it\'s there.',
  '',
];
const JOBS: readonly [string, string, string][] = [
  ['Principal AI Architect', 'Chevron', '2026 - present'],
  ['AI Engineer', 'Sandisk', '2026 - present'],
  ['Principal Solutions Engineer', 'PG&E', '2025 - 2026'],
  ['Principal Architect', 'Chevron', '2020 - 2025'],
  ['Senior Software Engineer', 'Chevron', '2017 - 2020'],
  ['Full-Stack / Mobile Engineer', 'CloudVirga', '2017'],
];

@Component({
  selector: 'app-desk-terminal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './desk-terminal.html',
  styleUrl: './desk-terminal.scss',
  host: {
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Desk terminal',
    '(keydown.escape)': 'close()',
    '(document:keydown)': 'onDocKey($event)',
  },
})
export class DeskTerminal implements AfterViewInit {
  private audio = inject(AmbientAudioService);
  private analytics = inject(Analytics);
  private destroyRef = inject(DestroyRef);

  /** First character typed on the desk (type-to-open), pre-filled. */
  readonly initial = input('');
  readonly closed = output<void>();
  readonly go = output<string>();
  readonly time = output<TimeOfDay>();

  private panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  private scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');

  readonly lines = signal<Line[]>([]);
  readonly value = signal('');
  readonly busy = signal(false);
  private history: string[] = [];
  private histIdx = -1;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private closing = false;

  constructor() {
    this.destroyRef.onDestroy(() => this.timers.forEach(clearTimeout));
    // Keep the newest output in view: runs AFTER each render that changed
    // the lines (a microtask would fire before the new rows exist).
    afterRenderEffect({
      write: () => {
        this.lines();
        const s = this.scroller().nativeElement;
        s.scrollTop = s.scrollHeight;
      },
    });
  }

  ngAfterViewInit(): void {
    this.value.set(this.initial());
    const el = this.field().nativeElement;
    el.value = this.initial();
    el.focus({ preventScroll: true });
    this.zoom('in');
  }

  /* ---------- open / close: zoom out of (and back into) the monitor ---------- */

  private zoom(dir: 'in' | 'out', done?: () => void): void {
    const panel = this.panel().nativeElement;
    const monitor = document.querySelector('.monitor-code')?.getBoundingClientRect();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!monitor || reduced || typeof panel.animate !== 'function') { done?.(); return; }
    const p = panel.getBoundingClientRect();
    const from = `translate(${monitor.left + monitor.width / 2 - (p.left + p.width / 2)}px, `
      + `${monitor.top + monitor.height / 2 - (p.top + p.height / 2)}px) `
      + `scale(${monitor.width / p.width}, ${monitor.height / p.height})`;
    const frames = [
      { transform: from, opacity: 0.2 },
      { transform: 'none', opacity: 1 },
    ];
    const anim = panel.animate(dir === 'in' ? frames : frames.reverse(), {
      duration: dir === 'in' ? 320 : 220,
      easing: dir === 'in' ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'cubic-bezier(0.4, 0, 1, 1)',
      fill: 'both',
    });
    if (done) anim.onfinish = done;
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    this.zoom('out', () => this.closed.emit());
  }

  /** Clicks on the dim backdrop (not the window) close it. */
  onBackdrop(ev: MouseEvent): void {
    if (ev.target === ev.currentTarget) this.close();
  }

  focusField(): void {
    if (!window.getSelection()?.toString()) this.field().nativeElement.focus({ preventScroll: true });
  }

  /* ---------- input ---------- */

  /** Typing while focus is elsewhere (close button, after a click) goes
   *  back to the prompt: focusing during keydown lets the key land there. */
  onDocKey(ev: KeyboardEvent): void {
    const el = this.field().nativeElement;
    if (document.activeElement === el || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key.length === 1 || ev.key === 'Backspace' || ev.key === 'Enter') {
      if (ev.key === 'Enter' && (ev.target as HTMLElement)?.closest('button')) return;
      el.focus({ preventScroll: true });
    }
  }

  onInput(ev: Event): void {
    this.value.set((ev.target as HTMLInputElement).value);
  }

  onKey(ev: KeyboardEvent): void {
    const el = this.field().nativeElement;
    if (ev.key === 'Enter') {
      ev.preventDefault();
      if (this.busy()) return;
      const cmd = el.value;
      el.value = '';
      this.value.set('');
      this.run(cmd);
    } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      if (!this.history.length) return;
      const up = ev.key === 'ArrowUp';
      this.histIdx = up
        ? (this.histIdx < 0 ? this.history.length - 1 : Math.max(0, this.histIdx - 1))
        : (this.histIdx < 0 ? -1 : this.histIdx + 1);
      if (this.histIdx >= this.history.length) this.histIdx = -1;
      el.value = this.histIdx < 0 ? '' : this.history[this.histIdx];
      this.value.set(el.value);
    } else if (ev.key === 'Tab') {
      ev.preventDefault();
      el.value = this.complete(el.value);
      this.value.set(el.value);
    } else if (ev.key === 'l' && ev.ctrlKey) {
      ev.preventDefault();
      this.lines.set([]);
    }
  }

  /** Tab completion: the command word, then file names. */
  private complete(text: string): string {
    const parts = text.split(' ');
    const last = parts[parts.length - 1].toLowerCase();
    const pool = parts.length === 1 ? COMMANDS : FILES.map(f => f.name);
    const hits = pool.filter(p => p.startsWith(last));
    if (hits.length === 1) {
      parts[parts.length - 1] = hits[0];
      return parts.join(' ') + (parts.length === 1 ? ' ' : '');
    }
    if (hits.length > 1) this.print([{ t: hits.join('   '), c: 'dim' }]);
    return text;
  }

  /* ---------- output helpers ---------- */

  private print(...lines: Line[]): void {
    this.lines.update(l => [...l, ...lines].slice(-400));
  }
  private say(...texts: string[]): void { this.print(...texts.map(t => [{ t }])); }
  private err(t: string): void { this.print([{ t, c: 'err' }]); }
  private later(ms: number, fn: () => void): void { this.timers.push(setTimeout(fn, ms)); }

  private find(name: string) {
    const n = name.replace(/^\.?\//, '').replace(/\/$/, '').replace(/^~\//, '').toLowerCase();
    return FILES.find(f => f.name === n || f.name.replace(/\.(txt|md)$/, '') === n);
  }

  private navigate(name: string, verb: string): void {
    const f = this.find(name);
    if (!f) { this.err(`${verb}: ${name}: No such file or directory`); return; }
    this.print([{ t: `Opening ${f.name}`, c: 'accent' }, { t: ' ...', c: 'dim' }]);
    this.busy.set(true);
    this.later(450, () => this.go.emit(f.route));
  }

  /* ---------- the commands ---------- */

  run(raw: string): void {
    const text = raw.trim();
    this.print([{ t: '> ', c: 'prompt' }, { t: text }]);
    if (!text) return;
    this.history.push(text);
    this.histIdx = -1;
    const [first, ...rest] = text.split(/\s+/);
    const cmd = first.toLowerCase().replace(/^\//, '');
    const arg = rest.join(' ');
    const known = COMMANDS.includes(cmd) || ['?', 'quit', 'q', 'cls', 'vi', 'nano', 'emacs', ':q', ':wq', ':q!', 'rm', 'll', 'dir', 'play', 'music'].includes(cmd);
    this.analytics.track('terminal_command', { cmd: known ? cmd : 'unknown' });

    switch (cmd) {
      case 'help': case '?':
        this.print([{ t: 'Things I understand:', c: 'accent' }]);
        for (const [c, d] of HELP) this.print([{ t: '  ' + c.padEnd(40), c: 'cmd' }, { t: d, c: 'dim' }]);
        this.print([{ t: '  tab completes, up/down recalls, esc closes', c: 'dim' }]);
        return;

      case 'ls': case 'll': case 'dir':
        this.print(FILES.map((f, i) => ({
          t: (f.kind === 'dir' ? f.name + '/' : f.kind === 'exe' ? f.name + '*' : f.name) + (i < FILES.length - 1 ? '   ' : ''),
          c: f.kind === 'dir' ? 'dir' : f.kind === 'exe' ? 'exe' : undefined,
        })));
        return;

      case 'cat': {
        if (!arg) { this.err('cat: missing file operand (try: cat resume.txt)'); return; }
        const f = this.find(arg);
        if (!f) { this.err(`cat: ${arg}: No such file or directory`); return; }
        if (f.kind === 'dir') { this.err(`cat: ${f.name}/: Is a directory (try: open ${f.name})`); return; }
        if (f.kind === 'exe') { this.err('cat: rocket: binary file (try running it: rocket)'); return; }
        if (f.name === 'resume.txt') {
          this.print([{ t: 'ROBB MORGAN', c: 'accent' }]);
          this.say(...RESUME);
          for (const [role, co, yrs] of JOBS) {
            this.print([{ t: '  ' + role.padEnd(30), c: 'cmd' }, { t: co.padEnd(12) }, { t: yrs, c: 'dim' }]);
          }
          this.print([], [{ t: 'Full resume: ', c: 'dim' }, { t: 'open resume', c: 'cmd' }]);
        } else if (f.name === 'contact.txt') {
          this.say('Want to talk AI platforms, agents, or anything else?');
          this.print([{ t: 'Send a note: ', c: 'dim' }, { t: 'open contact', c: 'cmd' }]);
        } else {
          this.say('# The Desk', '', 'The behind-the-scenes story of how this desk was built:',
            'the scene, the hotspots, the birds, the planes, and a lot of Claude Code.');
          this.print([{ t: 'Read it: ', c: 'dim' }, { t: 'open the-desk', c: 'cmd' }]);
        }
        return;
      }

      case 'open': case 'cd': case 'play':
        if (cmd === 'play' && (!arg || arg === 'music' || arg === 'radio')) { this.radio(); return; }
        if (!arg || arg === '~' || arg === '.') { this.say(cmd === 'cd' ? '' : 'open what? (try: ls)'); return; }
        if (arg === '..' || arg === '/') { this.err('cd: permission denied: this desk is as far up as it goes'); return; }
        this.navigate(arg, cmd);
        return;

      case 'rocket': case './rocket':
        this.navigate('rocket', 'open');
        return;

      case 'hire':
        this.print([{ t: 'Excellent choice.', c: 'accent' }]);
        this.navigate('contact.txt', 'open');
        return;

      case 'whoami':
        this.say('guest');
        this.print([{ t: '(and this is Robb Morgan\'s desk: Principal AI Architect, novelist, app maker)', c: 'dim' }]);
        return;

      case 'pwd': this.say('/home/robb/desk'); return;
      case 'date': this.say(new Date().toString()); return;
      case 'echo': this.say(arg); return;
      case 'clear': case 'cls': this.lines.set([]); return;
      case 'history': this.say(...this.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`)); return;
      case 'exit': case 'quit': case 'q': this.close(); return;

      case 'radio': case 'music':
        this.radio();
        return;

      case 'time': {
        const t = arg.toLowerCase().replace('midday', 'afternoon').replace('mid-day', 'afternoon');
        if (!['morning', 'afternoon', 'evening', 'night'].includes(t)) {
          this.err('usage: time <morning|afternoon|evening|night>');
          return;
        }
        this.time.emit(t as TimeOfDay);
        this.print([{ t: `Outside is now ${t}.`, c: 'accent' }]);
        return;
      }

      case 'sudo':
        if (/^make\s+(me\s+)?(a\s+)?coffee/i.test(arg)) { this.coffee(); return; }
        if (/^rm\b/.test(arg)) { this.err('Nice try. This desk is load-bearing.'); return; }
        this.say('[sudo] password for guest: ********');
        this.err('guest is not in the sudoers file. This incident will be reported.');
        return;

      case 'make':
        if (/coffee/i.test(arg)) { this.err('make: *** No rule to make target \'coffee\'. Have you tried sudo?'); return; }
        this.err(`make: *** No rule to make target '${arg || 'all'}'. Stop.`);
        return;

      case 'rm':
        this.err('rm: permission denied. Everything on this desk stays where it is.');
        return;

      case 'uname': this.say('WalnutOS 2026.12 desk-1 x86_coffee'); return;

      case 'neofetch':
        this.print([{ t: '   .-~~~-.    ', c: 'accent' }, { t: 'guest', c: 'cmd' }, { t: '@' }, { t: 'robbmorgan.com', c: 'cmd' }]);
        this.print([{ t: '  ( walnut )   ', c: 'accent' }, { t: 'OS: ', c: 'dim' }, { t: 'WalnutOS 2026.12' }]);
        this.print([{ t: '   `-...-\'    ', c: 'accent' }, { t: 'Shell: ', c: 'dim' }, { t: 'claude-ish' }]);
        this.print([{ t: '              ' }, { t: 'Uptime: ', c: 'dim' }, { t: 'coffee-dependent' }]);
        this.print([{ t: '              ' }, { t: 'Weather: ', c: 'dim' }, { t: 'palms swaying, planes passing' }]);
        return;

      case 'git':
        if (/^(log|status)/.test(arg)) {
          this.print([{ t: 'afb0986 ', c: 'accent' }, { t: 'radio: drop the Starlifter O Holy Night' }]);
          this.print([{ t: '9994944 ', c: 'accent' }, { t: 'landing: second, further-off plane' }]);
          this.print([{ t: 'eadae9f ', c: 'accent' }, { t: 'landing: sky plane re-runs every few minutes' }]);
          this.print([{ t: '...     ', c: 'accent' }, { t: 'the rest of the story: open the-desk', c: 'dim' }]);
        } else {
          this.err('git: this desk is read-only for guests');
        }
        return;

      case 'vim': case 'vi': case 'nano': case 'emacs':
        this.say(`You are now trapped in ${cmd}.`);
        this.print([{ t: '(just kidding. but for future reference: ', c: 'dim' }, { t: ':q', c: 'cmd' }, { t: ')', c: 'dim' }]);
        return;
      case ':q': case ':wq': case ':q!':
        this.print([{ t: 'You escaped. Most people never do.', c: 'accent' }]);
        return;

      case 'claude':
        this.print([{ t: '✻ ', c: 'accent' }, { t: 'I\'m a pretend Claude on a pretend monitor, so my talents are limited.' }]);
        this.print([{ t: '  The real one helped build this whole desk, though: ', c: 'dim' }, { t: 'open the-desk', c: 'cmd' }]);
        return;
    }

    // Unknown. A sentence reads like a prompt to Claude; a word like a typo.
    if (rest.length >= 2) {
      this.print([{ t: '✻ ', c: 'accent' }, { t: 'I\'m just a desk prop, not the real Claude, but I do know a few commands.' }]);
      this.print([{ t: '  Type ', c: 'dim' }, { t: 'help', c: 'cmd' }, { t: ' to see them.', c: 'dim' }]);
    } else {
      this.err(`command not found: ${first}`);
      this.print([{ t: 'Type ', c: 'dim' }, { t: 'help', c: 'cmd' }, { t: ' to see what I know.', c: 'dim' }]);
    }
  }

  private radio(): void {
    this.audio.toggle();
    const on = this.audio.playing();
    this.print([{ t: on ? '♪ Radio on.' : 'Radio off.', c: 'accent' }, { t: on ? ' (type radio again to stop)' : '', c: 'dim' }]);
  }

  /** sudo make coffee: a little brewing animation. */
  private coffee(): void {
    this.busy.set(true);
    this.say('[sudo] password for guest: ********');
    const steps = ['Grinding beans', 'Heating water to 96°C', 'Blooming', 'Pouring'];
    steps.forEach((s, i) => this.later(500 + i * 650, () =>
      this.print([{ t: '  ' + '█'.repeat((i + 1) * 5).padEnd(20, '░') + '  ', c: 'accent' }, { t: s + '...', c: 'dim' }])));
    this.later(500 + steps.length * 650 + 300, () => {
      this.print(
        [{ t: '      ( (', c: 'dim' }],
        [{ t: '       ) )', c: 'dim' }],
        [{ t: '    ........', c: 'accent' }],
        [{ t: '    |      |]', c: 'accent' }],
        [{ t: '    \\      /', c: 'accent' }],
        [{ t: '     `----\'', c: 'accent' }],
        [{ t: 'Coffee\'s ready. It\'s the mug on the right side of the desk.', c: 'cmd' }],
      );
      this.busy.set(false);
      this.field().nativeElement.focus({ preventScroll: true });
    });
  }
}
