// Static game data: terrain, unit classes, abilities and the three
// hand-designed campaign maps. No logic lives here, only definitions.

export const COLS = 12;
export const ROWS = 9;

// cost: movement points to enter. cover: hit% penalty for a defender
// standing here. blocks: stops movement and line of sight.
export const TERRAIN = {
  '.': { name: 'Ashen Plain', cost: 1, cover: 0, pass: true },
  'F': { name: 'Emberwood', cost: 2, cover: 20, pass: true, blurb: 'Cover -20% to be hit · move cost 2' },
  'H': { name: 'Cinder Hill', cost: 2, cover: 0, pass: true, hill: true, blurb: 'High ground: +10% hit, +1 ranged range · cost 2' },
  '#': { name: 'Ruined Wall', cost: 99, cover: 0, pass: false, blocks: true, blurb: 'Blocks movement and line of sight' },
  '~': { name: 'River', cost: 99, cover: 0, pass: false, blurb: 'Impassable water' },
  'M': { name: 'Ash Marsh', cost: 3, cover: 0, pass: true, blurb: 'Move cost 3 · -10% hit while standing in it' },
  'L': { name: 'Lava', cost: 99, cover: 0, pass: false, blurb: 'Impassable molten rock' },
  'B': { name: 'Banner Tile', cost: 1, cover: 0, pass: true, blurb: 'End your turn with a hero here to seize it' },
  'R': { name: 'Broken Ruin', cost: 2, cover: 15, pass: true, blurb: 'Rubble cover -15% to be hit · move cost 2' },
};

