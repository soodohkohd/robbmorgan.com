import { TRACKS } from '../../sections/music/tracks';
import { outline } from '../outline';
/* THE ROOMS round the desk. Every view is a 90-degree picture taken from ONE spot in its room, so the views of a room are
 * the four sides of a cube and turning between them is a real turn. The desk is the office's west side.
 * Pictures: public/rooms/<room>-<dir>-<time>.webp, from artifacts/apartment/ (README there). */
export type Dir = 'n' | 'e' | 's' | 'w';
export type Room = 'office' | 'living' | 'music' | 'bed' | 'kitchen' | 'balcony';
export interface Look { room: Room; dir: Dir; }

/** Something to click in a view. `box`: left, top, width, height in % of the view. */
export interface Thing {
  key: string;
  label: string;
  box: readonly [number, number, number, number];
  /** Its outline, where a box is too rough: points in % of the box. */
  shape?: string;
  /** A section page ... */
  route?: string;
  /** ... or a page elsewhere, in a new tab ... */
  href?: string;
  /** ... or a doorway to walk through: where you come out, and which way you face. */
  to?: Look;
  /** (the way there goes straight ahead through an open door: how much nearer things come) */
  zoom?: number;
  /** (out on the balcony, through the sliding doors, which open first) */
  out?: true;
  /** ... or the balcony's sliding doors, which slide open and shut ... */
  doors?: true;
  /** ... or one of the songs (sections/music/tracks.ts), played in the room ... */
  song?: number;
  /** ... or the turntable: the song on it stops and goes on ... */
  deck?: true;
  /** ... or the globe, which spins (globe.ts) ... */
  spin?: true;
  /** ... or a door that does not open yet. */
  shut?: true;
}
export interface View { name: string; things: readonly Thing[]; }

/** A thing by its outline, in % of the view (outline.ts). */
const traced = (t: string): Pick<Thing, 'box' | 'shape'> => { const o = outline(t); return { box: [...o.box], shape: o.points }; };

