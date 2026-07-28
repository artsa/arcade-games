# Carrot Hunter

A single-page, installable Progressive Web App: a platform-hopping
carrot-collecting arcade game starring a fluffy bunny, built for touch
play on a phone or iPad in **portrait orientation only**, with a floating
joystick and jump button overlaid on top of the game canvas. See
[DESIGN.md](./DESIGN.md) for the full design rationale and
[CONTRIBUTING.md](./CONTRIBUTING.md) for the development workflow.

## How to play

Collect every carrot on the screen without running out of lives.

- **Move** — drag the on-screen joystick (bottom-left), or use arrow
  keys/A-D on a keyboard. You can steer left and right in mid-air too,
  not just on the ground.
- **Jump and glide** — tap the jump button (bottom-right), or press
  Space. The first press from the ground is a full jump; pressing again
  while already airborne makes the bunny flap her ears instead, giving
  her a little extra lift. Tap it rapidly and repeatedly while airborne
  to chain flaps into a long, gentle glide — done well, you can cross
  the entire screen while losing only a couple of bunny-heights of
  height.
- **Carrots** — walk (or fly) into one to collect it. Ordinary carrots
  score more the more you've already collected this run. A few carrots
  float in open air just beneath a platform — too high to reach with a
  single jump, they're only reachable by flapping for extra height or
  gliding in from the side. 2 special golden carrots are worth a flat
  bonus and stun every robot on screen for 6 seconds — touch a stunned
  robot for extra points instead of losing a life.
- **3 lives.** Touching a robot that isn't stunned costs one and
  respawns you at the start with a moment of invulnerability. Collect
  all 20 carrots to win; run out of lives and it's game over.
- **High score entry:** there's no name-entry screen — if your final
  score makes the top 5, you'll pick 3 initials by moving the bunny
  around an on-screen letter grid (steer + jump to pick a letter, the
  same controls as the game itself).
- Portrait only — rotate back to portrait if you see the "please rotate
  your device" prompt.

## Running it locally

Requires [Node.js](https://nodejs.org/) 24+.

```bash
cd bombjack
npm install
npm run dev
```

Open the printed local URL (defaults to `http://localhost:5173`) in a
browser. Arrow keys/A-D + Space work for development; the on-screen
joystick/jump button also work with a mouse.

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
`.github/workflows/bombjack-*.yml`.

### GitHub Pages (primary, always-on)

Deploys automatically on every push to the default branch that touches
this game's files, via `.github/workflows/bombjack-deploy-github-pages.yml`.
Needs no secrets — just the built-in `GITHUB_TOKEN` and the repository's
Settings → Pages source set to "GitHub Actions".

### AWS (S3 + CloudFront)

`.github/workflows/bombjack-deploy-aws.yml` syncs `dist/` to an S3
bucket and invalidates a CloudFront distribution — **skipped
automatically** unless these repository secrets are set:

| Secret | Purpose |
|---|---|
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | IAM credentials with `s3:PutObject`/`s3:DeleteObject` on the bucket and `cloudfront:CreateInvalidation` on the distribution |
| `AWS_REGION` | e.g. `eu-west-1` |
| `S3_BUCKET` | destination bucket name |
| `CLOUDFRONT_DISTRIBUTION_ID` | distribution to invalidate after each deploy |

### Cloudflare Pages

`.github/workflows/bombjack-deploy-cloudflare.yml` runs `wrangler pages
deploy dist` — **skipped automatically** unless these are set:

| Secret | Purpose |
|---|---|
| `CLOUDFLARE_API_TOKEN` | a token with Cloudflare Pages edit permission |
| `CLOUDFLARE_ACCOUNT_ID` | your Cloudflare account ID |

### Codeberg Pages (free, EU-based)

[Codeberg](https://codeberg.org) is a German non-profit (Codeberg e.V.)
offering permanent free static-site hosting from a git repository.

`.github/workflows/bombjack-deploy-codeberg.yml` pushes `dist/` to a
`pages` branch of a mirrored Codeberg repository — **skipped
automatically** unless both of these are set:

| Secret | Purpose |
|---|---|
| `CODEBERG_TOKEN` | a Codeberg access token with push rights to the mirror repository |
| `CODEBERG_REPO` | the mirror repository, as `owner/repo` |

Without them, deploy manually instead:

1. Build: `npm run build`.
2. Push the contents of `dist/` to a `pages` branch of a Codeberg
   repository (see [Codeberg Pages' docs](https://docs.codeberg.org/codeberg-pages/)).
3. The site is served at `https://<user>.codeberg.page/<repo>/`.
