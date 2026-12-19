# Halloween sources

- `scream-source.wav` → `code/public/halloween/scream.mp3` (trimmed, loudness-normalized, mono 44.1 kHz):
  "Female Scream Horror" by NeoPhyTe, SoundBible, **Public Domain**:
  https://soundbible.com/1627-Female-Scream-Horror.html
  Played when the spider jumps at the viewer (double-click it).
- `spider-jump-source.png`: the black spider photo Robb supplied for the jump
  (cut out + split into body / legs by `make-spider-jump.py`).
- `spider-walk-source.mp4`: the garden spider walking on its web (`key-spider-walk.py`).
- `ghost-howl.wav` → `code/public/halloween/ghost-howl.mp3`: the ghost's howl, **synthesized**
  by `make-ghost-howl.py` (original; no sample). Played when the BOO ghost cling is
  double-clicked. (No public-domain ghost howl was found: SoundBible's ghost sounds are
  Attribution / Sampling Plus, Commons only has a zombie moan.)
- `bat-sounds.wav` → `code/public/halloween/bat-sounds.mp3`: the bats' squeaks + wing
  flutter (stereo), **synthesized** by `make-bat-sounds.py` (original; no sample). Played
  when any bat cling is double-clicked.