export const VIEWS: Record<Room, Record<Dir, View>> = {
  office: {
    w: { name: 'the desk', things: [] },
    s: { name: 'the certificates', things: [
      // each certificate opens its own verify page (the /certs page is for phones; keep the links in step with it)
      { key: 'cert-cs50p', label: 'CS50P: Python', box: [24.61, 4.86, 22.73, 28.37], href: 'https://courses.edx.org/certificates/a694503f837b4a84b2ea25f977255e1f' },
      { key: 'cert-cs50x', label: 'CS50X: Computer Science', box: [52.98, 4.76, 22.44, 28.37], href: 'https://courses.edx.org/certificates/a83f6c354fef46f1903af0a092dd7082' },
      { key: 'cert-calarts', label: 'CalArts: UI Design', ...traced('39.28,37.95 59.75,37.95 59.75,67.6 59.45,66.9 58.65,65.3 58.45,64.2 58.2,63.0 58.1,61.0 57.75,60.5 57.3,60.35 56.7,60.7 55.85,62.9 54.5,63.1 53.2,63.55 52.2,64.6 52.03,65.6 52.2,66.6 52.75,68.05 39.28,68.05'), href: 'https://www.coursera.org/account/accomplishments/verify/VNWN45X3J59P' },
      { key: 'camera', label: 'Photos', box: [42, 81, 8.3, 15.2], route: '/photos',
        shape: '27,8 31,4 45,3 47,0 52,-1 55,1 64,1 65,-2 86,-3 91,1 92,7 95.5,13 94,15.5 91.5,14 91.5,37 83,38.5 81,46 75.5,51 68,53 73,58.5 77.5,64 80,72 79,81 74,89.5 65,95.5 52,99 38,99.5 25,97.5 13,91 5,81 1,68 0,54 3,42 9,32 17,24.5 24,22 22.5,18 24,13.5 27,12' },
    ] },
    e: { name: 'the bookcase', things: [
      // each opens the novels page on that book
      { key: 'novel-whispers', label: 'Whispers of Time', box: [41.41, 14.8, 5.15, 13.86], route: '/novels?novel=whispers-of-time' },
      { key: 'novel-concordance', label: 'Concordance', box: [57.23, 14.5, 5.13, 14.1], route: '/novels?novel=concordance' },
    ] },
    n: { name: 'the living room door', things: [
      { key: 'office-photo', label: 'Photos', box: [42.07, 6.62, 27.8, 36.03], route: '/photos' },
      { key: 'door-living', label: 'Living room', box: [75.66, 6.5, 16.52, 76.95], to: { room: 'living', dir: 'n' } },
    ] },
  },
  living: {
    w: { name: 'the balcony', things: [
      // (its rail and its floor, through the doors: the glass above them still knocks)
      { key: 'balcony', label: 'Balcony', ...traced('28.1,50.1 85.8,50.1 85.8,97.3 28.1,97.3'), to: { room: 'balcony', dir: 'w' }, out: true },
      { key: 'sliding-doors', label: 'Sliding doors', box: [51.1, 44.1, 11, 22], doors: true },
    ] },
    s: { name: 'the office door', things: [
      { key: 'door-music', label: 'Music room', box: [13.25, 12.1, 16.95, 83], to: { room: 'music', dir: 's' } },
      { key: 'living-photo-1', label: 'Photos', box: [34.52, 17.9, 14.45, 33.93], route: '/photos' },
      { key: 'door-office', label: 'Office', box: [53.53, 12.2, 17.61, 82.9], to: { room: 'office', dir: 's' } },
      { key: 'living-photo-2', label: 'Photos', box: [75.67, 17, 15.33, 35.7], route: '/photos' },
    ] },
    e: { name: 'the kitchen', things: [
      { key: 'door-kitchen', label: 'Kitchen', ...traced('24.4,21.2 57.4,21.2 58,31.2 58,65.4 53.4,70.6 13.2,70.6 12.2,52.9 24.4,49'), to: { room: 'kitchen', dir: 'e' } },
      { key: 'door-front', label: 'Front door', box: [65.35, 28.06, 3.25, 34.7], shut: true },
      { key: 'door-laundry', label: 'Laundry', ...traced('70,27.6 73.1,25.5 73.1,66.5 70,63'), shut: true },
      { key: 'door-guest-bath', label: 'Guest bath', ...traced('75.2,23.8 81.6,19.3 81.6,75.5 75.2,69.05'), shut: true },
    ] },
    n: { name: 'the bedroom door', things: [
      { key: 'living-photo-3', label: 'Photos', box: [20, 22.2, 12.26, 28.7], route: '/photos' },
      { key: 'door-bedroom', label: 'Bedroom', box: [35.6, 13.5, 18.75, 71.2], to: { room: 'bed', dir: 'n' } },
      { key: 'living-photo-4', label: 'Photos', ...traced('59.65,24.5 74.68,24.5 74.87,25.5 75.3,26.6 75.78,27.4 76.45,28.0 77.3,28.2 77.8,28.2 77.8,48.2 59.65,48.2'), route: '/photos' },
    ] },
  },
  music: {
    // the eight songs, their covers framed over the sofa: a click plays one, here in the room (room-music.ts)
    w: { name: 'the songs', things: TRACKS.slice(0, 8).map((t, i): Thing => ({ key: `song-${i + 1}`, label: t.title, song: i, box: [10.85 + (i % 4) * 19.68, i < 4 ? 0.5 : 34.15, 17.15, 31.2] })) },
    s: { name: 'the piano', things: [] },
    e: { name: 'the turntable', things: [
      { key: 'music-photo', label: 'Photos', box: [28.5, 1.9, 41.7, 46.1], route: '/photos' },
      { key: 'turntable', label: 'Turntable', deck: true, ...traced('40.7,74.05 46.05,74 50.9,73 54.5,73.7 55.25,73.2 56.35,72.3 56.15,70.9 57,69.7 57.9,68.75 58.7,69.4 59,70.7 58.6,72 58.4,73.1 59.05,74.05 60.45,84.5 60.6,85.8 60.6,94.4 37.75,94.4 37.75,85.7 38.1,84.5') },
    ] },
    n: { name: 'the guitars', things: [
      { key: 'door-music-out', label: 'Living room', box: [25.05, 4.5, 22.85, 95.5], to: { room: 'living', dir: 'n' } },
    ] },
  },
  // between the island and the counter; west, over the island, the whole living room and the sea
  kitchen: {
    e: { name: 'the stove and sink', things: [] },
    n: { name: 'the counter', things: [
      { key: 'kitchen-photo-1', label: 'Photos', box: [48.3, 5.4, 26.2, 34.6], route: '/photos' },
    ] },
    s: { name: 'the refrigerator', things: [
      { key: 'kitchen-photo-2', label: 'Photos', box: [33.1, 6, 29.7, 39], route: '/photos' },
      { key: 'door-music-from-kitchen', label: 'Music room', box: [83.3, 17.3, 16.2, 56.7], to: { room: 'music', dir: 's' } },
    ] },
    w: { name: 'the living room', things: [
      { key: 'door-living-from-kitchen', label: 'Living room', box: [22.5, 22.9, 42.3, 50.4], to: { room: 'living', dir: 'w' } },
      { key: 'door-office-from-kitchen', label: 'Office', box: [9.7, 22.2, 8.3, 47], to: { room: 'office', dir: 'w' } },
      { key: 'door-bedroom-from-kitchen', label: 'Bedroom', box: [68.9, 31.8, 5.1, 25.4], to: { room: 'bed', dir: 'w' } },
      { key: 'kitchen-photo-3', label: 'Photos', box: [1, 26.1, 8.1, 22.8], route: '/photos' },
      { key: 'kitchen-photo-4', label: 'Photos', ...traced('75.55,28.5 86.9,22 86.9,49.7 75.55,47.4'), route: '/photos' },
    ] },
  },
  // at the rail: the whole coast (Robb); north and south along it, and back in through the open doors
  balcony: {
    w: { name: 'the ocean', things: [] },
    n: { name: 'the coast to the north', things: [
      { key: 'door-living-from-balcony-n', label: 'Living room', box: [82.3, 0, 17.7, 100], to: { room: 'living', dir: 'n' }, zoom: 1.9 },
    ] },
    s: { name: 'the hillside to the south', things: [] },
    e: { name: 'the living room', things: [
      { key: 'door-living-from-balcony', label: 'Living room', ...traced('7,99.6 28.6,70.8 32.2,70.8 31.4,56 35,51.6 57,51.6 60.4,56 59.7,70.8 63.2,70.8 76.2,99.6'), to: { room: 'living', dir: 'e' }, zoom: 1.9 },
      { key: 'door-kitchen-from-balcony', label: 'Kitchen', ...traced('33.1,28.4 55.2,28.4 55.2,51.3 28.5,51.3 28.5,48.2 33.1,47.6'), to: { room: 'kitchen', dir: 'e' } },
      { key: 'door-music-from-balcony', label: 'Music room', ...traced('74.1,24.2 81,20 81,68.2 74.1,62.7'), to: { room: 'music', dir: 'e' } },
      { key: 'door-office-from-balcony', label: 'Office', ...traced('90.2,14 96.3,8.9 96.3,86.8 90.2,81.6'), to: { room: 'office', dir: 'e' } },
      { key: 'balcony-photo-1', label: 'Photos', ...traced('8.2,27.2 18.1,30.2 18.1,46.2 8.2,47.5'), route: '/photos' },
      { key: 'balcony-photo-2', label: 'Photos', ...traced('81.6,25.6 89.1,23.2 89.1,49.8 81.6,48.1'), route: '/photos' },
    ] },
  },
  // the bed faces the sea; its closet and bath do not open yet
  bed: {
    w: { name: 'the ocean window', things: [] },
    n: { name: 'the map', things: [] },
    e: { name: 'the bed', things: [
      { key: 'door-bath', label: 'Bath', box: [7.9, 10.9, 17.5, 77.6], shut: true },
      { key: 'bed-photo', label: 'Photos', box: [38.05, 11.8, 24, 25.4], route: '/photos' },
      { key: 'door-closet', label: 'Closet', box: [74.5, 10.9, 17.6, 77.6], shut: true },
    ] },
    s: { name: 'the living room door', things: [
      { key: 'door-living-from-bed', label: 'Living room', box: [.6, 3.6, 25, 91.6], to: { room: 'living', dir: 's' } },
      { key: 'globe', label: 'Spin the globe', spin: true, ...traced('73.12,71.07 72.97,73.80 72.51,76.41 71.77,78.78 70.77,80.82 69.57,82.43 68.21,83.55 66.76,84.12 65.27,84.12 63.82,83.55 62.46,82.43 61.26,80.82 60.26,78.78 59.52,76.41 59.06,73.80 58.91,71.07 59.06,68.35 59.52,65.74 60.26,63.36 61.26,61.33 62.46,59.71 63.82,58.60 65.27,58.03 66.76,58.03 68.21,58.60 69.57,59.71 70.77,61.33 71.77,63.36 72.51,65.74 72.97,68.35') },
      { key: 'bed-photo-2', label: 'Photos', box: [57.3, 9.9, 18.8, 43.1], route: '/photos' },
    ] },
  },
};

