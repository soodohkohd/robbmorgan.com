import { PLACES, VIEWS, isDesk, same, turned, type Dir, type Look, type Room } from './rooms.data';
import { Certs } from '../../sections/certs/certs';
import { TRACKS } from '../../sections/music/tracks';
import { routes } from '../../app.routes';

const all = (Object.keys(VIEWS) as Room[]).flatMap(room => (Object.keys(VIEWS[room]) as Dir[]).map(dir => ({ room, dir }) as Look));

describe('rooms', () => {
  it('has the certificates to the left of the desk and the living room door to the right', () => {
    const desk: Look = { room: 'office', dir: 'w' };
    expect(isDesk(desk)).toBe(true);
    expect(VIEWS.office[turned(desk, -1).dir].things.flatMap(t => t.href ?? [])).toEqual(new Certs().certs.map(c => c.url));
    expect(VIEWS.office[turned(desk, 1).dir].things.some(t => t.to?.room === 'living')).toBe(true);
  });
  it('comes back round after four turns either way', () => {
    for (const l of all) for (const by of [1, -1] as const) expect(same(l, turned(turned(turned(turned(l, by), by), by), by))).toBe(true);
  });
  it('lets you out of every room you can walk into, and comes out facing the way you went', () => {
    for (const l of all) for (const t of VIEWS[l.room][l.dir].things) if (t.to) {
      expect(t.to.dir).toBe(l.dir);
      expect(all.some(m => m.room === t.to!.room && VIEWS[m.room][m.dir].things.some(x => x.to && x.to.room !== m.room))).toBe(true);
    }
  });
  it('only links to pages that exist, with every spot inside its view', () => {
    for (const l of all) for (const t of VIEWS[l.room][l.dir].things) {
      if (t.route) expect(routes.some(r => '/' + r.path === t.route!.split('?')[0])).toBe(true);
      expect(Number(!!t.route) + Number(!!t.href) + Number(!!t.to) + Number(!!t.shut) + Number(!!t.doors) + Number(!!t.deck) + Number(!!t.spin) + Number(t.song !== undefined)).toBe(1);
      const [x, y, w, h] = t.box;
      expect(x >= 0 && y >= 0 && x + w <= 100.01 && y + h <= 100.01).toBe(true);
    }
  });
  it('has every song on the music room\'s wall', () => {
    expect(VIEWS.music.w.things.map(t => t.song)).toEqual(TRACKS.map((_, i) => i));
  });
  it('can jump from the map to every room there is, and only to views there are', () => {
    for (const room of Object.keys(VIEWS)) expect(PLACES.some(p => p.key === room && p.to?.room === room)).toBe(true);
    for (const p of PLACES) if (p.to) expect(all.some(l => same(l, p.to!))).toBe(true);
  });
});
