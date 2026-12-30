import { outline } from '../outline';
/* THE ROOMS round the desk. Every view is a 90-degree picture taken from ONE spot in its room, so the views of a room are
 * the four sides of a cube and turning between them is a real turn. The desk is the office's west side.
 * Pictures: public/rooms/<room>-<dir>-<time>.webp, from artifacts/apartment/ (README there). */
export type Dir = 'n' | 'e' | 's' | 'w';
export type Room = 'office' | 'living';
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
  /** ... or the balcony's sliding doors, which slide open and shut ... */
  doors?: true;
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
      { key: 'ukulele', label: 'Music', ...traced('62.65,64.55 63.35,64.1 64.1,64.4 64.1,65.1 64.45,65.1 64.52,65.4 64.4,65.65 64.15,65.7 64.2,66.65 64.4,66.5 64.6,66.8 64.5,67.05 64.3,67.3 64.25,67.7 64.15,68.6 64.22,68.7 64.87,74.8 65.2,75.0 65.7,75.6 66.05,76.55 66.13,77.6 66.0,78.7 66.2,79.4 66.7,80.55 67.0,81.6 67.1,82.7 66.93,83.85 66.5,84.7 65.8,85.3 64.8,85.6 64.05,85.35 63.4,84.4 63.05,83.2 62.98,81.95 63.18,80.7 63.42,79.6 63.35,79.0 62.95,78.1 62.83,77.1 63.0,76.05 63.45,75.35 63.9,75.05 63.42,68.9 63.05,67.9 63.0,67.4 62.75,67.45 62.5,67.45 62.4,67.1 62.55,66.85 62.92,66.95 62.82,66.0 62.3,66.0 62.17,65.7 62.3,65.3 62.72,65.55'), route: '/music' },
      { key: 'door-living', label: 'Living room', box: [75.66, 6.5, 16.52, 76.95], to: { room: 'living', dir: 'n' } },
    ] },
  },
  living: {
    w: { name: 'the balcony', things: [
      { key: 'sliding-doors', label: 'Sliding doors', box: [51.1, 44.1, 11, 22], doors: true },
    ] },
    s: { name: 'the office door', things: [
      { key: 'door-music', label: 'Music room', box: [11.72, 10.5, 18.5, 83.3], shut: true },
      { key: 'living-photo-1', label: 'Photos', box: [34.52, 17.9, 14.45, 33.93], route: '/photos' },
      { key: 'door-office', label: 'Office', box: [53.53, 12.2, 17.61, 82.9], to: { room: 'office', dir: 's' } },
      { key: 'living-photo-2', label: 'Photos', box: [75.67, 17, 15.33, 35.7], route: '/photos' },
    ] },
    e: { name: 'the kitchen', things: [
      { key: 'door-front', label: 'Front door', box: [65.44, 29.4, 2.46, 33.3], shut: true },
    ] },
    n: { name: 'the bedroom door', things: [
      { key: 'living-photo-3', label: 'Photos', box: [20, 22.2, 12.26, 28.7], route: '/photos' },
      { key: 'door-bedroom', label: 'Bedroom', box: [37.42, 16.9, 14.91, 66.3], shut: true },
      { key: 'living-photo-4', label: 'Photos', ...traced('59.65,24.5 74.68,24.5 74.87,25.5 75.3,26.6 75.78,27.4 76.45,28.0 77.3,28.2 77.8,28.2 77.8,48.2 59.65,48.2'), route: '/photos' },
    ] },
  },
};

/** The lamps in each view: middle and size in % of the view (size: of its width), and at which hours they are lit. When the
 *  power dips in a storm they go out. */
export const LAMPS: Record<string, { at: readonly (readonly [number, number, number])[]; lit: readonly string[] }> = {
  'office-s': { at: [[55.6, 67, 4.6]], lit: ['morning', 'afternoon', 'evening', 'night'] },
  'office-n': { at: [[76.2, 25.5, 3], [92, 25.3, 3]], lit: ['evening', 'night'] },
  'living-s': { at: [[69.6, 50, .95]], lit: ['afternoon', 'evening', 'night'] },     // the same lamp, through the doorway
  'living-e': { at: [[25.2, 25.9, 8.2], [35.8, 25.9, 8.2], [46.1, 25.9, 8.2]], lit: ['night'] },
  'living-n': { at: [[80.2, 20.3, 14.5]], lit: ['night'] },
};

/** Clockwise: a step to the right. */
const ROUND: readonly Dir[] = ['n', 'e', 's', 'w'];
export const turned = (l: Look, by: 1 | -1): Look => ({ room: l.room, dir: ROUND[(ROUND.indexOf(l.dir) + by + 4) % 4] });
export const isDesk = (l: Look): boolean => l.room === 'office' && l.dir === 'w';
export const same = (a: Look, b: Look): boolean => a.room === b.room && a.dir === b.dir;

/** A place on the map. `area` (x0, y0, x1, y1) and `text` (the middle of its name) in feet on the blueprint; no `to`: not open yet. */
export interface Place { key: string; name: string; area: readonly [number, number, number, number]; text: readonly [number, number]; to?: Look; }
export const PLACES: readonly Place[] = [
  { key: 'office', name: 'Office', area: [0, 0, 13, 13], text: [6.3, 9.7], to: { room: 'office', dir: 'w' } },
  { key: 'balcony', name: 'Balcony', area: [13, 0, 31, 5], text: [19, 2.5], to: { room: 'living', dir: 'w' } },
  { key: 'living', name: 'Living room', area: [13, 5, 31, 19], text: [21.8, 7.6], to: { room: 'living', dir: 'n' } },
  { key: 'kitchen', name: 'Kitchen', area: [18, 19, 31, 32], text: [23.7, 26.8], to: { room: 'living', dir: 'e' } },
  { key: 'bedroom', name: 'Bedroom', area: [31, 0, 46, 15], text: [38.5, 4.4] },
  { key: 'music', name: 'Music room', area: [0, 13, 13, 23], text: [7.4, 18.8] },
  { key: 'closet', name: 'Closet', area: [31, 15, 38, 24], text: [34.8, 19.4] },
  { key: 'bath', name: 'Bath', area: [38, 15, 46, 24], text: [42.6, 18.4] },
  { key: 'guest-bath', name: 'Guest bath', area: [0, 23, 13, 28], text: [6.8, 26.2] },
  { key: 'laundry', name: 'Laundry', area: [0, 28, 13, 32], text: [8.4, 30] },
  { key: 'entry', name: 'Entry', area: [13, 19, 18, 32], text: [15.4, 22] },
];