/** The lamps in each view: middle and size in % of the view (size: of its width), and at which hours they are lit. When the
 *  power dips in a storm they go out. */
export const LAMPS: Record<string, { at: readonly (readonly [number, number, number])[]; lit: readonly string[] }> = {
  'office-s': { at: [[55.6, 67, 4.6]], lit: ['afternoon', 'evening', 'night'] },
  'office-n': { at: [[75.3, 25.5, 3.7], [92, 25.3, 3]], lit: ['afternoon', 'evening', 'night'] },
  'living-s': { at: [[69.6, 50, .95]], lit: ['afternoon', 'evening', 'night'] },     // the same lamp, through the doorway
  'music-n': { at: [[45, 34.4, 4.8]], lit: ['afternoon', 'evening', 'night'] },
  'music-e': { at: [[31.3, 67.3, 3]], lit: ['afternoon', 'evening', 'night'] },
  'living-e': { at: [[25.2, 25.9, 8.2], [35.8, 25.9, 8.2], [46.1, 25.9, 8.2]], lit: ['afternoon', 'evening', 'night'] },
  'bed-e': { at: [[30.35, 56.5, 5.6], [69.2, 56.5, 5.6]], lit: ['afternoon', 'evening', 'night'] },
  'kitchen-w': { at: [[3.5, -14.5, 25], [39.4, -14.5, 25.7], [77.1, -14.5, 25.8], [68.8, 24.9, 8.2]], lit: ['afternoon', 'evening', 'night'] },
  'kitchen-s': { at: [[101.7, -20, 31]], lit: ['afternoon', 'evening', 'night'] },
  'balcony-e': { at: [[24.4, 30.5, 6], [37.7, 33.1, 3.8], [43.1, 33.1, 3.8], [48.6, 33.1, 3.8]], lit: ['afternoon', 'evening', 'night'] },
  'balcony-n': { at: [[92, 49.8, 4.2]], lit: ['afternoon', 'evening', 'night'] },
  'living-n': { at: [[80.2, 20.3, 14.5]], lit: ['afternoon', 'evening', 'night'] },
};

