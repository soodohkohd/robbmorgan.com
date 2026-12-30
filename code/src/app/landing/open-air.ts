import { signal } from '@angular/core';

/* THE BALCONY'S SLIDING DOORS, and what they do to every sound from outside (Robb: with them open it should be "clearer,
 * crisper"). Shut, everything is heard through the walls and the glass, exactly as before. Glass takes the top end away,
 * so OPEN puts it back: each outside sound (rain, wind, thunder: weather/thunder.ts; fireworks/fireworks.ts) has a second,
 * bright path that is silent while the doors are shut and comes in as they slide. In the office, a room further from the
 * open doors, less of it arrives. */
export const doorsOpen = signal(false);

/** The sea's clock (ocean-flow.ts): a wave reaches the beach every SWELL_S seconds from SEA_T0 on, in every window, and is HEARD then. */
export const SEA_T0 = typeof performance !== 'undefined' ? performance.now() : 0, SWELL_S = 6.5;

/** How open the house is to the outside where the visitor stands, 0..1. */
let air = 0;
const ears = new Set<(air: number, seconds: number) => void>();
export const openAir = (): number => air;
/** `f` is told now and at every change: how open, and over how many seconds. */
export function onOpenAir(f: (air: number, seconds: number) => void): void { ears.add(f); f(air, 0.05); }
export function setOpenAir(v: number, seconds = 1.3): void { if (v === air) return; air = v; ears.forEach(f => f(v, seconds)); }
