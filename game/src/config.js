// Ember Circuit — shared tuning and track definition.
// All original content: track, cars and names are invented for this game.

export const VIEW_W = 1280;
export const VIEW_H = 800;

// Race setup.
export const TOTAL_LAPS = 3;
export const TRACK_NAME = 'Ember Loop';
export const GAME_TITLE = 'EMBER CIRCUIT';

// Track geometry. A closed loop of control points (world pixels) run through a
// Catmull-Rom spline in track.js. The loop is about 6.4 km of road: one long
// main straight, a fast right-hander, an S-curve, a tight hairpin (the
// "Ember Hairpin") and a kinked infield section back to the straight.
// The list starts mid-straight, so the start line — and the grid behind
// it — sit on the straight with a clean run into the first corner, and the
// hairpin is the last corner of each lap, feeding onto the straight.
export const TRACK_WIDTH = 180;
export const TRACK_POINTS = [
  [1150, 1470],
  [1900, 1440],
  [2320, 1280],
  [2380, 900],
  [2140, 640],
  [1780, 560],
  [1560, 760],
  [1380, 480],
  [1010, 360],
  [620, 430],
  [430, 760],
  [560, 1010],
  [820, 1080],
  [760, 1280],
  [420, 1420],
];

// The world is a little larger than the track's bounding box.
export const WORLD_W = 2600;
export const WORLD_H = 1800;

// Car physics tuning (pixels, seconds).
export const CAR = {
  length: 44,
  width: 22,
  maxSpeed: 640, // ~288 km/h on the speedometer scale below
  accel: 560,
  brake: 980,
  reverseMax: 200,
  turnRate: 3.5, // rad/s at full lock, scaled down with speed
  grip: 7.5, // how fast sideways slide is killed (lower = driftier)
  offTrackAccel: 0.45, // engine factor on grass
  offTrackDrag: 1.6, // extra drag on grass
  offTrackMax: 300, // grass speed cap
};

// Speedometer scale: 640 px/s reads as 288 km/h.
export const KMH_PER_PXS = 0.45;

// The four cars on the grid. Colours and numbers are the cars' identity;
// the player is Ember (orange, #7).
export const CARS = [
  { name: 'Ember', color: '#ff5a1f', dark: '#b93a08', trim: '#ffd23e', number: 7, player: true, topSpeed: 640 },
  { name: 'Volt', color: '#2f7bff', dark: '#1748b5', trim: '#bfe0ff', number: 12, player: false, topSpeed: 612 },
  { name: 'Jade', color: '#19b36b', dark: '#0c6e3e', trim: '#c8f7dd', number: 23, player: false, topSpeed: 606 },
  { name: 'Magenta', color: '#e33fa1', dark: '#9c1f6b', trim: '#ffd7ef', number: 44, player: false, topSpeed: 600 },
];

// AI: how far ahead (in track pixels) a rival aims, and how much its pace
// stretches to keep the field close (rubber-banding).
export const AI = {
  lookAheadBase: 150,
  lookAheadPerSpeed: 0.35,
  cornerSlow: 0.92,
  rubberBand: 0.00004,
  rubberBandMax: 0.01,
};
