# Game artwork — what to generate and where it goes

Every game ships with drawn SVG cover art, so nothing is ever missing. Uploading a picture
for a game **replaces** that drawing in both places it appears, and nothing else changes:
no code, no deploy, no restart.

## The two slots

| Slot | Admin field | Where it shows | Size to generate | Safe area |
| --- | --- | --- | --- | --- |
| Tile | **Tile artwork** | Lobby grid and the recommended rail | 800 × 640 (5:4) | Keep the subject centred; the bottom third carries the game's name and tagline |
| Banner | **Second artwork** | The header at the top of the game's own screen | 1600 × 640 (5:2) | Keep the left 45% quiet — the title, subtitle and fairness link sit there |
 
Both are cropped with `object-cover`, so anything important should sit away from the edges.
A dark scrim is drawn over the picture, under the text, so the labels stay readable on any
artwork — you do not need to leave space that is literally empty, just visually calm.

## The two ways a picture gets in

1. **Shipped with the site.** Files live in `apps/web/public/art/<slug>-tile.jpg` and
   `<slug>-banner.jpg` and are listed in the `BUNDLED` map in
   `apps/web/src/components/game-cover.tsx`. They are in git, so every environment gets
   them on the next deploy without anybody touching the admin panel.
2. **Uploaded by an operator.** Admin panel → Catalogue → the game's row → *Edit* → Tile
   artwork / Second artwork → Save. PNG, JPEG, WebP or GIF, 3 MB maximum. Uploads live on
   the API's volume, survive redeploys and are included in the backups.

An upload always wins over a shipped file, and a shipped file wins over the drawn cover.
So artwork can ship with a release and still be swapped by an operator later without a
deploy.

**Keep the files small.** These are phone screens: crop and compress before committing.
From a 1408 × 768 generation, for example:

```sh
sips -c 563 1408 in.png --out banner.png && sips -z 560 1400 banner.png
sips -c 768 960  in.png --out tile.png   && sips -z 640 800  tile.png
sips -s format jpeg -s formatOptions 82 banner.png --out apps/web/public/art/<slug>-banner.jpg
sips -s format jpeg -s formatOptions 82 tile.png   --out apps/web/public/art/<slug>-tile.jpg
```

That turns a 1.7 MB PNG into about 150 KB without anything visible changing.

## House style

Dubai Club is deep purple and gold: `#2e1065` and `#7e22ce` for the ground, `#a855f7` for
the light, `#f0b90b`/`#e0a92e` for the metal. Put that in every prompt so the lobby reads
as one product rather than seventeen stock images.

Append this to every prompt:

> Mobile casino game cover art, deep purple and gold palette (#2e1065, #7e22ce, #a855f7,
> #f0b90b), dramatic rim lighting, polished 3D render, rich but clean background with
> depth of field, no text, no words, no letters, no logos, no watermark, no people's faces,
> centred subject, high detail, 4K.

Two things to insist on: **no text** (the app draws the name itself, and generated
lettering is almost always misspelled) and **no real brand marks**.

## The games

| Game | Slug | Section | Subject for the prompt |
| --- | --- | --- | --- |
| Colour Prediction 30s/1m/3m/5m | `colour-30s` … `colour-5m` | Colour prediction | Three glowing orbs — green, red, violet — orbiting a countdown ring |
| Skyward | `skyward` | Crash | A rocket climbing a burning curve over a night skyline |
| Dice | `dice` | Originals | Two chrome-and-gold dice mid-tumble on a velvet table |
| Mines | `mines` | Originals | A five-by-five grid of glowing tiles, one flipped to a gem, one to a mine |
| Limbo | `limbo` | Originals | A soaring multiplier bar chart breaking through a laser target line |
| Plinko | `plinko` | Originals | A golden ball bouncing down a peg pyramid into lit buckets |
| Keno | `keno` | Originals | Numbered lottery balls tumbling out of a glass drum |
| **Dragon Tower** | `tower` | Originals | A tall stepped tower of glowing tiles climbing into the clouds, a cracked dragon egg at the summit, embers in the air |
| **Fortune Wheel** | `fortune` | Originals | *Artwork shipped.* A huge upright prize wheel in gold and purple, pointer glinting, motion blur on the rim |
| **Lucky 7 Up-Down** | `lucky7` | Originals | Two dice frozen mid-air beside a giant glowing golden 7 |
| **Desert Gold** | `desert-gold` | Slots | A five-reel slot cabinet in gold, reels showing sevens, diamonds and an oil lamp, Rupees spilling out, desert dunes behind |
| **Palm Roulette** | `roulette` | Table | A single-zero roulette wheel seen at a low angle, ivory ball caught in a red pocket, Dubai skyline bokeh behind |
| **Andar Bahar** | `andar-bahar` | Card | A joker card standing upright between two fanned piles of cards on green felt, gold trim |
| **Dragon Tiger** | `dragon-tiger` | Card | Two cards face to face, a gold dragon and a gold tiger rearing on either side, sparks between them |

The seven in bold are new.

## Example prompts

**Dragon Tower (banner, 1600 × 640)**

> A towering stack of glowing floating tiles climbing into storm clouds, a cracked golden
> dragon egg glowing at the summit, embers and gold sparks drifting upward, the tower
> standing on the right two thirds of the frame with open sky on the left. Mobile casino
> game cover art, deep purple and gold palette (#2e1065, #7e22ce, #a855f7, #f0b90b),
> dramatic rim lighting, polished 3D render, rich background with depth of field, no text,
> no words, no letters, no logos, no watermark, centred subject, high detail, 4K.

**Desert Gold (tile, 800 × 640)**

> An ornate golden five-reel slot machine cabinet seen head on, reels showing lucky sevens,
> diamonds and a genie's oil lamp, gold Rupees spilling from the tray, moonlit desert dunes
> blurred behind. Mobile casino game cover art, deep purple and gold palette (#2e1065,
> #7e22ce, #a855f7, #f0b90b), dramatic rim lighting, polished 3D render, no text, no words,
> no letters, no logos, no watermark, centred subject, high detail, 4K.

**Palm Roulette (banner, 1600 × 640)**

> A single-zero roulette wheel photographed at a low dramatic angle on the right of the
> frame, polished gold frets, an ivory ball caught in a red pocket, a blurred night skyline
> of towers behind, empty dark space on the left. Mobile casino game cover art, deep purple
> and gold palette (#2e1065, #7e22ce, #a855f7, #f0b90b), dramatic rim lighting, polished 3D
> render, depth of field, no text, no words, no letters, no logos, no watermark, high
> detail, 4K.

## Naming the files you send back

`<slug>-tile.png` and `<slug>-banner.png`, e.g. `tower-tile.png`, `roulette-banner.png`.
Named that way they can be attached to the right games in one pass.
