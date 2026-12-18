# Seagull / dove sources

Every frame of the landing-page window visitor is real video. Both clips are
from Pixabay under the [Pixabay Content License](https://pixabay.com/service/license-summary/)
(free, no attribution required). The `.mp4` files are gitignored
(`artifacts/**/*.mp4`); re-download from the links if needed.

| File | Source | Used for |
| --- | --- | --- |
| `video/pixabay-366120-dove-greenscreen.mp4` | [Pixabay #366120](https://pixabay.com/videos/white-dove-dove-bird-flight-flying-366120/) white dove, green screen, 4K | the FLYING bird (landing + take-off): frames 297-448, one full wingbeat. Built by `artifacts/make-dove-flight.py` |
| `video/pixabay-118020-greenscreen.mp4` | [Pixabay #118020](https://pixabay.com/videos/bird-seagull-green-screen-118020/) gull, green screen | the PERCHED gull: preening, looking at you, head turn, alert profile. Built by `artifacts/make-seagull-video.py` (dark head spots painted out by `whitehead.py`, eyes kept) |
