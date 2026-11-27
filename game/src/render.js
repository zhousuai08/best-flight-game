// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. Terrain is drawn
// as perspective slices receding from the camera, the plane is a chase view
// drawn from behind, and the HUD carries speed, altitude, heading, throttle,
// fuel and the mission objective. Flat canvas shapes only, no images.
import { FIELD, FONT, MISSIONS, PALETTE, RING, RUNWAY } from './config.js';
import { createRandom, lerp, smooth } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

const DEG = Math.PI / 180;
const FOCAL = 620;

function hexLerp(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const mix = pa.map((v, i) => Math.round(lerp(v, pb[i], t)));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const cloudRand = createRandom(4242);
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    clouds.push({
      x: (cloudRand() * 2 - 1) * 4200,
      y: 900 + cloudRand() * 700,
      z: cloudRand() * 26000,
      size: 180 + cloudRand() * 320,
    });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.hudPanel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.beginPath();
    context.roundRect(x, y, w, h, 10);
    context.fill();
    context.stroke();
  }

  /** Project a world point into playfield pixels. Returns null behind the camera. */
  function project(camera, point) {
    const dx = point.x - camera.x;
    const dy = point.y - camera.y;
    const dz = point.z - camera.z;
    const fwd = dx * camera.fx + dz * camera.fz;
    if (fwd < 40) return null;
    const right = dx * camera.rx + dz * camera.rz;
    const scale = FOCAL / fwd;
    return {
      x: FIELD.width / 2 + right * scale,
      y: camera.horizon - dy * scale,
      scale,
      depth: fwd,
    };
  }

  function cameraFor(plane) {
    const heading = plane.heading * DEG;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const cam = {
      x: plane.x - fx * 95,
      y: plane.y + 30,
      z: plane.z - fz * 95,
      fx, fz,
      rx: fz, rz: -fx,
      horizon: FIELD.height * 0.46 - plane.pitch * 2.2,
    };
    if (cam.y < 26) cam.y = 26;
    return cam;
  }

  function drawSky(camera, plane) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height * 0.62);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height * 0.62);
    // Sun, fixed in the sky between the compass and the throttle panels.
    const sunX = FIELD.width * 0.7;
    const sunY = FIELD.height * 0.17;
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(sunX, sunY, 34, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 243, 196, 0.25)';
    context.beginPath();
    context.arc(sunX, sunY, 58, 0, Math.PI * 2);
    context.fill();
    // Distant ridge silhouette.
    context.fillStyle = PALETTE.ridge;
    context.beginPath();
    context.moveTo(0, camera.horizon);
    for (let x = 0; x <= FIELD.width; x += 40) {
      const h = 34 + 46 * Math.abs(Math.sin(x * 0.004 + 1.7)) + 22 * Math.sin(x * 0.013);
      context.lineTo(x, camera.horizon - h);
    }
    context.lineTo(FIELD.width, camera.horizon);
    context.closePath();
    context.fill();
    // Snow caps on the tallest peaks.
    context.fillStyle = PALETTE.ridgeSnow;
    for (let x = 60; x < FIELD.width; x += 170) {
      const h = 34 + 46 * Math.abs(Math.sin(x * 0.004 + 1.7)) + 22 * Math.sin(x * 0.013);
      if (h > 78) {
        context.beginPath();
        context.moveTo(x - 26, camera.horizon - h + 22);
        context.lineTo(x, camera.horizon - h);
        context.lineTo(x + 26, camera.horizon - h + 22);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawClouds(camera) {
    context.fillStyle = 'rgba(255,255,255,0.85)';
    for (const cloud of clouds) {
      const p = project(camera, cloud);
      if (!p || p.depth > 9000) continue;
      if (p.x < -600 || p.x > FIELD.width + 600 || p.y < -400 || p.y > FIELD.height + 200) continue;
      const w = cloud.size * p.scale * 0.9;
      const h = w * 0.36;
      context.beginPath();
      context.ellipse(p.x, p.y, w, h, 0, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.ellipse(p.x - w * 0.45, p.y + h * 0.2, w * 0.55, h * 0.8, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTerrain(camera, world) {
    // Slices from far to near; each slice is a polyline of terrain heights, and
    // the band between two slices is filled, so hills roll away in depth.
    // Points are clamped to a box around the screen: a point nearly beside the
    // camera would otherwise project thousands of pixels away and smear one
    // giant polygon across the frame.
    const slices = [];
    let z = 5600;
    while (z > 120) {
      slices.push(z);
      z *= z < 1500 ? 0.9 : 0.82;
    }
    slices.push(60);
    let previous = null;
    for (let i = slices.length - 1; i >= 0; i -= 1) {
      const depth = slices[i];
      const points = [];
      for (let x = -3200; x <= 3200; x += 160) {
        const wx = camera.x + x;
        const wz = camera.z + depth;
        const h = world.terrainHeight(wx, wz);
        const p = project(camera, { x: wx, y: h, z: wz });
        if (!p) continue;
        p.x = Math.max(-2000, Math.min(3280, p.x));
        p.y = Math.max(-1000, Math.min(1720, p.y));
        points.push(p);
      }
      if (points.length < 2) continue;
      const fog = smooth(depth / 5600);
      const base = hexLerp(PALETTE.groundNear, PALETTE.skyLow, fog * 0.75);
      context.fillStyle = base;
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      for (const p of points) context.lineTo(p.x, p.y);
      if (previous) {
        for (let j = previous.length - 1; j >= 0; j -= 1) context.lineTo(previous[j].x, previous[j].y);
      } else {
        context.lineTo(points[points.length - 1].x, FIELD.height);
        context.lineTo(points[0].x, FIELD.height);
      }
      context.closePath();
      context.fill();
      previous = points;
    }
  }

  function drawRunway(camera, world, centre) {
    const half = RUNWAY.width / 2;
    const len = RUNWAY.length / 2;
    const corners = [
      { x: centre.x - half, y: 2, z: centre.z - len },
      { x: centre.x + half, y: 2, z: centre.z - len },
      { x: centre.x + half, y: 2, z: centre.z + len },
      { x: centre.x - half, y: 2, z: centre.z + len },
    ].map((p) => project(camera, p));
    if (corners.some((p) => !p)) return;
    for (const p of corners) {
      p.x = Math.max(-2000, Math.min(3280, p.x));
      p.y = Math.max(-1000, Math.min(1720, p.y));
    }
    context.fillStyle = PALETTE.runway;
    context.beginPath();
    context.moveTo(corners[0].x, corners[0].y);
    for (const p of corners.slice(1)) context.lineTo(p.x, p.y);
    context.closePath();
    context.fill();
    // Centre dashes.
    context.fillStyle = PALETTE.runwayLine;
    for (let dz = -len + 200; dz < len - 100; dz += 420) {
      const a = project(camera, { x: centre.x, y: 3, z: centre.z + dz });
      const b = project(camera, { x: centre.x, y: 3, z: centre.z + dz + 180 });
      if (!a || !b) continue;
      const w = Math.max(1.5, 5 * a.scale);
      context.fillRect(a.x - w / 2, Math.min(a.y, b.y), w, Math.abs(b.y - a.y) + 2);
    }
    // Threshold bars.
    for (const end of [-len + 60, len - 60]) {
      const a = project(camera, { x: centre.x - half + 8, y: 3, z: centre.z + end });
      const b = project(camera, { x: centre.x + half - 8, y: 3, z: centre.z + end });
      if (!a || !b) continue;
      context.fillRect(Math.min(a.x, b.x), a.y - 2, Math.abs(b.x - a.x), 4);
    }
  }

  function drawRings(camera, state) {
    const mission = state.mission;
    for (let i = 0; i < mission.rings.length; i += 1) {
      const ring = mission.rings[i];
      if (i < state.ringsPassed) continue;
      const p = project(camera, ring);
      if (!p || p.depth > 8000) continue;
      const radius = RING.radius * p.scale;
      if (radius < 3) continue;
      const isNext = i === state.ringsPassed;
      context.lineWidth = isNext ? 7 : 4;
      context.strokeStyle = isNext ? PALETTE.ring : 'rgba(255,176,32,0.45)';
      context.beginPath();
      context.arc(p.x, p.y, radius, 0, Math.PI * 2);
      context.stroke();
      if (isNext) {
        context.lineWidth = 2;
        context.strokeStyle = PALETTE.ringGlow;
        context.beginPath();
        context.arc(p.x, p.y, radius + 7, 0, Math.PI * 2);
        context.stroke();
      }
    }
  }

  function drawPlane(plane) {
    const cx = FIELD.width / 2;
    const cy = FIELD.height * 0.62;
    context.save();
    context.translate(cx, cy);
    context.rotate((-plane.bank * DEG) / 2.4);
    const s = 1.15;
    // Wings.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.moveTo(-118 * s, 6);
    context.lineTo(-14 * s, -8);
    context.lineTo(14 * s, -8);
    context.lineTo(118 * s, 6);
    context.lineTo(104 * s, 16);
    context.lineTo(-104 * s, 16);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.planeTrim;
    context.fillRect(-118 * s, 4, 236 * s, 5);
    // Tailplane.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.moveTo(-52 * s, -34);
    context.lineTo(52 * s, -34);
    context.lineTo(38 * s, -24);
    context.lineTo(-38 * s, -24);
    context.closePath();
    context.fill();
    // Fuselage, seen from behind and slightly above.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.ellipse(0, -6, 26 * s, 52 * s, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.planeTrim;
    context.fillRect(-26 * s, -30, 52 * s, 7);
    // Tail fin.
    context.fillStyle = PALETTE.planeTrim;
    context.beginPath();
    context.moveTo(-8 * s, -52 * s);
    context.lineTo(8 * s, -52 * s);
    context.lineTo(4 * s, -18 * s);
    context.lineTo(-4 * s, -18 * s);
    context.closePath();
    context.fill();
    // Cockpit glass.
    context.fillStyle = PALETTE.planeGlass;
    context.beginPath();
    context.ellipse(0, 22, 15 * s, 18 * s, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawCompass(plane) {
    const cx = FIELD.width / 2;
    const y = 56;
    panel(cx - 210, 22, 420, 56);
    context.save();
    context.beginPath();
    context.rect(cx - 210, 22, 420, 56);
    context.clip();
    for (let d = -90; d <= 90; d += 15) {
      let heading = Math.round((plane.heading + d) / 15) * 15;
      const offset = (heading - plane.heading) * 2.1;
      const x = cx + offset;
      const label = ((heading % 360) + 360) % 360;
      const name = label === 0 ? 'N' : label === 90 ? 'E' : label === 180 ? 'S' : label === 270 ? 'W' : String(label);
      text(name, x, d % 45 === 0 ? y + 8 : y + 22, d % 45 === 0 ? 20 : 14, d === 0 ? PALETTE.hudGood : PALETTE.hudText, 'center');
      context.fillStyle = PALETTE.hudText;
      context.fillRect(x - 1, y + 26, 2, 8);
    }
    context.restore();
    context.fillStyle = PALETTE.ring;
    context.beginPath();
    context.moveTo(cx, 30);
    context.lineTo(cx - 7, 20);
    context.lineTo(cx + 7, 20);
    context.closePath();
    context.fill();
    text(`${String(Math.round(((plane.heading % 360) + 360) % 360)).padStart(3, '0')}°`, cx, 96, 15, PALETTE.muted, 'center');
  }

  function drawHud(state, world) {
    const plane = state.plane;
    // Speed and altitude, top left.
    panel(20, 22, 250, 96);
    text('SPEED', 36, 50, 14, PALETTE.muted);
    text(`${Math.round(plane.speed)}`, 36, 88, 34, PALETTE.hudText);
    text('kt', 130, 88, 16, PALETTE.muted);
    text('ALT', 170, 50, 14, PALETTE.muted);
    text(`${Math.round(plane.y)}`, 170, 88, 34, PALETTE.hudText);
    text('ft', 238, 88, 16, PALETTE.muted);
    const vs = plane.vspeed >= 0 ? `▲ ${Math.round(plane.vspeed)}` : `▼ ${Math.round(-plane.vspeed)}`;
    text(vs, 36, 110, 15, plane.vspeed >= 0 ? PALETTE.hudGood : PALETTE.hudWarn);
    drawCompass(plane);
    // Throttle and fuel, top right.
    panel(FIELD.width - 270, 22, 250, 96);
    text('THROTTLE', FIELD.width - 254, 50, 14, PALETTE.muted);
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.fillRect(FIELD.width - 254, 58, 218, 12);
    context.fillStyle = plane.fuel > 0 ? PALETTE.hudGood : PALETTE.hudBad;
    context.fillRect(FIELD.width - 254, 58, 218 * plane.throttle, 12);
    text(`${Math.round(plane.throttle * 100)}%`, FIELD.width - 36, 70, 14, PALETTE.hudText, 'right');
    text('FUEL', FIELD.width - 254, 96, 14, PALETTE.muted);
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.fillRect(FIELD.width - 254, 102, 218, 12);
    context.fillStyle = plane.fuel > 25 ? PALETTE.hudGood : plane.fuel > 0 ? PALETTE.hudWarn : PALETTE.hudBad;
    context.fillRect(FIELD.width - 254, 102, 218 * (plane.fuel / 100), 12);
    text(`${Math.round(plane.fuel)}%`, FIELD.width - 36, 114, 14, PALETTE.hudText, 'right');
    // Objective, bottom left.
    const target = world.objectiveTarget();
    panel(20, FIELD.height - 118, 430, 96);
    text('OBJECTIVE', 36, FIELD.height - 88, 14, PALETTE.muted);
    text(target ? target.label : '—', 36, FIELD.height - 58, 19, PALETTE.hudText);
    if (target && target.distance > 0) {
      text(`${Math.round(target.distance / 5280 * 10) / 10} mi ahead`, 36, FIELD.height - 34, 15, PALETTE.muted);
    }
    text(`SCORE ${state.score}`, 36 + 330, FIELD.height - 34, 15, PALETTE.hudGood, 'right');
    // Artificial horizon, bottom right.
    const hx = FIELD.width - 92;
    const hy = FIELD.height - 66;
    context.save();
    context.beginPath();
    context.arc(hx, hy, 44, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = '#3f7fb5';
    context.fillRect(hx - 44, hy - 44, 88, 88);
    context.save();
    context.translate(hx, hy);
    context.rotate(-plane.bank * DEG);
    context.translate(0, plane.pitch * 1.6);
    context.fillStyle = '#7fae62';
    context.fillRect(-60, 0, 120, 60);
    context.fillStyle = '#ffffff';
    context.fillRect(-60, -1, 120, 2);
    context.restore();
    context.strokeStyle = PALETTE.hudText;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(hx, hy, 44, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.ring;
    context.beginPath();
    context.moveTo(hx - 14, hy);
    context.lineTo(hx + 14, hy);
    context.lineTo(hx, hy + 6);
    context.closePath();
    context.fill();
    context.restore();
    text('MISSION', FIELD.width - 92, FIELD.height - 8, 13, PALETTE.muted, 'center');
  }

  function drawMessage(message) {
    if (!message) return;
    text(message, FIELD.width / 2, 150, 30, PALETTE.hudText, 'center');
  }

  function drawPanelScreen(title, lines, prompt, accent) {
    context.fillStyle = 'rgba(8, 16, 26, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 680;
    const h = 150 + lines.length * 36;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, w, h, 14);
    context.fill();
    context.stroke();
    text(title, FIELD.width / 2, y + 62, 40, PALETTE.text, 'center');
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 112 + i * 36, 19, i === 0 ? PALETTE.hudGood : PALETTE.text, 'center');
    });
    text(prompt, FIELD.width / 2, y + h - 26, 17, PALETTE.muted, 'center');
  }

  function drawTitle(selected, best) {
    drawSky({ horizon: FIELD.height * 0.46, fx: 0, fz: 1, rx: 1, rz: 0, x: 0, y: 30, z: -95 }, { heading: 0, pitch: 0 });
    text('SKYLINE COURIER', FIELD.width / 2, 150, 64, PALETTE.text, 'center');
    text('A small plane, three valleys, one very patient sky.', FIELD.width / 2, 196, 21, PALETTE.muted, 'center');
    const w = 620;
    const x = (FIELD.width - w) / 2;
    let y = 250;
    MISSIONS.forEach((m, i) => {
      const selectedLine = i === selected;
      context.fillStyle = selectedLine ? 'rgba(255,176,32,0.16)' : PALETTE.hudPanel;
      context.strokeStyle = selectedLine ? PALETTE.ring : PALETTE.panelEdge;
      context.lineWidth = 2;
      context.beginPath();
      context.roundRect(x, y, w, 86, 12);
      context.fill();
      context.stroke();
      text(`${i + 1}. ${m.name}`, x + 24, y + 36, 23, selectedLine ? PALETTE.ring : PALETTE.text);
      text(m.brief, x + 24, y + 66, 16, PALETTE.muted);
      y += 100;
    });
    text('↑ ↓ choose mission · Space to fly · W/S throttle · ← → bank · ↑ ↓ pitch in flight · P pause', FIELD.width / 2, y + 26, 17, PALETTE.muted, 'center');
    if (best > 0) text(`Best score so far: ${best}`, FIELD.width / 2, y + 58, 17, PALETTE.hudGood, 'center');
  }

  function draw(state, screen, ui, world) {
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const plane = state.plane;
    const camera = cameraFor(plane);
    if (screen === SCREEN_TITLE) {
      drawTitle(ui.selectedMission, ui.best);
      return;
    }
    drawSky(camera, plane);
    drawTerrain(camera, world);
    drawRunway(camera, world, { x: 0, z: 0 });
    drawRunway(camera, world, { x: state.mission.destination.x, z: state.mission.destination.z });
    drawClouds(camera);
    drawRings(camera, state);
    drawPlane(plane);
    drawHud(state, world);
    drawMessage(ui.message);
    if (screen === SCREEN_PAUSED) {
      drawPanelScreen('PAUSED', ['Take a breath. The sky will wait.'], 'P or Space to keep flying');
    } else if (screen === SCREEN_OVER) {
      const reason = state.message || 'Crashed.';
      drawPanelScreen(state.status === 'failed' ? 'MISSION FAILED' : 'CRASHED', [reason, `Score ${state.score} · Rings ${state.ringsPassed} of ${state.mission.rings.length}`], 'Space to try again · N for the next mission', PALETTE.hudBad);
    } else if (screen === SCREEN_COMPLETE) {
      drawPanelScreen('MISSION COMPLETE', [
        `Landed at ${state.mission.destination.name}.`,
        `Score ${state.score} · Rings ${state.ringsPassed} of ${state.mission.rings.length} · Time ${Math.round(state.time)}s`,
        state.score >= 350 ? 'A courier run to be proud of.' : 'Solid flying — the rings are still out there.',
      ], 'Space to fly again · N for the next mission', PALETTE.hudGood);
    }
  }

  return { draw, resize };
}
