# Christmas radio playlist: sources

Used by the `christmas-music` seasonal tag (see `code/src/app/seasonal.ts`).
All are US military band recordings: works of the US government, public domain
under 17 U.S.C. § 105. Each Internet Archive item is marked Public Domain Mark 1.0.

| File | Performer | Internet Archive item |
| --- | --- | --- |
| joy-to-the-world.mp3 | US Navy Band | https://archive.org/details/HolidayWishes |
| jesu-joy-of-mans-desiring.mp3 | US Navy Band | https://archive.org/details/HolidayWishes |
| those-glorious-songs-of-olde.mp3 | US Navy Band | https://archive.org/details/HolidayWishes |
| go-tell-it-on-the-mountain.mp3 | US Navy Band | https://archive.org/details/HappyHolidays_495 |
| we-wish-you-a-merry-christmas.mp3 | US Navy Band | https://archive.org/details/HappyHolidays_495 |
| away-in-a-manger.mp3 | US Marine Band | https://archive.org/details/Holiday_Music_Selections-10648 |
| parade-of-the-wooden-soldiers.mp3 | US Marine Band | https://archive.org/details/ParadeOfTheWoodenSoldiers_513 |
| deck-the-halls.mp3 | US Air Force Band | https://archive.org/details/DeckTheHalls_163 |

Served copies in `code/public/audio/christmas/` were re-encoded to 128 kbps with
loudness normalized to -13 LUFS (matching the JSB tracks):

```bash
ffmpeg -i in.mp3 -map_metadata -1 -af loudnorm=I=-13:TP=-1:LRA=11 -c:a libmp3lame -b:a 128k out.mp3
```
