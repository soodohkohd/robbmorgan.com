# July 4th radio playlist: sources

Used by the `july-4-music` seasonal tag (see `code/src/app/seasonal.ts`).

Every recording is by a US military band, so the RECORDING is a work of the
US government and public domain under 17 U.S.C. § 105. Every composition is
public domain too (Sousa marches 1889-1896; traditional / 19th-century songs).
Both halves matter: don't add a government recording of a still-copyrighted
composition.

| File | Performer | Source |
| --- | --- | --- |
| stars-and-stripes-forever | United States Marine Band (2017) | https://commons.wikimedia.org/wiki/File:Sousa%27s_%22The_Stars_and_Stripes_Forever%22_-_United_States_Marine_Band_(2017).mp3 |
| washington-post | United States Marine Band (2017) | https://commons.wikimedia.org/wiki/File:Sousa%27s_%22The_Washington_Post%22_-_United_States_Marine_Band_(2017).mp3 |
| liberty-bell | United States Marine Band (2017) | https://commons.wikimedia.org/wiki/File:Sousa%27s_%22The_Liberty_Bell%22_-_United_States_Marine_Band_(2017).mp3 |
| semper-fidelis | United States Marine Band (2016) | https://commons.wikimedia.org/wiki/File:Sousa%27s_%22Semper_Fidelis%22_-_United_States_Marine_Band_(2016).mp3 |
| battle-hymn-of-the-republic | USAF Heritage of America Band, Concert Band | https://commons.wikimedia.org/wiki/File:Battle_Hymn_of_the_Republic_-_Concert_Band_-_United_States_Air_Force_Heritage_of_America_Band.mp3 |
| yankee-doodle | USAF Heritage of America Band, Concert Band | https://commons.wikimedia.org/wiki/File:Yankee_Doodle_-_Concert_Band_-_United_States_Air_Force_Heritage_of_America_Band.mp3 |
| america-the-beautiful | United States Marine Band (1950s) | https://commons.wikimedia.org/wiki/File:%22America_the_Beautiful%22,_performed_by_the_United_States_Marine_Band_in_the_1950s.oga |

Served copies in `code/public/audio/july-4/` were re-encoded to 128 kbps with
loudness normalized to -13 LUFS (matching the JSB and Christmas tracks):

```bash
ffmpeg -i in.mp3 -map_metadata -1 -af loudnorm=I=-13:TP=-1:LRA=11 -ar 44100 -c:a libmp3lame -b:a 128k out.mp3
```
