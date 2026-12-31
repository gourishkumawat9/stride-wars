# Stride Wars

Run a loop on the real map of India and win the ground inside it. Other runners can loop over your land and take it.

## Try it on your computer
1. Install Node.js 22.
2. In this folder run `npm install`, then `npm start`.
3. Open http://localhost:3000 and press **Practice**.

Without a database, everything is wiped when the server stops.

## Put it online (Vercel + Neon)
1. In this folder run `npx vercel --prod`.
2. In the Vercel dashboard open the project, then Storage, and connect a Neon Postgres database. This sets `DATABASE_URL` for you.
3. Run `npx vercel --prod` again. Tables are created on first use.

Phones only give GPS to `https` sites, so real runs need the online version.

## Rules
All in `public/core.js`, used by both the phone and the server:
- Crossing your own trail, or finishing within 50 m of your start, closes a loop.
- Loops under 400 m², or thinner than about 12 m, do not count.
- Runs averaging over 23 km/h are refused.
- Routes are never stored on the server, only land and run totals.

## Files
- `public/index.html`, `home.js`, `css/home.css` home page
- `public/play.html`, `game/`, `css/play.css` the game
- `api/game.js` server
- `lib/db.js` database
- `test/` run with `npm test`

Map: OpenFreeMap, © OpenMapTiles, data from OpenStreetMap.

Photos: Unsplash licence, by Markus Gjengaar, Sopan Shewale, nobleseed, Zoshua Colah, Haberdoedas and Aho. They load from Unsplash.
