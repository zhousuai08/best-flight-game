// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play,
// paused, game over and mission complete.
//
// ?seed=N fixes the world. ?shot=flight|takeoff|landing|complete (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COMPLETE, EVENT_CRASH, EVENT_FAIL, EVENT_LAND, EVENT_LOW_FUEL, EVENT_RING, EVENT_TAKEOFF } from './world.js';
import { ACTION_CONFIRM, ACTION_NEXT_MISSION, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: scene.best, selectedMission: 0, message: '' }, world);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let selectedMission = 0;
  let message = '';
  let messageUntil = 0;
  let accumulator = 0;
  let last = performance.now();

  function announce(text) {
    status.textContent = text;
  }

  function flash(text, seconds) {
    message = text;
    messageUntil = performance.now() + seconds * 1000;
  }

  function startGame() {
    world.reset(selectedMission);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.click();
    announce(`Flying mission ${selectedMission + 1}. ${world.state.mission.name}.`);
    flash('Full throttle — take off!', 3);
  }

  function endGame() {
    const state = world.state;
    if (state.status === 'complete') {
      screen = SCREEN_COMPLETE;
      audio.land();
      if (state.score > best) {
        best = state.score;
        saveBest(best);
      }
      announce(`Mission complete. Score ${state.score}.`);
    } else {
      screen = SCREEN_OVER;
      audio.crash();
      announce(state.message || 'Crashed.');
    }
  }

  function nextMission() {
    selectedMission = (selectedMission + 1) % 3;
    audio.click();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_NEXT_MISSION && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_COMPLETE)) {
      nextMission();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startGame();
    else if (actions & ACTION_CONFIRM && (screen === SCREEN_OVER || screen === SCREEN_COMPLETE)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function steer() {
    const mouse = input.mouse();
    let bank = input.bank();
    let pitch = input.pitch();
    if (mouse) {
      bank = Math.max(-1, Math.min(1, (mouse.x - 0.5) * 2.4));
      pitch = Math.max(-1, Math.min(1, (0.5 - mouse.y) * 2.2));
    }
    return { bank, pitch, throttle: input.throttle() };
  }

  function step() {
    const state = world.state;
    const events = world.step(STEP, steer());
    if (events & EVENT_TAKEOFF) flash('Airborne! Climb out and find ring 1.', 3);
    if (events & EVENT_RING) {
      audio.ring();
      flash(`Ring ${state.ringsPassed} of ${state.mission.rings.length} — nice flying!`, 2.5);
    }
    if (events & EVENT_LOW_FUEL) flash('Low fuel — make for the runway.', 4);
    if (events & (EVENT_CRASH | EVENT_FAIL | EVENT_COMPLETE | EVENT_LAND)) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      const actions = input.takeActions();
      if (actions & ACTION_CONFIRM) startGame();
    }
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    const shown = now < messageUntil ? message : '';
    audio.update(world.state.plane.throttle, world.state.plane.speed, screen === SCREEN_PLAY);
    renderer.draw(world.state, screen, { best, selectedMission, message: shown }, world);
  }

  // Leaving the tab pauses a running game rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Arrow keys choose the mission on the title screen.
  window.addEventListener('keydown', (event) => {
    if (screen !== SCREEN_TITLE) return;
    if (event.code === 'ArrowUp' || event.code === 'KeyW') {
      selectedMission = (selectedMission + 2) % 3;
      audio.click();
    } else if (event.code === 'ArrowDown' || event.code === 'KeyS') {
      selectedMission = (selectedMission + 1) % 3;
      audio.click();
    }
  });

  announce('Skyline Courier. Choose a mission, press Space to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
