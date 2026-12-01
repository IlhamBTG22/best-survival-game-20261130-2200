// Every tuning number for Emberfall Wilds in one place: the view, the world, the player,
// the day-night clock, gathering, crafting and the wolves.

/** Logical canvas size; the renderer scales it to the window. */
export const VIEW = { width: 1280, height: 720 };

/** The valley the player roams; the camera follows inside it. */
export const WORLD = { width: 2400, height: 1600 };

/** Fixed simulation step (seconds); the loop runs whole steps only, so play is deterministic. */
export const STEP = 1 / 60;

/** Where the best score is kept between visits. */
export const BEST_KEY = 'emberfall-wilds-best';

export const PLAYER = {
  radius: 14,
  speed: 195,
  maxHealth: 100,
  maxHunger: 100,
  /** Seconds for a full hunger bar to empty. */
  hungerSeconds: 210,
  /** Health lost per second while hunger is empty. */
  starveRate: 2.2,
  /** Health regained per second while hunger is above half and nothing is chasing you. */
  regenRate: 0.7,
  /** Seconds between swings of the gather/attack action. */
  swingSeconds: 0.42,
  /** Reach of a swing, from the player's centre. */
  reach: 46,
  /** Invulnerability window after a wolf bite. */
  hurtSeconds: 0.7,
};

export const CLOCK = {
  /** One full day-night cycle, in seconds. */
  cycleSeconds: 150,
  /** Fraction of the cycle that is daylight (the rest is night). */
  dayFraction: 0.58,
  /** Seconds of dawn/dusk blend at each end of the night. */
  twilightSeconds: 9,
};

export const GATHER = {
  treeHits: 3,
  rockHits: 3,
  bushHits: 1,
  /** Seconds for a picked bush to grow berries again. */
  bushRegrowSeconds: 28,
  /** Seconds for a felled tree or mined rock to return elsewhere. */
  nodeRespawnSeconds: 40,
};

export const FOOD = {
  /** Hunger restored by eating one berry. */
  berryHunger: 22,
  /** Health restored by eating one berry. */
  berryHealth: 3,
};

export const CRAFT = {
  campfire: { wood: 5, stone: 3 },
  axe: { wood: 3, stone: 2 },
  /** Light radius of a campfire; wolves keep out of it. */
  fireRadius: 175,
  /** Health per second regained standing by a campfire. */
  fireHealRate: 2.4,
  /** Hunger drain multiplier inside campfire light. */
  fireHungerFactor: 0.5,
  /** Gather speed multiplier once the stone axe is crafted. */
  axeGatherFactor: 0.55,
};

export const WOLF = {
  radius: 13,
  speed: 158,
  health: 3,
  /** Health taken off the player by one bite. */
  biteDamage: 9,
  /** Seconds between bites from the same wolf. */
  biteSeconds: 0.9,
  /** How close a wolf must get before it can bite. */
  biteRange: 30,
  /** Base wolves on the first night; each later night adds more. */
  baseCount: 2,
  perDay: 1,
  maxCount: 9,
};

/** Score for each day survived past the first, and for each wolf driven off. */
export const SCORE = { perDay: 60, perWolf: 15, perGather: 1 };
