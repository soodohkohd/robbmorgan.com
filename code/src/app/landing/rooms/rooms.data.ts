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
  /** A section page ... */
  route?: string;
  /** ... or a page elsewhere, in a new tab ... */
  href?: string;
  /** ... or a doorway to walk through: where you come out, and which way you face. */
  to?: Look;
  /** ... or a door that does not open yet. */
  shut?: true;
}
export interface View { name: string; things: readonly Thing[]; }

export const VIEWS: Record<Room, Record<Dir, View>> = {
  office: {
    w: { name: 'the desk', things: [] },
    s: { name: 'the certificates', things: [
      // each certificate opens its own verify page (the /certs page is for phones; keep the links in step with it)
      { key: 'cert-cs50p', label: 'CS50P: Python', box: [14.3, 4.7, 23, 28.6], href: 'https://courses.edx.org/certificates/a694503f837b4a84b2ea25f977255e1f' },
      { key: 'cert-cs50x', label: 'CS50X: Computer Science', box: [38.6, 4.6, 22.7, 28.6], href: 'https://courses.edx.org/certificates/a83f6c354fef46f1903af0a092dd7082' },
      { key: 'cert-calarts', label: 'CalArts: UI Design', box: [62.7, 3.7, 20.6, 30.5], href: 'https://www.coursera.org/account/accomplishments/verify/VNWN45X3J59P' },
      { key: 'camera', label: 'Photos', box: [42, 81, 8.3, 15.2], route: '/photos' },
    ] },
    e: { name: 'the bookcase', things: [
      // each opens the novels page on that book
      { key: 'novel-whispers', label: 'Whispers of Time', box: [41.2, 14.5, 5.4, 14.3], route: '/novels?novel=whispers-of-time' },
      { key: 'novel-concordance', label: 'Concordance', box: [56.9, 14.5, 5.4, 14.3], route: '/novels?novel=concordance' },
    ] },
    n: { name: 'the living room door', things: [
      { key: 'office-photo', label: 'Photos', box: [42.2, 6.9, 27.6, 36], route: '/photos' },
      { key: 'ukulele', label: 'Music', box: [62.8, 64, 4.5, 21.5], route: '/music' },
      { key: 'door-living', label: 'Living room', box: [75.5, 6.7, 16.5, 77], to: { room: 'living', dir: 'n' } },
    ] },
  },
  living: {
    w: { name: 'the ocean', things: [] },
    s: { name: 'the office door', things: [
      { key: 'door-music', label: 'Music room', box: [11.8, 10.4, 17.8, 83.5], shut: true },
      { key: 'living-photo-1', label: 'Photos', box: [34.4, 18, 14.6, 34.2], route: '/photos' },
      { key: 'door-office', label: 'Office', box: [53.4, 12.2, 17.6, 83], to: { room: 'office', dir: 's' } },
      { key: 'living-photo-2', label: 'Photos', box: [75.5, 17, 15.5, 36], route: '/photos' },
    ] },
    e: { name: 'the kitchen', things: [
      { key: 'door-front', label: 'Front door', box: [65.3, 28.3, 2.8, 35], shut: true },
    ] },
    n: { name: 'the bedroom door', things: [
      { key: 'living-photo-3', label: 'Photos', box: [20, 21.8, 12.5, 29], route: '/photos' },
      { key: 'door-bedroom', label: 'Bedroom', box: [37.3, 16.4, 15.3, 66.8], shut: true },
      { key: 'living-photo-4', label: 'Photos', box: [59.4, 24.2, 18.5, 24.2], route: '/photos' },
    ] },
  },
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
