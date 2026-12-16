# Christmas radio playlist: sources

Used by the `christmas-music` seasonal tag (see `code/src/app/seasonal.ts`).

Every recording is by a US military band, so the RECORDING is a work of the
US government and public domain under 17 U.S.C. § 105. Every song is a
traditional carol or 19th-century classical piece, so the COMPOSITION is
public domain too. Both halves matter: a government recording of a modern song
(e.g. "Winter Wonderland") is still a copyrighted composition, so don't add one.

| File | Performer | Source |
| --- | --- | --- |
| hark-the-herald-angels-sing.mp3 | USAF Airmen of Note (jazz), *A Holiday Note From Home* | https://archive.org/details/the-airmen-of-note-a-holiday-note-from-home |
| o-christmas-tree.mp3 | USAF Airmen of Note (jazz), *A Holiday Note From Home* | https://archive.org/details/the-airmen-of-note-a-holiday-note-from-home |
| we-three-kings.mp3 | USAF Airmen of Note (jazz), *A Holiday Note From Home* | https://archive.org/details/the-airmen-of-note-a-holiday-note-from-home |
| carol-of-the-bells.mp3 | USAF Band of the Rockies, Concert Band, *Christmas from the Rockies* (1993) | https://commons.wikimedia.org/wiki/File:Carol_of_the_Bells_-_Concert_Band_-_United_States_Air_Force_Band_of_the_Rockies.mp3 |
| carol-of-the-bells-ukrainian.mp3 | USAF Heritage of America Band, Concert Band, *Holly and Ivy* (1993) | https://commons.wikimedia.org/wiki/File:Carol_of_the_Bells,_Ukrainian_-_Concert_Band_-_United_States_Air_Force_Heritage_of_America_Band.mp3 |
| o-holy-night.mp3 | USAF Heritage of America Band, Concert Band, *A Christmas Festival* (1997) | https://commons.wikimedia.org/wiki/File:O_Holy_Night_-_Concert_Band_-_United_States_Air_Force_Heritage_of_America_Band.mp3 |
| o-holy-night-starlifter.mp3 | USAF Band of Mid-America, Starlifter and Roots in Blue, *The Spirit of the Season* (2020) | https://commons.wikimedia.org/wiki/File:O_Holy_Night_(2020)_-_Starlifter_and_Roots_in_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3 |
| jingle-bells.mp3 | USAF Band of Mid-America, Starlifter and Roots in Blue, *The Spirit of the Season* (2020) | https://commons.wikimedia.org/wiki/File:Jingle_Bells_(2020)_-_Starlifter_and_Roots_in_Blue_-_United_States_Air_Force_Band_of_Mid-America.mp3 |
| waltz-of-the-flowers.mp3 | US Army Band, live at DAR Constitution Hall (Dec 2019) | https://commons.wikimedia.org/wiki/File:P.I._Tchaikovsky%27s_Waltz_of_the_Flowers_Performed_by_The_U.S._Army_Band,_c._2019.mp3 |

Served copies in `code/public/audio/christmas/` were re-encoded to 128 kbps with
loudness normalized to -13 LUFS (matching the JSB tracks):

```bash
ffmpeg -i in.mp3 -map_metadata -1 -af loudnorm=I=-13:TP=-1:LRA=11 -c:a libmp3lame -b:a 128k out.mp3
```
