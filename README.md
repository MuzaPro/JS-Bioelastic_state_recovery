# Bioelastic haptic transducer

An interactive 3D model of the bistable transducer in [Bioelastic state recovery for haptic sensory substitution](https://doi.org/10.1038/s41586-024-08155-9), *Nature*, 2024. By [Muza Science](https://www.muzascience.com/). It needs no server code, no accounts and no outside requests.

- **Live:** https://muzapro.github.io/JS-Bioelastic_state_recovery/
- **The first version (2025),** made of rendered animations: https://muzapro.github.io/JS-Bioelastic_state_recovery/archive/2025/ ([files](archive/2025))

## Put it on a site

Copy `index.html`, `haptic.js`, `haptic.css`, `LICENSES.txt` and `assets/` into one folder, for example `/haptic/`. The other files are only needed for changes. Then embed it:

```html
<iframe src="/haptic/" title="Interactive model of the bioelastic haptic transducer"
        style="width:100%;height:clamp(690px,100svh,820px);border:0" loading="lazy"></iframe>
```

Add `#design`, `#mechanism`, `#layout` or `#use` to the address to open on that view.
It must be served over http(s); it does not open from a double-click.

## Change it

- Text: `src/content.js`. The titles and paragraphs are the ones on flavinlab.io/research. The descriptions of the pieces are ours, after the paper.
- Look: `haptic.css`, and the light in `src/stage.js`.
- After changing anything in `src/`: `npm install`, then `npm run build`.

## What is measured and what is schematic

- Device size and proportions: Extended Data Fig. 1d.
- Energy curves: read from the vector art of Fig. 2b (24 kPa skin). The two curves with current are lightly smoothed.
- Magnetic field lines: computed for this geometry with `tools/field.py`, materials as in Extended Data Fig. 3. The current is scaled to match the energy curves of Fig. 2b. The magnet's and the coil's fields are drawn separately, and the coil's lines are denser than the magnet's.
- Vibration: the current alternates below the switching threshold, as in the paper. It is slowed from 50–200 Hz to about 1 Hz, and the coil's lines are drawn at full strength.
- Speed of motion, skin colours and the skin's force arrow: schematic.
- Wave directions and window layout: Fig. 4 and Methods.
