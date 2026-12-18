# WildGet

Snap real animals. Collect every species.

- **Play:** https://peterworkz.github.io/wildget/
- **AI test, 20 photos:** https://peterworkz.github.io/wildget/evals.html

## Two technical features

| Feature | Why the game needs it | Off the shelf | Built for WildGet |
| --- | --- | --- | --- |
| AI with evals | If the AI names the wrong animal, players stop trusting the game | CLIP ViT-B/16, Transformers.js | 44-species list, "no animal" check, 75% rule, 20-photo test |
| External integration | Finding a rare animal is the reason to go further outside | iNaturalist API | Rarity rule, backup when the API is down |

Result on 18 December 2026: 14 of 20 right on the first guess, 17 of 20 in the top 3, $0 per scan. BioCLIP 2 scored 17 and 19 on the same photos, run on a laptop.

## Where things are

| Path | What it does |
| --- | --- |
| `docs/` | The live game. GitHub Pages serves this folder |
| `docs/app.js` | Screens, saved game, iNaturalist |
| `docs/ai.js` | The AI, shared by the game and the test page |
| `docs/evals/` | Test photos, right answers and saved results |
| `tools/species.mjs` | Edit this to add species, then run `cd tools && npm i && npm run data` |
| `server.js` | Next step, not live: accounts and libraries in Postgres. Run with `npm i && npm start` |

Photos never leave the device. If the player allows location, a position rounded to about 10 km goes to iNaturalist.