/** Clockwise: a step to the right. */
const ROUND: readonly Dir[] = ['n', 'e', 's', 'w'];
export const turned = (l: Look, by: 1 | -1): Look => ({ room: l.room, dir: ROUND[(ROUND.indexOf(l.dir) + by + 4) % 4] });
export const isDesk = (l: Look): boolean => l.room === 'office' && l.dir === 'w';
export const same = (a: Look, b: Look): boolean => a.room === b.room && a.dir === b.dir;

/** A place on the map. `area` (x0, y0, x1, y1) and `text` (the middle of its name) in feet on the blueprint; no `to`: not open yet. */
export interface Place { key: string; name: string; area: readonly [number, number, number, number]; text: readonly [number, number]; to?: Look; }
export const PLACES: readonly Place[] = [
  { key: 'office', name: 'Office', area: [0, 0, 13, 13], text: [6.3, 10.45], to: { room: 'office', dir: 'w' } },
  { key: 'balcony', name: 'Balcony', area: [13, 0, 31, 5], text: [16, 2.5], to: { room: 'balcony', dir: 'w' } },
  { key: 'living', name: 'Living room', area: [13, 5, 31, 19], text: [21.8, 7.6], to: { room: 'living', dir: 'n' } },
  { key: 'kitchen', name: 'Kitchen', area: [18, 19, 31, 32], text: [24, 22.7], to: { room: 'kitchen', dir: 'e' } },
  { key: 'bed', name: 'Bedroom', area: [31, 0, 46, 15], text: [38.5, 1.9], to: { room: 'bed', dir: 'w' } },
  { key: 'music', name: 'Music room', area: [0, 13, 13, 23], text: [6.7, 14.7], to: { room: 'music', dir: 'w' } },
  { key: 'closet', name: 'Closet', area: [31, 15, 38, 24], text: [34.8, 19.4] },
  { key: 'bath', name: 'Bath', area: [38, 15, 46, 24], text: [42.6, 18.4] },
  { key: 'guest-bath', name: 'Guest bath', area: [0, 23, 13, 28], text: [6.8, 26.2] },
  { key: 'laundry', name: 'Laundry', area: [0, 28, 13, 32], text: [8.4, 30] },
  { key: 'entry', name: 'Entry', area: [13, 19, 18, 32], text: [15.4, 22] },
];

