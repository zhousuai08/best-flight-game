// The screenshot scenes behind ?shot=flight|takeoff|landing|complete. Each one
// plays the real rules forward from a fresh world for a fixed time, steered by
// a simple autopilot (throttle up, pitch for the next ring's altitude, bank
// toward the next ring or the runway), so the frame is what a short flight
// really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_COMPLETE, EVENT_CRASH, EVENT_FAIL, EVENT_LAND } from './world.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = 1 / 30;

/**
 * One autopilot decision: throttle, bank and pitch that steer the plane toward
 * the current objective. `target` is { x, y, z } in world feet, or null. On the
 * landing objective it flies a gentle glide slope instead of diving at the
 * runway, and it slows down before a big turn so it does not overshoot.
 */
function autopilot(state, target) {
  const plane = state.plane;
  const controls = { bank: 0, pitch: 0, throttle: 0 };
  if (!target) return controls;
  const landing = state.objective >= state.mission.rings.length + 1;
  // On final, aim at a point on the centreline 2000 ft ahead of the plane:
  // the point is always ahead, so the direction stays stable, and the
  // cross-track error shrinks all the way to the runway instead of the plane
  // chasing a fixed point that flips behind it as it passes.
  const aim = landing
    ? { x: state.mission.destination.x, y: 0, z: plane.z + 2000 }
    : target;
  const dx = aim.x - plane.x;
  const dz = aim.z - plane.z;
  const wantedHeading = Math.atan2(dx, dz) * (180 / Math.PI);
  let diff = wantedHeading - plane.heading;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  controls.bank = Math.max(-1, Math.min(1, diff / 25));
  if (landing) {
    // Glide slope to a touchdown point 300 ft past the threshold, about 4 degrees.
    // Pitch is driven from a target vertical speed: the slope's own descent rate
    // plus a correction for how far above the slope the plane is, so it tracks
    // the slope instead of riding a fixed height above it.
    const distTd = Math.sqrt(
      (state.mission.destination.x - plane.x) ** 2 + (state.mission.destination.z + 300 - plane.z) ** 2,
    );
    const wantAlt = Math.max(0, Math.min(300, distTd * 0.07));
    const closing = Math.max(60, plane.speed * 1.6878);
    let vsTarget = -closing * 0.07 - (plane.y - wantAlt) * 0.18;
    if (distTd < 400 && plane.y < 25) vsTarget = Math.min(vsTarget, -6);
    const sinPitch = Math.max(-0.38, Math.min(0.38, vsTarget / closing));
    controls.pitch = Math.max(-0.4, Math.min(0.4, Math.asin(sinPitch) / (22 * (Math.PI / 180))));
    const wantSpeed = distTd > 2500 ? 140 : 85;
    controls.throttle = plane.speed < wantSpeed - 6 ? 1 : plane.speed > wantSpeed + 6 ? -1 : 0;
  } else {
    const dy = target.y - plane.y;
    controls.pitch = Math.max(-0.7, Math.min(0.7, dy / 140));
    const wantSpeed = Math.abs(diff) > 60 ? 95 : 155;
    controls.throttle = plane.speed < wantSpeed - 6 ? 1 : plane.speed > wantSpeed + 6 ? -1 : 0;
  }
  return controls;
}

function objectivePoint(state, world) {
  const target = world.objectiveTarget();
  if (!target) return null;
  return { x: target.x, y: target.y, z: target.z };
}

/** Run the world forward for `seconds`, steered by the autopilot. */
function flyFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const state = world.state;
    if (state.status === 'crashed' || state.status === 'complete' || state.status === 'failed') break;
    const target = objectivePoint(state, world);
    const events = world.step(STEP, autopilot(state, target));
    if (events & (EVENT_CRASH | EVENT_FAIL | EVENT_COMPLETE | EVENT_LAND)) break;
  }
}

/** Fly until the plane is on final approach: close to the destination and low. */
function flyUntilApproach(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const state = world.state;
    if (state.status === 'crashed' || state.status === 'complete' || state.status === 'failed') break;
    const target = objectivePoint(state, world);
    world.step(STEP, autopilot(state, target));
    const dest = state.mission.destination;
    const dx = dest.x - state.plane.x;
    const dz = dest.z - state.plane.z;
    if (state.objective >= state.mission.rings.length + 1 && Math.sqrt(dx * dx + dz * dz) < 1800 && state.plane.y < 220) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. Names: flight, takeoff, landing, complete; anything else
 * is the title scene on the runway.
 */
export function stageShot(name, world) {
  world.reset(0);
  if (name === 'takeoff') {
    flyFor(world, 9);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'flight') {
    flyFor(world, 34);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'landing') {
    flyUntilApproach(world, 180);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'complete') {
    flyFor(world, 300);
    const status = world.state.status;
    if (status === 'complete') return { screen: SCREEN_COMPLETE, best: world.state.score };
    if (status === 'crashed' || status === 'failed') return { screen: SCREEN_OVER, best: world.state.score };
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  for (let index = 0; index < 4 / STEP; index += 1) world.step(STEP, { bank: 0, pitch: 0, throttle: 0.4 });
  return { screen: SCREEN_TITLE, best: 0 };
}