// Ability kinds: attack (single target), aoe (blast on a tile),
// heal / shield (ally), self (instant stance), overwatch (reaction shot).
export const CLASSES = {
  vanguard: {
    name: 'Vanguard', role: 'Front-line shield', hp: 36, move: 4, color: '#38bdf8', dark: '#075985',
    weapon: 'sword', blurb: 'Holds the line. Bashes, guards, shrugs off hits.',
    abilities: [
      { id: 'slash', name: 'Banner Slash', icon: '⚔', kind: 'attack', minR: 1, maxR: 1, dmg: 10, hit: 92, cd: 0, cost: 0, desc: 'Melee strike. Flanking adds +3 dmg.' },
      { id: 'bash', name: 'Shield Bash', icon: '🛡', kind: 'attack', minR: 1, maxR: 1, dmg: 5, hit: 88, cd: 2, cost: 2, stun: true, desc: 'Stuns: the target loses its next turn.' },
      { id: 'bulwark', name: 'Bulwark', icon: '✦', kind: 'self', cd: 3, cost: 2, shield: 9, desc: '+9 shield to self and adjacent allies.' },
    ],
  },
  ranger: {
    name: 'Ranger', role: 'Longbow skirmisher', hp: 25, move: 5, color: '#4ade80', dark: '#166534',
    weapon: 'bow', blurb: 'Long reach from hills. Punishes clustered foes.',
    abilities: [
      { id: 'longbow', name: 'Longbow', icon: '➶', kind: 'attack', minR: 2, maxR: 5, dmg: 9, hit: 86, cd: 0, cost: 0, desc: 'Range 2-5. Hills extend it to 6.' },
      { id: 'volley', name: 'Arrow Volley', icon: '☄', kind: 'aoe', minR: 2, maxR: 4, dmg: 6, hit: 90, cd: 3, cost: 3, radius: 1, desc: 'Rain of arrows: blast radius 1.' },
      { id: 'overwatch', name: 'Overwatch', icon: '◎', kind: 'overwatch', minR: 2, maxR: 5, dmg: 7, hit: 82, cd: 2, cost: 2, desc: 'Shoot the first enemy that moves in range.' },
    ],
  },
  pyromancer: {
    name: 'Pyromancer', role: 'Ember artillery', hp: 23, move: 4, color: '#fb923c', dark: '#9a3412',
    weapon: 'staff', blurb: 'Burns groups down. Fragile — keep her covered.',
    abilities: [
      { id: 'bolt', name: 'Ember Bolt', icon: '◆', kind: 'attack', minR: 1, maxR: 3, dmg: 8, hit: 88, cd: 0, cost: 0, burn: 2, desc: 'Sets the target burning (3 dmg/turn).' },
      { id: 'fireball', name: 'Fireball', icon: '✹', kind: 'aoe', minR: 2, maxR: 4, dmg: 9, hit: 92, cd: 3, cost: 3, radius: 1, burn: 2, desc: 'Blast radius 1. Burns everything hit.' },
      { id: 'nova', name: 'Cinder Nova', icon: '✺', kind: 'aoe', minR: 0, maxR: 0, dmg: 7, hit: 95, cd: 3, cost: 2, radius: 1, selfCenter: true, desc: 'Blast around herself. Allies are spared.' },
    ],
  },
  warden: {
    name: 'Warden', role: 'Battle healer', hp: 29, move: 4, color: '#facc15', dark: '#854d0e',
    weapon: 'mace', blurb: 'Mends wounds and wards allies from harm.',
    abilities: [
      { id: 'mace', name: 'Dawn Mace', icon: '✚', kind: 'attack', minR: 1, maxR: 1, dmg: 7, hit: 90, cd: 0, cost: 0, desc: 'A solid melee swing.' },
      { id: 'mend', name: 'Mend', icon: '♥', kind: 'heal', minR: 0, maxR: 3, heal: 13, cd: 2, cost: 2, desc: 'Restore 13 HP to an ally (or self).' },
      { id: 'ward', name: 'Ember Ward', icon: '⬡', kind: 'shield', minR: 0, maxR: 3, shield: 11, cd: 2, cost: 2, desc: '+11 shield and cleanses burn/slow.' },
    ],
  },
  // ---- enemy classes ----
  husk: {
    name: 'Ash Husk', role: 'Melee thrall', hp: 20, move: 4, color: '#f87171', dark: '#7f1d1d', weapon: 'claw',
    abilities: [
      { id: 'rend', name: 'Rend', icon: '⚔', kind: 'attack', minR: 1, maxR: 1, dmg: 8, hit: 86, cd: 0, cost: 0, desc: 'Clawing melee attack.' },
    ],
  },
  spitter: {
    name: 'Cinder Spitter', role: 'Ranged thrall', hp: 16, move: 4, color: '#e879f9', dark: '#701a75', weapon: 'spit',
    abilities: [
      { id: 'spit', name: 'Cinder Spit', icon: '◆', kind: 'attack', minR: 2, maxR: 4, dmg: 7, hit: 84, cd: 0, cost: 0, burn: 1, desc: 'Burning ranged spit.' },
    ],
  },
  brute: {
    name: 'Slag Brute', role: 'Heavy bruiser', hp: 40, move: 3, color: '#ef4444', dark: '#450a0a', weapon: 'club', big: true,
    abilities: [
      { id: 'slam', name: 'Slag Slam', icon: '⚔', kind: 'attack', minR: 1, maxR: 1, dmg: 12, hit: 82, cd: 0, cost: 0, desc: 'Crushing blow.' },
      { id: 'quake', name: 'Quake', icon: '✺', kind: 'aoe', minR: 0, maxR: 0, dmg: 6, hit: 90, cd: 3, cost: 0, radius: 1, selfCenter: true, slow: true, desc: 'Slows everyone around it.' },
    ],
  },
  acolyte: {
    name: 'Ember Acolyte', role: 'Cult support', hp: 18, move: 4, color: '#c084fc', dark: '#581c87', weapon: 'staff',
    abilities: [
      { id: 'hex', name: 'Hex Bolt', icon: '◆', kind: 'attack', minR: 1, maxR: 3, dmg: 6, hit: 86, cd: 0, cost: 0, slow: true, desc: 'Slows the target (-2 move).' },
      { id: 'darkmend', name: 'Dark Mend', icon: '♥', kind: 'heal', minR: 0, maxR: 3, heal: 10, cd: 2, cost: 0, desc: 'Heals a wounded ally.' },
    ],
  },
  ashlord: {
    name: 'The Ashlord', role: 'Boss', hp: 78, move: 3, color: '#ff5722', dark: '#3b0d02', weapon: 'greatsword', big: true, boss: true,
    abilities: [
      { id: 'cleave', name: 'Cinder Cleave', icon: '⚔', kind: 'attack', minR: 1, maxR: 1, dmg: 14, hit: 88, cd: 0, cost: 0, burn: 1, desc: 'A burning greatsword arc.' },
      { id: 'rain', name: 'Ember Rain', icon: '✹', kind: 'aoe', minR: 2, maxR: 5, dmg: 8, hit: 90, cd: 3, cost: 0, radius: 1, burn: 2, desc: 'Calls fire down on a blast radius.' },
      { id: 'roar', name: 'Ashen Roar', icon: '◎', kind: 'self', cd: 4, cost: 0, shield: 12, desc: 'Gains a 12-point ash shield.' },
    ],
  },
};

