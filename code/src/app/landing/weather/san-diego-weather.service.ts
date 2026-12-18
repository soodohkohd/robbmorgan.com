import { Injectable, signal } from '@angular/core';

import type { Weather } from './weather';

/**
 * The live weather in San Diego (the coast the window looks out on), from
 * Open-Meteo: free, no API key, CORS-enabled. Every visitor sees the same
 * San Diego weather, whatever their own location.
 *
 * Mapping (WMO weather codes + 10 m wind):
 *   95-99 (thunderstorm), or heavy rain (65, 67, 82)  -> storm
 *   51-67, 80-82 (drizzle / rain / showers)           -> rain
 *   45, 48 (fog)                                      -> fog
 *   otherwise, wind >= 30 km/h                        -> wind
 *   otherwise                                         -> clear
 *
 * Cached in sessionStorage for 30 min and re-checked every 30 min while the
 * page is open. Any failure leaves the last value (or 'clear').
 */
const URL = 'https://api.open-meteo.com/v1/forecast?latitude=32.7157&longitude=-117.1611'
  + '&current=weather_code,wind_speed_10m&wind_speed_unit=kmh';
const KEY = 'rm-sd-weather';
const TTL = 30 * 60_000;

export function weatherFor(code: number, windKmh: number): Weather {
  if (code >= 95 || code === 65 || code === 67 || code === 82) return 'storm';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (windKmh >= 30) return 'wind';
  return 'clear';
}

@Injectable({ providedIn: 'root' })
export class SanDiegoWeather {
  readonly current = signal<Weather>('clear');

  constructor() {
    if (typeof window === 'undefined') return;
    try {
      const c = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { w: Weather; at: number } | null;
      if (c) this.current.set(c.w);
      if (c && Date.now() - c.at < TTL) { this.schedule(TTL - (Date.now() - c.at)); return; }
    } catch { /* ignore */ }
    void this.refresh();
  }

  private schedule(ms: number): void {
    setTimeout(() => void this.refresh(), ms);
  }

  private async refresh(): Promise<void> {
    try {
      const r = await fetch(URL);
      if (r.ok) {
        const j = await r.json();
        const w = weatherFor(Number(j?.current?.weather_code ?? 0), Number(j?.current?.wind_speed_10m ?? 0));
        this.current.set(w);
        sessionStorage.setItem(KEY, JSON.stringify({ w, at: Date.now() }));
      }
    } catch { /* offline / blocked: keep what we have */ }
    this.schedule(TTL);
  }
}
