# Arcade Games

A small collection of classic arcade game reimplementations, each a
self-contained single-page web app you can run locally or deploy as a
static site.

## Games

| Game | Description |
|---|---|
| [Pengo](./pengo/) | Push and crush ice blocks to defeat the Sno-Bees. Built for touch play on iPad, with keyboard support for development. |
| [Bomb Boy](./bomberman/) | Place bombs, break walls, and blast every enemy before the clock runs out. An installable, offline-capable PWA for phone/iPad, portrait only, with a floating joystick and bomb button overlaid on the game canvas. |
| [Carrot Hunter](./bombjack/) | Hop and glide between platforms as a fluffy bunny, collect every carrot, and dodge the cute evil robots before they catch you. An installable, offline-capable PWA for phone/iPad, portrait only, with a floating joystick and jump button overlaid on the game canvas. |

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
