// Authentic 1819 Parisian Bagatelle board geometry, seeded PRNG, and heirloom brass fittings.

export const BOARD_W = 440;
export const BOARD_H = 700;

export const DOME_CX = 220;
export const DOME_CY = 220;
export const DOME_R = 194;

export const PLAY_LEFT = 26;
export const PLAY_RIGHT = 374;
export const LANE_RIGHT = 414;
export const LANE_DIVIDER_X = 374;
export const LANE_DIVIDER_TOP = 216;
export const PLAY_BOTTOM = 668;
export const BALL_R = 11.2;

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const FITTINGS_CATALOG = [
  {
    id: 'gilded_kickers',
    name: 'Gilded Kickers',
    tag: 'REBOUND',
    desc: 'Twin spring-loaded brass bumpers above the lower gallery launch falling balls back into high cups.',
  },
  {
    id: 'crimson_pair',
    name: 'Twin Crimson Rack',
    tag: '2× BALLS',
    desc: 'Upgrades two Ivory balls in every remaining frame into 2× Crimson Carom balls.',
  },
  {
    id: 'chime_overdrive',
    name: 'Flemish Overdrive',
    tag: 'CHIMES',
    desc: 'Each Tuning Bell hit awards +30 immediate points and boosts your Chime multiplier faster.',
  },
  {
    id: 'crown_funnel',
    name: 'Velvet Crown Funnel',
    tag: 'CUPS',
    desc: 'Widens magnetic brass capture cradles on the 500 Crown and 250 High Alcove cups.',
  },
  {
    id: 'twin_spinners',
    name: 'Parlor Windmills',
    tag: 'RICOCHET',
    desc: 'Adds two counter-rotating brass pinwheels in the upper flanks for livelier horizontal caroms.',
  },
  {
    id: 'second_boule',
    name: 'Double Brass Boule',
    tag: 'HEAVY',
    desc: 'Replaces your 6th ball with a second Heavy Brass Boule (1.85× mass, 1.5× cup score).',
  },
];

export function buildFrameRack(installedIds) {
  // Base 7-ball heirloom rack: 3 Ivory, 1 Crimson Carom, 2 Ivory, 1 Heavy Brass Boule
  const rack = ['ivory', 'ivory', 'ivory', 'crimson', 'ivory', 'ivory', 'brass'];
  if (installedIds.includes('crimson_pair')) {
    rack[1] = 'crimson';
    rack[4] = 'crimson';
  }
  if (installedIds.includes('second_boule')) {
    rack[5] = 'brass';
  }
  return rack;
}

