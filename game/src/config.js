// Skyline Courier — every tuning number, colour and mission in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the rate. */
export const STEP = 1 / 60;

/** The plane: speeds in knots, altitudes in feet, distances in feet. */
export const PLANE = {
  maxSpeed: 210,
  stallSpeed: 55,
  cruiseSpeed: 150,
  climbRate: 34,
  sinkRate: 22,
  turnRate: 42,
  maxBank: 55,
  throttleStep: 0.6,
  fuelCapacity: 100,
  fuelDrain: 0.55,
  fuelReserve: 18,
};

/** Runways are flat strips of ground; landing anywhere else is a crash. */
export const RUNWAY = { width: 120, length: 2600, heading: 0 };

/** Rings the pilot flies through: radius in feet, scored when crossed. */
export const RING = { radius: 55, score: 100 };

export const MISSIONS = [
  {
    id: 1,
    name: 'First Flight',
    brief: 'Take off from Home Field, thread three rings over the valley, and land at North Field.',
    fuel: 100,
    timeLimit: 420,
    start: { x: 0, y: 0, heading: 0 },
    rings: [
      { x: -260, y: 320, z: 4200 },
      { x: 340, y: 480, z: 9000 },
      { x: -80, y: 380, z: 13800 },
    ],
    destination: { x: 120, z: 18200, name: 'North Field' },
  },
  {
    id: 2,
    name: 'Courier Run',
    brief: 'Two parcels, two towns. Fly the river valley, drop through the rings, land at Lakeside.',
    fuel: 100,
    timeLimit: 480,
    start: { x: 0, y: 0, heading: 0 },
    rings: [
      { x: 420, y: 300, z: 3800 },
      { x: -480, y: 520, z: 8600 },
      { x: 180, y: 420, z: 13200 },
      { x: -260, y: 340, z: 17600 },
    ],
    destination: { x: -140, z: 22400, name: 'Lakeside' },
  },
  {
    id: 3,
    name: 'Storm Ridge',
    brief: 'High country, thin air, low fuel. Thread the ridge rings and get home before the tank runs dry.',
    fuel: 78,
    timeLimit: 420,
    start: { x: 0, y: 0, heading: 0 },
    rings: [
      { x: -520, y: 640, z: 4600 },
      { x: 520, y: 780, z: 9800 },
      { x: -140, y: 700, z: 14600 },
      { x: 380, y: 560, z: 19400 },
    ],
    destination: { x: 60, z: 23800, name: 'Home Field' },
  },
];

export const PALETTE = {
  skyTop: '#2f6fb2',
  skyMid: '#7fb2e0',
  skyLow: '#cfe6f5',
  sun: '#fff3c4',
  cloud: '#ffffff',
  groundNear: '#5d8a4a',
  groundFar: '#7fae62',
  hill: '#4c7a3e',
  ridge: '#6b7f92',
  ridgeSnow: '#e8eef2',
  river: '#3f7fb5',
  townRoof: '#b5543c',
  townWall: '#e8dcc0',
  runway: '#3a3f46',
  runwayLine: '#f5f0dc',
  ring: '#ffb020',
  ringGlow: '#ffe9a8',
  planeBody: '#e8e4da',
  planeTrim: '#c0392b',
  planeGlass: '#1d3a4d',
  hudPanel: 'rgba(10, 24, 38, 0.72)',
  hudText: '#eef6fb',
  hudGood: '#7ee2a0',
  hudWarn: '#ffc857',
  hudBad: '#ff6b5e',
  panel: '#101c28',
  panelEdge: '#2c4a63',
  text: '#eef1f5',
  muted: '#9fb2c1',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best mission result is kept between visits (this browser only). */
export const BEST_KEY = 'skyline-courier.best';