/** THE GLASS in each view (all of it knocks when tapped, as the desk's window does. Robb): panes as outlines, % of the view, round
 *  what stands in front. `door`: a sliding panel, not there while the doors are open. A new window = its panes here. */
export const GLASS: Record<string, readonly { at: readonly (readonly [number, number])[]; door?: true }[]> = {
  'office-n': [{ at: [[0, 0], [16.3, 0], [16.3, 57], [0, 67]] }],
  'bed-w': [
    { at: [[17.9, 13.9], [32.6, 13.9], [32.6, 76.2], [17.9, 76.2]] }, { at: [[35.8, 13.9], [63.1, 13.9], [63.1, 76.2], [35.8, 76.2]] }, { at: [[66.4, 13.9], [86.6, 13.9], [86.6, 76.2], [66.4, 76.2]] },
  ],
  'living-w': [
    { at: [[6.9, 0], [25.7, 0], [25.7, 97.5], [9.7, 97.5], [9.7, 80], [13.7, 80], [13.7, 70], [6.9, 70]] },
    { at: [[28, 0], [55.7, 0], [55.7, 97.5], [28, 97.5]], door: true }, { at: [[57.9, 0], [85.9, 0], [85.9, 97.5], [57.9, 97.5]], door: true },
    { at: [[88.9, 0], [100, 0], [100, 97.5], [88.9, 97.5]] },
  ],
  // (from the balcony: the fixed panes beside the open doors)
  'balcony-n': [{ at: [[66.6, 6], [75, 0], [75, 100], [66.6, 86]] }], 'balcony-s': [{ at: [[10.6, 0], [27.2, 0], [27.2, 90], [10.6, 100]] }],
  'music-s': [
    { at: [[30.8, 2.8], [42.7, 2.8], [42.7, 40.8], [35.2, 40.8], [34.6, 33], [31.8, 33], [30.8, 40.8]] },
    { at: [[43.7, 2.8], [56.3, 2.8], [56.3, 40.8], [43.7, 40.8]] },
    { at: [[57.3, 2.8], [69.5, 2.8], [69.5, 34], [64, 34], [64, 40.8], [57.3, 40.8]] },
  ],
};
/** Is there glass at x, y (% of the view)? */
export function onGlass(view: string, x: number, y: number, open: boolean): boolean {
  return (GLASS[view] ?? []).some(p => {
    if (p.door && open) return false;
    let hit = false;
    for (let i = 0, j = p.at.length - 1; i < p.at.length; j = i++) { const [ax, ay] = p.at[i], [bx, by] = p.at[j]; if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) hit = !hit; }
    return hit;
  });
}