export function buildBoard(installedIds = [], dailyOffsetSeed = 0) {
  const hasKickers = installedIds.includes('gilded_kickers');
  const hasFunnel = installedIds.includes('crown_funnel');
  const hasExtraSpinners = installedIds.includes('twin_spinners');

  // Subtle seeded variation for Daily Table (keeps symmetry & guarantees clean clearances)
  const rng = mulberry32(dailyOffsetSeed || 1819);
  const jitterX = dailyOffsetSeed ? (rng() - 0.5) * 10 : 0;
  const jitterY = dailyOffsetSeed ? (rng() - 0.5) * 8 : 0;

  // 1. Inlaid Ivory & Gold Scoring Cups
  // Upper 6 recessed cups + Lower 5 scalloped gallery pockets
  const upperCupR = hasFunnel ? 17.5 : 15.0;
  const cups = [
    { id: 'crown', x: 200, y: 142, r: upperCupR, points: 500, label: '500', tier: 'crown', isGallery: false },
    { id: 'high_l', x: 108, y: 248 + jitterY * 0.5, r: upperCupR, points: 250, label: '250', tier: 'high', isGallery: false },
    { id: 'high_r', x: 292, y: 248 + jitterY * 0.5, r: upperCupR, points: 250, label: '250', tier: 'high', isGallery: false },
    { id: 'heart', x: 200, y: 344, r: 15.5, points: 200, label: '200', tier: 'mid', isGallery: false },
    { id: 'wing_l', x: 96, y: 454, r: 15.0, points: 150, label: '150', tier: 'mid', isGallery: false },
    { id: 'wing_r', x: 304, y: 454, r: 15.0, points: 150, label: '150', tier: 'mid', isGallery: false },
  ];

  // Lower 5 scalloped gallery pockets spanning PLAY_LEFT (26) to PLAY_RIGHT (374)
  const galleryPoints = [50, 100, 175, 100, 50];
  const slotW = (PLAY_RIGHT - PLAY_LEFT) / 5;
  for (let i = 0; i < 5; i++) {
    const gx = PLAY_LEFT + slotW * (i + 0.5);
    cups.push({
      id: `gal_${i}`,
      x: gx,
      y: 634,
      r: 22,
      points: galleryPoints[i],
      label: String(galleryPoints[i]),
      tier: i === 2 ? 'mid' : 'low',
      isGallery: true,
    });
  }

  // 2. Turned Brass Pins (curated diamond lattice + U-shaped brass horseshoe cradles around upper cups)
  const pins = [];
  const addPin = (x, y, r = 4.2, kind = 'brass') => {
    pins.push({ x, y, r, kind, glow: 0 });
  };

  // Horseshoe brass pin cradles around the 6 upper recessed cups (open on top so balls drop in!)
  for (const cup of cups) {
    if (cup.isGallery) continue;
    const cradleR = 22.5;
    const anglesDeg = cup.id === 'crown' ? [22, 54, 90, 126, 158] : [26, 58, 90, 122, 154];
    for (const deg of anglesDeg) {
      const rad = (deg * Math.PI) / 180;
      addPin(cup.x + Math.cos(rad) * cradleR, cup.y + Math.sin(rad) * cradleR, 3.4, 'cradle');
    }
    // Optional funnel guide pins above 500/250 cups when Velvet Crown Funnel is installed
    if (hasFunnel && (cup.tier === 'crown' || cup.tier === 'high')) {
      addPin(cup.x - 24, cup.y - 16, 3.6, 'brass');
      addPin(cup.x + 24, cup.y - 16, 3.6, 'brass');
    }
  }

  // Classic Parisian Bagatelle symmetry pins across the emerald baize
  const fieldPins = [
    // Upper dome arch spreaders (guide launched balls into rich trajectories)
    [136, 94], [200, 82], [264, 94],
    [76, 146], [324, 146],
    [152, 198], [248, 198],

    // Mid-upper diamond around the 250 alcoves
    [54, 214], [346, 214],
    [156, 286 + jitterY * 0.4], [244, 286 + jitterY * 0.4],
    [60, 294], [340, 294],

    // Center diamond guardians
    [132 + jitterX * 0.5, 344], [268 - jitterX * 0.5, 344],
    [72, 392], [328, 392],
    [200, 418],

    // Lower parlor plinko chevron guiding into the 5 gallery cups
    [152, 490], [248, 490],
    [58, 514], [200, 524], [342, 514],
    [116, 546], [284, 546],
    [166, 566], [234, 566],
  ];

  for (const [x, y] of fieldPins) {
    addPin(x, y, 4.3, 'brass');
  }

  // 3. Three Flemish Tuning-Fork Chime Bells (elastic kick + harmonic chord + frame multiplier)
  const bells = [
    { id: 0, x: 118, y: 174, r: 13.5, lit: false, pulse: 0, note: 'C' },
    { id: 1, x: 200, y: 234, r: 14.0, lit: false, pulse: 0, note: 'E' },
    { id: 2, x: 282, y: 174, r: 13.5, lit: false, pulse: 0, note: 'G' },
  ];

  // 4. Pivoting Brass Windmill Spinners
  const spinners = [
    { x: 148, y: 398, r: 20, angle: 0.3, omega: 0.45 },
    { x: 252, y: 398, r: 20, angle: 1.1, omega: -0.45 },
  ];
  if (hasExtraSpinners) {
    spinners.push(
      { x: 74, y: 336, r: 17, angle: 0.7, omega: -0.6 },
      { x: 326, y: 336, r: 17, angle: 2.1, omega: 0.6 },
    );
  }

  // 5. Optional Gilded Spring Kickers above the lower gallery
  const kickers = hasKickers
    ? [
        { x: 114, y: 512, r: 12.5, pulse: 0 },
        { x: 286, y: 512, r: 12.5, pulse: 0 },
      ]
    : [];

  // 6. Wall segments: shooter lane divider + 4 lower gallery pocket dividers
  const segments = [
    // Inner shooter lane wall (separates right plunger lane from emerald baize)
    { x1: LANE_DIVIDER_X, y1: LANE_DIVIDER_TOP, x2: LANE_DIVIDER_X, y2: PLAY_BOTTOM, thickness: 4.5, kind: 'wood' },
  ];

  // Lower gallery brass/walnut pocket dividers (4 ribs separating the 5 bottom pockets)
  for (let i = 1; i <= 4; i++) {
    const dx = PLAY_LEFT + slotW * i;
    segments.push({
      x1: dx,
      y1: 598,
      x2: dx,
      y2: PLAY_BOTTOM,
      thickness: 3.5,
      kind: 'brass_rib',
    });
    // Rounded brass cap on top of each divider rib
    addPin(dx, 598, 4.4, 'brass');
  }

  // Subtle lower-left & lower-right mahogany cheek deflectors so balls never cling in dead corners
  segments.push(
    { x1: PLAY_LEFT, y1: 564, x2: PLAY_LEFT + 14, y2: 596, thickness: 3.5, kind: 'wood' },
    { x1: PLAY_RIGHT, y1: 564, x2: PLAY_RIGHT - 14, y2: 596, thickness: 3.5, kind: 'wood' },
  );

  return {
    cups,
    pins,
    bells,
    spinners,
    kickers,
    segments,
  };
}
