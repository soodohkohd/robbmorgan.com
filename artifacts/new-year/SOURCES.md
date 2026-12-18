# New Year's radio playlist: sources

Used by the `new-year-music` seasonal tag (see `code/src/app/seasonal.ts`).
In the spirit of the Vienna New Year's Concert: Strauss, then "Auld Lang Syne".

Every recording is by the US Marine Band, so the RECORDING is a work of the
US government and public domain under 17 U.S.C. § 105; every composition is
public domain (Strauss II 1866, Strauss I 1848, traditional).

| File | Source |
| --- | --- |
| blue-danube | https://commons.wikimedia.org/wiki/File:%22An_der_sch%C3%B6nen,_blauen_Donau%22_performed_by_the_US_Marine_Band.mp3 |
| radetzky-march | https://commons.wikimedia.org/wiki/File:USMC_Band_-_Radetzky_March.mp3 |
| auld-lang-syne | https://commons.wikimedia.org/wiki/File:%22Auld_Lang_Syne%22_performed_by_the_United_States_Marine_Band.mp3 |

Served copies in `code/public/audio/new-year/` are re-encoded to 128 kbps,
loudness normalized to -13 LUFS (same command as artifacts/july-4/SOURCES.md).