export const HERO_ORDER = ['vanguard', 'ranger', 'pyromancer', 'warden'];
export const HERO_NAMES = { vanguard: 'Bram', ranger: 'Sella', pyromancer: 'Ione', warden: 'Maud' };

// Maps are 12x9. heroes/enemies list spawn tiles by class.
export const MAPS = [
  {
    name: 'Map 1 · The Ashen Ford',
    objective: 'Rout the enemy force',
    kind: 'rout',
    intro: 'Ash husks hold the ford. Use the emberwood for cover and the hill for Sella\'s bow.',
    grid: [
      '..F....F..F.',
      '.F..HH...#..',
      '....HH..F...',
      '..F....~~.F.',
      '.....R.~~...',
      '.F...R..~~F.',
      '....F...~~..',
      '..HH....F.#.',
      '.HH..F......',
    ],
    heroes: [[1, 3], [0, 5], [1, 6], [0, 2]],
    enemies: [
      ['husk', 9, 2], ['husk', 10, 5], ['spitter', 11, 3],
      ['husk', 8, 7], ['spitter', 10, 1], ['brute', 9, 4],
    ],
  },
  {
    name: 'Map 2 · Banner of Cinders',
    objective: 'Seize the banner: end your turn with a hero on the gold tile',
    kind: 'seize',
    intro: 'The cult guards the old banner. Push through the ruins, ward your runner, and hold the tile.',
    grid: [
      '.F...#....F.',
      '...F.#..F...',
      '..H..#....H.',
      '.F...MM...F.',
      '....R.B.R...',
      '.F...MM...F.',
      '..H..#....H.',
      '...F.#..F...',
      '.F...#....F.',
    ],
    heroes: [[1, 4], [0, 2], [1, 6], [0, 6]],
    enemies: [
      ['husk', 7, 3], ['husk', 7, 5], ['spitter', 9, 2], ['acolyte', 9, 6],
      ['brute', 8, 4], ['spitter', 10, 4], ['husk', 6, 1],
    ],
  },
  {
    name: 'Map 3 · Throne of Embers',
    objective: 'Defeat the Ashlord',
    kind: 'boss',
    intro: 'The Ashlord waits beyond the lava. Spread out — his Ember Rain punishes a tight formation.',
    grid: [
      '..F..LL..F..',
      '.H...LL...H.',
      '....R....R..',
      '.F..LL..LLF.',
      '....LL..LL..',
      '.F..LL..LLF.',
      '....R....R..',
      '.H...LL...H.',
      '..F..LL..F..',
    ],
    heroes: [[1, 4], [0, 2], [1, 6], [0, 6]],
    enemies: [
      ['ashlord', 10, 4], ['acolyte', 10, 2], ['spitter', 10, 6],
      ['husk', 7, 1], ['husk', 7, 7], ['brute', 7, 4],
    ],
  },
];

export const DIFFICULTIES = [
  { id: 'story', name: 'Story', enemyHp: 0.85, enemyDmg: 0.8, blurb: 'Gentler foes' },
  { id: 'standard', name: 'Standard', enemyHp: 1, enemyDmg: 1, blurb: 'The intended fight' },
  { id: 'ember', name: 'Ember', enemyHp: 1.2, enemyDmg: 1.2, blurb: 'For banner veterans' },
];
