/* What sticks to the BALCONY'S SLIDING DOORS (window clings: shamrock-clings.ts, door-halloween.ts). One svg.sheet per panel, in px of
 * the living-w picture (left panel's glass x 431-855, right panel's 890-1319); a sheet slides with its panel (.doors in
 * rooms.scss, the same time and curve). An open panel stands behind the fixed pane beside it and is seen through it: the
 * stickers go behind the posts (x 396-430, 1320-1366) and the curtain (to x 106). */
export const DOOR_GLASS = `
  .doors { position: absolute; left: -0.15%; top: -9.122%; width: 100.3%; height: 118.245%; pointer-events: none;
    clip-path: polygon(6.9% 0, 25.8% 0, 25.8% 99%, 28% 99%, 28% 0, 85.9% 0, 85.9% 99%, 88.95% 99%, 88.95% 0, 100% 0, 100% 100%, 6.9% 100%); }
  .doors .sheet { position: absolute; inset: 0; width: 100%; height: 100%; transition: transform 1.5s cubic-bezier(0.45, 0.05, 0.25, 1); }
  .doors.open .sheet { transform: translateX(-26.91%); }
  .doors.open .sheet + .sheet { transform: translateX(26.91%); }
  @media (prefers-reduced-motion: reduce) { .doors .sheet { transition: none; } }
`;
