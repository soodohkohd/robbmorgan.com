# Seagull sources

Every frame of the landing-page seagull is real video, built by
`artifacts/make-seagull-video.py` into `code/public/seagull/`.

| File | Clip | Used for | License |
| --- | --- | --- | --- |
| `video/pixabay-186651-takeoff.mp4` | [Pixabay #186651](https://pixabay.com/videos/search/seagull%20landing/) "Gull, Bird, Flight, Low-Flying, Landing" | flight: hover/landing-flare loop (5.8-7.8 s), take-off banking away (9.6-11.0 s) | [Pixabay Content License](https://pixabay.com/service/license-summary/), no attribution required |
| `video/pixabay-118020-greenscreen.mp4` | [Pixabay #118020](https://pixabay.com/videos/bird-seagull-green-screen-118020/) "Gull, Seagull, Bird, Green Screen" | perched: preening, looking at you, head turn, alert profile | Pixabay Content License, no attribution required |

`video/hover-frames/` and `video/takeoff-frames/` are the keyed, body-stabilized
flight frames, made by `video/key-flight-frames.py` (water keyed by "teal-ness",
680 px crop so raised wingtips aren't clipped). In the take-off, a second gull
sitting on the water touched the wing in some frames; it was removed by eroding
the mask, keeping the largest piece, and growing it back.
