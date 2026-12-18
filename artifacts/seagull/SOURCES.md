# Window-dove sources

Every frame of the landing-page window visitor is video from Pixabay under the
[Pixabay Content License](https://pixabay.com/service/license-summary/) (free,
no attribution required). The `.mp4` files are gitignored
(`artifacts/**/*.mp4`); re-download from the links if needed.

| File | Source | Used for |
| --- | --- | --- |
| `video/pixabay-366120-dove-greenscreen.mp4` | [#366120](https://pixabay.com/videos/white-dove-dove-bird-flight-flying-366120/) white dove facing the camera, green screen, 4K | the LANDING (frames 297-448, one wingbeat): `make-dove-flight.py` |
| `video/pixabay-116725-white-dove-greenscreen.mp4` | [#116725](https://pixabay.com/videos/white-pigeon-pigeon-dove-bird-116725/) white dove standing, green screen | the SITTING loop (1.8-15.3 s): `make-dove-perched.py` |
| `video/pixabay-10845-dove-back-black.mp4` | [#10845](https://pixabay.com/videos/dove-pigeon-bird-flight-flying-10845/) dove seen from behind, 3D render on black | the TAKE-OFF (graded to the real dove's white): `make-dove-flight.py` |
