import "./style.css";

import { InputController } from "./input/InputController";
import { AudioManager } from "./audio/AudioManager";
import { LocalStorageScoreRepository } from "./persistence/localStorageScoreRepository";
import { QueuedScoreRepository } from "./persistence/QueuedScoreRepository";
import { LocalStorageSettingsRepository } from "./persistence/localStorageSettingsRepository";
import { GameEngine, type EngineEvent } from "./engine/GameEngine";
import { Renderer } from "./render/Renderer";
import { UIController } from "./ui/UIController";

async function main(): Promise<void> {
  const canvas = document.getElementById("stage") as HTMLCanvasElement;
  const joystickBase = document.getElementById("joystick-base") as HTMLElement;
  const joystickThumb = document.getElementById("joystick-thumb") as HTMLElement;
  const actionButton = document.getElementById("action-button") as HTMLElement;

  const input = new InputController(joystickBase, joystickThumb, actionButton);
  const scoreRepository = new QueuedScoreRepository(new LocalStorageScoreRepository());
  const settingsRepository = new LocalStorageSettingsRepository();
  const audio = new AudioManager(settingsRepository);

  let forwardEvent: (event: EngineEvent) => void = () => {};
  const engine = new GameEngine(input, audio, scoreRepository, (event) => forwardEvent(event));
  const ui = new UIController(engine, audio, scoreRepository);
  forwardEvent = ui.handleEngineEvent;

  const renderer = await Renderer.create(canvas);

  let lastTime = performance.now();
  function loop(now: number): void {
    const dtMs = Math.min(100, now - lastTime);
    lastTime = now;

    engine.update(dtMs);
    renderer.render(engine, dtMs);
    ui.updateHud();

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

void main();
