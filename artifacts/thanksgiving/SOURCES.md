# Thanksgiving radio playlist: sources

Used by the `thanksgiving-music` seasonal tag (see `code/src/app/seasonal.ts`).

Every recording is by the US Air Force Band, and every arrangement is by
Air Force Band members (named below), so the arrangement, performance and
recording are works of the US government, public domain under 17 U.S.C. § 105.
The tunes are traditional or long public domain (Simple Gifts 1848, Dvořák's
Largo 1893, Amazing Grace 1779/1835); "Over the River" is an original by CMSgt
Larry D. MacTaggart (USAF Band), likewise a government work. Each Commons page
notes the Air Force's public-domain representation.

"This Land Is Your Land" (also in the USAF set) was skipped: Woody Guthrie's
song may still be under copyright.

| File | Performer / arranger | Source |
| --- | --- | --- |
| over-the-river | USAF Concert Band; MacTaggart (Light One Candle, 2004) | https://commons.wikimedia.org/wiki/File:Over_the_River_-_Concert_Band_-_United_States_Air_Force_Band.mp3 |
| simple-gifts | USAF Concert Band; arr. SMSgt (ret.) Robert Thurston (America, 2017) | https://commons.wikimedia.org/wiki/File:Simple_Gifts_(2017)_-_Concert_Band_-_United_States_Air_Force_Band.mp3 |
| shenandoah | USAF Singing Sergeants; arr. CMSgt (ret.) Floyd Werle and CMSgt (ret.) Michael Davis (America, 2017) | https://commons.wikimedia.org/wiki/File:Shenandoah_(2017)_-_Singing_Sergeants_-_United_States_Air_Force_Band.mp3 |
| turkey-in-the-straw | USAF Strings; "American Hoe Down Medley", arr. MSgt Charles Granofsky | https://commons.wikimedia.org/wiki/File:Turkey_in_the_Straw.ogg |
| goin-home | USAF Concert Band; Dvořák, arr. Jari Villanueva (Heritage to Horizons, 2007) | https://commons.wikimedia.org/wiki/File:Goin%27_Home_-_Concert_Band_-_United_States_Air_Force_Band.mp3 |
| amazing-grace | USAF Band Strolling Strings (50th Anniversary) | https://commons.wikimedia.org/wiki/File:Amazing_Grace_(USAFB_strings).ogg |

Served copies in `code/public/audio/thanksgiving/`: 128 kbps, -13 LUFS (same command as artifacts/july-4/SOURCES.md):

```
ffmpeg -i in.mp3 -map_metadata -1 -af loudnorm=I=-13:TP=-1:LRA=11 -ar 44100 -c:a libmp3lame -b:a 128k out.mp3
```

## Desk decorations

| File | What | Source / licence |
| --- | --- | --- |
| maple-leaf-source.png | autumn maple leaf, cut out (garland) | https://pixabay.com/photos/fall-leaves-leaf-transparent-1768366/ (ThomasWolter, Pixabay Content License) |
| oak-leaf-source.png | red oak leaf, cut out (garland) | https://pixabay.com/photos/fall-leaves-leaf-transparent-1768377/ (ThomasWolter, Pixabay Content License) |
| pumpkin-source.png | the pumpkin on the books (tag `thanksgiving-pumpkins`) | supplied by Robb |
