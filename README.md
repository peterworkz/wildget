# WildGet

Snap real animals. Collect every species.

- **Play:** https://peterworkz.github.io/wildget/
- **AI test, 20 photos:** https://peterworkz.github.io/wildget/evals.html

## Two technical features

| Feature | Why the game needs it | Off the shelf | Built for WildGet |
| --- | --- | --- | --- |
| AI with evals | If the AI names the wrong animal, players stop trusting the game | BioCLIP 2, CLIP ViT-B/16, Transformers.js | 44-species list, "no animal" check, 75% rule, 20-photo test |
| External integration | Finding a rare animal is the reason to go further outside | iNaturalist API | Rarity rule, backup when the API is down |

Results on 18 December 2026, 20 photos, $0 per scan:

| Where | AI | First guess | Not sure, asks the player |
| --- | --- | --- | --- |
| Computers | CLIP checks for an animal, BioCLIP 2 names it | 20/20 | 0/20 |
| Phones | CLIP does both | 16/20 | 6/20 |

BioCLIP 2 (MIT licence, by the Imageomics Institute) is about 300 MB, so phones do not load it. Alone, it saw an animal in 12 of 12 photos that had none. That is why CLIP checks first. Add `?ai=small` to the address to use only CLIP.

Five of the first 20 photos were replaced because they did not show the right animal (for example, only feathers). We chose the new ones before running the AI.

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
