# Pengo

A single-page web reimplementation of the 1982 arcade game *Pengo*, built
for touch play on iPad (with keyboard support for development). See
[DESIGN.md](./DESIGN.md) for the full design rationale and
[CONTRIBUTING.md](./CONTRIBUTING.md) for the development workflow.

## How to play

Push and crush ice blocks to defeat every Sno-Bee on the board before they
reach you.

- **Move** — drag the on-screen joystick (bottom-left), or use arrow
  keys/WASD on a keyboard.
- **Push / crush** — tap the round button (bottom-right), or press
  Space, while facing a block:
  - If there's open space beyond the block, it **slides** away from you
    until it hits something. A Sno-Bee caught in its path **rides along
    with it** and is only squashed once the block stops.
  - If there's no space beyond it, an **ice block is crushed** instead.
    **Diamond blocks can't be crushed** — pushing one against something
    solid just does nothing; they can only be slid into new positions.
- **Push against the outer wall** (facing it with no block in the way) to
  make it vibrate, stunning any Sno-Bee touching that wall edge for a few
  seconds — stunned Sno-Bees can then be crushed with a block, or simply
  walked into, for 100 points.
- **Line up the 3 diamond blocks** in a row or column (by sliding the ice
  around them) for a one-time bonus of 10,000 points (5,000 if a diamond
  touches the outer wall), and it stuns every active enemy.
- Clear a round in **under 60 seconds** for a time bonus. Survive **2
  minutes** without clearing it and the remaining Sno-Bees turn into fast,
  wall-crushing **Blobs** you'll need to avoid or destroy before the round
  ends.
- Sno-Bees mostly wander, but any Sno-Bee within about 2 tiles of you
  will beeline straight for you until it's no longer that close.
- Colliding with a Sno-Bee or Blob that **isn't stunned** costs a life.
  Three lives per game (shown as a row of penguin icons in the HUD), with
  a bonus extra life every 30,000 points — repeating for as long as the
  game continues, not just once.
- 16 rounds, looping indefinitely with increasing difficulty. Each round
  opens with a short intro: a curtain-reveal wipe, the initial eggs
  hatching (you can already move around at this point), then a "get
  ready" fanfare before play begins.

### Scoring reference

| Action | Points |
|---|---|
| Crush 1 Sno-Bee with a sliding block | 400 |
| Crush 2 at once | 1,600 |
| Crush 3 at once | 3,200 |
| Crush an egg before it hatches | 500 |
| Walk over a stunned Sno-Bee | 100 |
| Diamond line bonus | 5,000 or 10,000 |
| Round clear under 60s | up to 3,000 |

## Running it locally

Requires [Node.js](https://nodejs.org/) 18+.

```bash
cd pengo
npm install
npm run dev
```

Open the printed local URL (defaults to `http://localhost:5173`) in a
browser. Arrow keys/WASD + Space work for development; the on-screen
joystick/button also work with a mouse.

```bash
npm run build      # type-checks and builds the static site into dist/
npm run preview    # serves the built dist/ locally, to sanity-check the build
npm run typecheck  # type-check only, no build
```

## Deploying

`npm run build` produces a fully static site in `dist/` — plain HTML/CSS/
JS plus the `maps/`, `sprites/`, and `audio/` assets. Any static host
works; here are four options.

### GitHub Pages

1. Build: `npm run build`.
2. Either push `dist/`'s contents to a `gh-pages` branch (e.g. via the
   [`gh-pages`](https://www.npmjs.com/package/gh-pages) npm package), or
   set up a GitHub Actions workflow that runs `npm ci && npm run build`
   in `pengo/` and deploys `pengo/dist` with
   [`actions/deploy-pages`](https://github.com/actions/deploy-pages).
3. In the repo's Settings → Pages, set the source to that branch/workflow.
4. Since the build uses a relative base path (`./`), it works whether the
   site ends up served at the domain root or under a subpath like
   `https://<user>.github.io/arcade-games/pengo/` — no config changes
   needed either way.

### Cloudflare Pages

1. Connect the `artsa/arcade-games` repo in the Cloudflare dashboard.
2. Set the project root to `pengo/`, build command to `npm run build`,
   and output directory to `dist`.
3. Cloudflare Pages' free tier covers this comfortably.

### UpCloud (Managed Object Storage static hosting)

UpCloud doesn't have a permanent free tier for this (billed from the
start — their docs quote roughly €5/month for a small bucket), but it's
straightforward if you already use UpCloud:

1. Build: `npm run build`.
2. Create a Managed Object Storage bucket, upload the contents of
   `dist/`, and set `index.html` as the static website's index document
   (see [UpCloud's static hosting guide](https://upcloud.com/docs/guides/host-static-website-object-storage/)).

### Codeberg Pages (free, EU-based)

[Codeberg](https://codeberg.org) is a German non-profit (Codeberg e.V.)
offering free static site hosting from a git repo — a genuinely
permanent free tier, unlike most other European hosts we found (see
DESIGN.md §8 for that survey).

1. Build: `npm run build`.
2. Push the contents of `dist/` to a `pages` branch of a Codeberg repo
   (or a branch named after the repo, per
   [Codeberg Pages' docs](https://docs.codeberg.org/codeberg-pages/)).
3. The site is served at `https://<user>.codeberg.page/<repo>/`.
