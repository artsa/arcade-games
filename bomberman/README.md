# Bomb Boy

A single-page, installable PWA bomb-and-blast arcade game, built for
touch play on a phone or iPad in **portrait orientation only**, with a
floating joystick and bomb button overlaid on top of the game canvas.
See [DESIGN.md](./DESIGN.md) for the full design rationale and
[CONTRIBUTING.md](./CONTRIBUTING.md) for the development workflow.

## How to play

Blast every enemy before the clock runs out.

- **Move** — drag the on-screen joystick (bottom-left), or use arrow
  keys/WASD on a keyboard.
- **Place a bomb** — tap the bomb button (bottom-right), or press Space.
  A bomb explodes in a plus-shape after ~2.5s, destroying breakable
  walls and killing anything (including you!) caught in the blast.
  Chain reactions: a blast reaching another live bomb detonates it too.
- **Power-ups** drop randomly from destroyed walls — walk over one to
  collect it:
  - **Bomb-up** — place more bombs at once.
  - **Fire-up** — bigger blast radius.
  - **Speed-up** — move faster.
  - **Jump** — hop over the next wall or bomb tile directly ahead.
- **150-second timer.** Clear every enemy before it runs out to win; if
  you clear it fast enough to make the top 5, you'll enter a 3-letter
  arcade initials on the leaderboard.
- Portrait only — rotate back to portrait if you see the "please
  rotate your device" prompt.

## Running it locally

Requires [Node.js](https://nodejs.org/) 24+.

```bash
cd bomberman
npm install
npm run dev
```

Open the printed local URL (defaults to `http://localhost:5173`) in a
browser. Arrow keys/WASD + Space work for development; the on-screen
joystick/bomb button also work with a mouse.

```bash
npm run build       # type-checks and builds the static site into dist/
npm run preview     # serves the built dist/ locally, to sanity-check the build
npm run typecheck   # type-check only, no build
```

Regenerating the placeholder art/audio (not needed unless you want to
tweak the generators — see CONTRIBUTING.md):

```bash
npm run assets:sprites   # needs Pillow: pip install pillow
npm run assets:audio     # needs numpy + lameenc: pip install numpy lameenc
```

## Deploying

`npm run build` produces a fully static site in `dist/` — plain HTML/
CSS/JS plus the `sprites/`/`audio/`/manifest/service-worker assets. Any
static host works; this repo automates four of them via
`.github/workflows/bomberman-*.yml`.

### GitHub Pages (primary, always-on)

Deploys automatically on every push to the default branch that touches
`bomberman/**`, via `.github/workflows/bomberman-deploy-github-pages.yml`.
Needs no secrets — just the built-in `GITHUB_TOKEN` and the repo's
Settings → Pages source set to "GitHub Actions". Served at
`https://<user>.github.io/arcade-games/bomberman/`.

### AWS (S3 + CloudFront)

`.github/workflows/bomberman-deploy-aws.yml` syncs `dist/` to an S3
bucket and invalidates a CloudFront distribution — **skipped
automatically** unless these repo secrets are set:

| Secret | Purpose |
|---|---|
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | IAM credentials with `s3:PutObject`/`s3:DeleteObject` on the bucket and `cloudfront:CreateInvalidation` on the distribution |
| `AWS_REGION` | e.g. `eu-west-1` |
| `S3_BUCKET` | destination bucket name |
| `CLOUDFRONT_DISTRIBUTION_ID` | distribution to invalidate after each deploy |

### Cloudflare Pages

`.github/workflows/bomberman-deploy-cloudflare.yml` runs `wrangler pages
deploy dist` — **skipped automatically** unless these are set:

| Secret | Purpose |
|---|---|
| `CLOUDFLARE_API_TOKEN` | a token with Cloudflare Pages edit permission |
| `CLOUDFLARE_ACCOUNT_ID` | your Cloudflare account ID |

### Codeberg Pages (free, EU-based)

[Codeberg](https://codeberg.org) is a German non-profit (Codeberg e.V.)
offering permanent free static-site hosting from a git repo — see
DESIGN.md §8 for the survey of other European hosts that came up short
on a genuine free tier.

`.github/workflows/bomberman-deploy-codeberg.yml` pushes `dist/` to a
`pages` branch of a mirrored Codeberg repo — **skipped automatically**
unless both of these are set:

| Secret | Purpose |
|---|---|
| `CODEBERG_TOKEN` | a Codeberg access token with push rights to the mirror repo |
| `CODEBERG_REPO` | the mirror repo, as `owner/repo` |

Without them, deploy manually instead:

1. Build: `npm run build`.
2. Push the contents of `dist/` to a `pages` branch of a Codeberg repo
   (see [Codeberg Pages' docs](https://docs.codeberg.org/codeberg-pages/)).
3. The site is served at `https://<user>.codeberg.page/<repo>/`.
