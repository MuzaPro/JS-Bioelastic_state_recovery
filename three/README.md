# Bioelastic haptic transducer, three.js version

An interactive model for flavinlab.io. It needs no server code, no accounts and no outside requests.

## Put it on a site

Copy `index.html`, `haptic.js`, `haptic.css`, `LICENSES.txt` and `assets/` into one folder, for example `/haptic/`. The other files are only needed for changes. Then embed it:

```html
<iframe src="/haptic/" title="Interactive model of the bioelastic haptic transducer"
        style="width:100%;height:min(820px,100svh);border:0" loading="lazy"></iframe>
```

Add `#design`, `#mechanism`, `#layout` or `#use` to the address to open on that view.
It must be served over http(s); it does not open from a double-click.

## Change it

- Text: `src/content.js`. The place in the paper is noted beside each part.
- Look: `haptic.css`, and the light in `src/stage.js`.
- After changing anything in `src/`: `npm install`, then `npm run build`.

## What is measured and what is schematic

- Device size and proportions: Extended Data Fig. 1d.
- Energy curves: read from the vector art of Fig. 2b (24 kPa skin). The two curves with current are lightly smoothed.
- Speed of motion, skin colours and force arrows: schematic.
- Wave directions and window layout: Fig. 4 and Methods.
