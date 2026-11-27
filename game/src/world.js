// The game's rules and state, with no drawing and no browser in it: the plane's
// flight model, the procedural terrain, the missions and their objectives, and
// what counts as a landing, a ring and a crash. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound.
import { MISSIONS, PLANE, RING, RUNWAY } from './config.js';
import { makeNoise2D, smooth } from './random.js';

export const EVENT_TAKEOFF = 1;
export const EVENT_RING = 2;
export const EVENT_LAND = 4;
export const EVENT_CRASH = 8;
export const EVENT_COMPLETE = 16;
export const EVENT_FAIL = 32;
export const EVENT_LOW_FUEL = 64;

const KNOTS_TO_FPS = 1.6878;
const DEG = Math.PI / 180;

/** Flat ground is blended in around each runway so takeoffs and landings are fair. */
function flattenNearRunways(noise, x, z, centres) {
  let height = noise(x, z);
  for (const c of centres) {
    const dx = x - c.x;
    const dz = z - c.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    const blend = 1 - smooth(d / 2400);
    height *= 1 - blend;
  }
  return height;
}

export function createWorld(random) {
  const noise = makeNoise2D(1234567);
  const hillNoise = makeNoise2D(7654321);
  const centres = [];
  for (const m of MISSIONS) {
    centres.push({ x: 0, z: 0 });
    centres.push({ x: m.destination.x, z: m.destination.z });
  }

  /** Terrain height in feet at (x, z). A gentle valley along the route so the
   *  plane can climb out after takeoff, with ridges rising farther out, and
   *  flat ground on every runway strip. */
  function terrainHeight(x, z) {
    const rolling = 90 + 240 * (0.5 + 0.5 * noise(x, z, 2400));
    const ridge = 420 * Math.max(0, hillNoise(x, z, 5200));
    const far = Math.min(1, Math.abs(x) / 2600);
    const full = rolling + ridge * (0.25 + 0.75 * far);
    // The route corridor stays low: hills grow only away from the flight path.
    const corridor = smooth((Math.abs(x) - 500) / 900);
    let height = (90 + 70 * (0.5 + 0.5 * noise(x, z, 2400))) * (1 - corridor) + full * corridor;
    for (const c of centres) {
      if (Math.abs(x - c.x) < RUNWAY.width / 2 && Math.abs(z - c.z) < RUNWAY.length / 2) return 0;
      // The whole airfield is flat: the runway, its approach and its overshoot,
      // fading out at the edges, so a landing approach never meets a bump.
      const ex = Math.max(0, Math.abs(x - c.x) - 350) / 500;
      const ez = Math.max(0, Math.abs(z - c.z) - 2600) / 800;
      height *= smooth(Math.max(ex, ez));
    }
    height = flattenNearRunways((a, b) => height, x, z, centres);
    return Math.max(0, height);
  }

  function onRunway(x, z, centre) {
    return Math.abs(x - centre.x) < RUNWAY.width / 2 && Math.abs(z - centre.z) < RUNWAY.length / 2;
  }

  function anyRunway(x, z) {
    for (const c of centres) if (onRunway(x, z, c)) return c;
    return null;
  }

  const plane = {
    x: 0, y: 0, z: 0,
    heading: 0, bank: 0, pitch: 0,
    speed: 0, throttle: 0, fuel: 100, vspeed: 0,
  };
  const state = {
    plane,
    mission: MISSIONS[0],
    objective: 0,
    score: 0,
    ringsPassed: 0,
    time: 0,
    status: 'ready',
    message: '',
    lowFuelWarned: false,
    landed: false,
  };

  function objectiveList() {
    const m = state.mission;
    const list = [{ kind: 'takeoff', label: 'Take off from Home Field' }];
    for (let i = 0; i < m.rings.length; i += 1) {
      list.push({ kind: 'ring', label: `Fly through ring ${i + 1} of ${m.rings.length}`, ring: m.rings[i] });
    }
    list.push({ kind: 'land', label: `Land at ${m.destination.name}`, dest: m.destination });
    return list;
  }

  function currentObjective() {
    return objectiveList()[state.objective] ?? null;
  }

  /** Distance in feet and bearing to the current objective's target. */
  function objectiveTarget() {
    const obj = currentObjective();
    if (!obj) return null;
    if (obj.kind === 'takeoff') return { x: 0, y: 120, z: 1400, distance: 0, label: obj.label };
    if (obj.kind === 'ring') {
      const dx = obj.ring.x - plane.x;
      const dy = obj.ring.y - plane.y;
      const dz = obj.ring.z - plane.z;
      return { x: obj.ring.x, y: obj.ring.y, z: obj.ring.z, distance: Math.sqrt(dx * dx + dy * dy + dz * dz), label: obj.label };
    }
    const dx = obj.dest.x - plane.x;
    const dz = obj.dest.z - plane.z;
    return { x: obj.dest.x, y: 0, z: obj.dest.z, distance: Math.sqrt(dx * dx + dz * dz), label: obj.label };
  }

  function reset(missionIndex) {
    state.mission = MISSIONS[missionIndex] ?? MISSIONS[0];
    state.objective = 0;
    state.score = 0;
    state.ringsPassed = 0;
    state.time = 0;
    state.status = 'ready';
    state.message = '';
    state.lowFuelWarned = false;
    state.landed = false;
    state.airborne = false;
    plane.x = 0;
    plane.y = 0;
    plane.z = 0;
    plane.heading = 0;
    plane.bank = 0;
    plane.pitch = 0;
    plane.speed = 0;
    plane.throttle = 0;
    plane.fuel = state.mission.fuel;
    plane.vspeed = 0;
  }

  function crash(reason) {
    state.status = 'crashed';
    state.message = reason;
    return EVENT_CRASH;
  }

  function step(dt, controls) {
    if (state.status === 'crashed' || state.status === 'complete' || state.status === 'failed') return 0;
    let events = 0;
    state.time += dt;
    const prevZ = plane.z;
    const prevY = plane.y;

    // Throttle and fuel: no fuel, no thrust.
    plane.throttle = Math.max(0, Math.min(1, plane.throttle + controls.throttle * PLANE.throttleStep * dt));
    if (plane.fuel > 0) {
      plane.fuel = Math.max(0, plane.fuel - plane.throttle * PLANE.fuelDrain * dt);
      if (plane.fuel < PLANE.fuelReserve && !state.lowFuelWarned) {
        state.lowFuelWarned = true;
        events |= EVENT_LOW_FUEL;
      }
    }
    const thrust = plane.fuel > 0 ? plane.throttle : 0;

    // Speed chases the throttle setting; drag pulls it back when the engine is out.
    const targetSpeed = thrust * PLANE.maxSpeed;
    const rate = targetSpeed > plane.speed ? 0.35 : 0.22;
    plane.speed += (targetSpeed - plane.speed) * Math.min(1, rate * dt * 3);

    // Bank and heading: the plane turns by banking, faster when it is flying fast.
    const bankTarget = controls.bank * PLANE.maxBank;
    plane.bank += (bankTarget - plane.bank) * Math.min(1, 3.2 * dt);
    const speedFactor = Math.max(0.25, plane.speed / PLANE.cruiseSpeed);
    plane.heading += PLANE.turnRate * Math.sin(plane.bank * DEG) * speedFactor * dt;
    plane.heading = ((plane.heading + 180) % 360 + 360) % 360 - 180;

    // Pitch and climb: lift needs speed; below stall speed the plane sinks.
    const pitchTarget = controls.pitch * 22;
    plane.pitch += (pitchTarget - plane.pitch) * Math.min(1, 2.6 * dt);
    const flying = plane.speed > PLANE.stallSpeed;
    if (flying) {
      plane.vspeed = plane.speed * KNOTS_TO_FPS * Math.sin(plane.pitch * DEG);
      plane.vspeed = Math.max(-PLANE.sinkRate * 3, Math.min(PLANE.climbRate * 2.2, plane.vspeed));
    } else {
      plane.vspeed = -PLANE.sinkRate * 1.6;
    }

    plane.y += plane.vspeed * dt;
    plane.x += Math.sin(plane.heading * DEG) * plane.speed * KNOTS_TO_FPS * dt;
    plane.z += Math.cos(plane.heading * DEG) * plane.speed * KNOTS_TO_FPS * dt;
    if (plane.z < 0) plane.z = 0;
    if (plane.y < 0) plane.y = 0;

    const ground = terrainHeight(plane.x, plane.z);
    const runway = anyRunway(plane.x, plane.z);
    if (plane.y > ground + 30) state.airborne = true;

    // Takeoff: wheels leave the ground once the plane is flying.
    if (state.objective === 0 && flying && plane.y > 60) {
      state.objective = 1;
      state.score += 50;
      events |= EVENT_TAKEOFF;
    }

    // Rings: scored when the plane crosses the ring's plane inside its circle.
    const obj = currentObjective();
    if (obj && obj.kind === 'ring') {
      const ring = obj.ring;
      if (prevZ < ring.z && plane.z >= ring.z) {
        const dx = plane.x - ring.x;
        const dy = plane.y - ring.y;
        if (Math.sqrt(dx * dx + dy * dy) < RING.radius) {
          state.ringsPassed += 1;
          state.score += RING.score;
          state.objective += 1;
          events |= EVENT_RING;
        }
      }
    }

    // Time out.
    if (state.time > state.mission.timeLimit) {
      state.status = 'failed';
      state.message = 'Out of time — the mission window closed.';
      return events | EVENT_FAIL;
    }

    // Ground contact: a landing, a ground roll, or a crash. A plane that has
    // never left the ground is rolling (takeoff roll or taxi), never crashing:
    // only a plane that was airborne is judged as it comes down.
    if (plane.y <= ground + 0.5) {
      plane.y = ground;
      if (!state.airborne) {
        plane.vspeed = 0;
        return events;
      }
      const landing = runway && obj && obj.kind === 'land' && Math.abs(plane.vspeed) < 14 && plane.speed < 165 && plane.speed > 40;
      const gentleTouch = runway && Math.abs(plane.vspeed) < 14 && plane.speed < 165;
      if (landing) {
        state.status = 'complete';
        state.landed = true;
        state.airborne = false;
        state.score += 200;
        state.message = `Landed at ${state.mission.destination.name}. Mission complete.`;
        return events | EVENT_LAND | EVENT_COMPLETE;
      }
      if (gentleTouch && state.objective > 0) {
        // Touched down early on a runway: roll to a stop, mission not complete.
        plane.speed = Math.max(0, plane.speed - 60 * dt);
        plane.vspeed = 0;
        if (plane.speed <= 1) {
          state.status = 'failed';
          state.message = 'Landed short of the destination — mission failed.';
          return events | EVENT_FAIL;
        }
        return events;
      }
      if (runway) return crash('Crashed on the runway — too fast or too steep.');
      return crash('Crashed into the terrain.');
    }

    return events;
  }

  reset(0);
  return { state, reset, step, terrainHeight, objectiveTarget, currentObjective, objectiveList, anyRunway };
}
