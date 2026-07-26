# Arcade Games

A small collection of classic arcade game reimplementations, each a
self-contained single-page web app you can run locally or deploy as a
static site.

## Games

| Game | Description |
|---|---|
| [Pengo](./pengo/) | Push and crush ice blocks to defeat the Sno-Bees. Built for touch play on iPad, with keyboard support for development. |

Each game lives in its own top-level folder with everything it needs:

```
/<game-name>/
  README.md         how to play, how to run, how to deploy
  CONTRIBUTING.md    how to develop this game further
  DESIGN.md          design decisions (if the game has one)
  package.json
  src/
  public/
```

See a game's own README for how to play and run it, and its
CONTRIBUTING.md for the development workflow.
