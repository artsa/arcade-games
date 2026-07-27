import "./style.css";

import { AudioManager } from "./audio/AudioManager";
import { GameEngine } from "./engine/GameEngine";
import { InputController } from "./input/InputController";
import { LocalStorageScoreRepository } from "./persistence/localStorageScoreRepository";
import { LocalStorageSettingsRepository } from "./persistence/localStorageSettingsRepository";
import { QueuedScoreRepository } from "./persistence/QueuedScoreRepository";
import { Renderer } from "./render/Renderer";
import { OrientationGuard } from "./ui/orientationGuard";
import { UIController } from "./ui/UIController";
import { registerServiceWorker } from "./sw-register";

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

async function main(): Promise<void> {
  registerServiceWorker();

  const scoreRepo = new QueuedScoreRepository(new LocalStorageScoreRepository());
  const settingsRepo = new LocalStorageSettingsRepository();
  const engine = new GameEngine(scoreRepo, settingsRepo);
  await engine.init();

  const canvas = el<HTMLCanvasElement>("stage");
  const renderer = await Renderer.create(canvas);

  const input = new InputController(
    el<HTMLElement>("joystick-base"),
    el<HTMLElement>("joystick-thumb"),
    el<HTMLElement>("bomb-button"),
  );

  const audio = new AudioManager();
  audio.setMuted(engine.muted);

  const ui = new UIController(engine);
  new OrientationGuard(el<HTMLElement>("orientation-guard"));

  window.addEventListener("resize", () => renderer.resize());
  window.addEventListener("orientationchange", () => renderer.resize());

  let lastTime: number | null = null;
  let previousState = engine.state;
  let previousMuted = engine.muted;

  function frame(now: number): void {
    if (lastTime === null) lastTime = now;
    const dtMs = Math.min(48, now - lastTime);
    lastTime = now;

    const inputState = input.poll();
    engine.update(dtMs, inputState);
    ui.handleInitialsInput(inputState);

    const events = engine.drainEvents();
    audio.handleEvents(events);
    renderer.handleEvents(events, engine);
    for (const event of events) {
      if (event.type === "round-lost") {
        ui.recordLoseReason(engine.player.alive ? "time" : "died");
      }
    }

    if (previousState === "title" && engine.state !== "title") {
      audio.startMusic();
    }
    previousState = engine.state;

    if (engine.muted !== previousMuted) {
      audio.setMuted(engine.muted);
      previousMuted = engine.muted;
    }

    ui.sync();
    renderer.render(engine, dtMs);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

void main();
