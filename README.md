# WildGet

Snap real animals. Collect every species.

- **Play:** https://peterworkz.github.io/wildget-prototype/
- **Homework submission (problem, wireframes, test script):** https://peterworkz.github.io/wildget-prototype/submission.html

## How it works

1. Tap Scan and photograph an animal, upload a photo, or tap a practice photo.
2. A CLIP vision model runs in the browser and compares the photo with 44 species and a list of things that are not animals.
3. New species earn XP: 25 for common, 100 for rare. Then fun facts, then your library.

Photos stay on your device. If you allow location, WildGet sends a position rounded to about 10 km to iNaturalist to count local sightings and name the area.

## Code

| File | What it does |
| --- | --- |
| `index.html`, `style.css` | Page and styles |
| `app.js` | Screens A to J from the journey map, camera, AI, rarity, saved game |
| `data.js` | Generated: species, AI text vectors, practice photos |
| `tools/species.mjs` | Edit this to add species or facts |
| `tools/build-data.mjs` | Rebuilds `data.js` (`cd tools && npm i && npm run data`) |
| `wireframes/` | Wireframes as SVG, PNG and an editable Excalidraw file |

Run it locally with `python3 -m http.server 8123`, then open http://localhost:8123.

## Known limits

- The pitch plans BioCLIP 2 on the iPhone. It is too large for a web page, so this prototype uses the smaller CLIP ViT-B/16. It can confuse similar species.
- It knows 44 species. Other animals get the closest match.
- The library is saved in one browser only. There are no accounts yet.

Practice photos are CC0, from iNaturalist.
