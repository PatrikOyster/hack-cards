// Special levels, drawn as pictures or grown from caves and mazes. Each builder lays out the
// stone only (and L.marks, the named squares): realm.js puts the monsters and things there.
// The legend of the pictures is in dungeon.js (stamp).
import { rand, rn, shuffle } from "./data.js";
import {
  BUILDERS, WALL, FLOOR, STAIRS, UPSTAIRS, WATER, LAVA,
  stamp, finishRooms, carveMaze, stampInMaze, deadEnds, farStairs, carveCave, joinCave, caveRoom, regions,
} from "./dungeon.js";

// The least a cave may be to count as a level: a fifth of the map.
const CAVE_MIN = (L) => Math.round(L.w * L.h * 0.2);
const clearAll = (L) => { L.tiles.fill(WALL); L.roomOf.fill(-1); L.wallOf.fill(-1); L.rooms = []; L.boulders = []; };
const widen = (rows, pre, post) => rows.map((r) => pre + r + post);
const band = (n, c) => c.repeat(n);
// Keep the biggest cave only: whatever the tunnels did not reach is filled in.
const sealOff = (L) => { const regs = regions(L).sort((a, b) => b.length - a.length); for (const r of regs.slice(1)) for (const k of r) L.tiles[k] = WALL; return regs[0] || []; };

// ------------------------------------------------------ boulder puzzles ----
// Four levels, climbed from the bottom: push the boulders into the holes that bar the way to
// the stairs up. Every one of them has been solved by a program before it was put here.
// > is where you come in (the stairs down), < the way on, ^ a hole.
const PUZZLES = [
  [
    "##########",
    "#<.^^..###",
    "####.....#",
    "   #.0.0.#",
    "   #..0..#",
    "   #.0.>.#",
    "   #######",
  ],
  [
    "   #####   ",
    "   #<..#   ",
    "   ##^##   ",
    "    #^#    ",
    "    #^#    ",
    " ####.#### ",
    " #.......# ",
    " #.0.0.0.# ",
    " #.#0.0#.# ",
    " #.0...0.# ",
    " #...>...# ",
    " ######### ",
  ],
  [
    "#############",
    "#..........<#",
    "#^###########",
    "#^#          ",
    "#^#######    ",
    "#.......####",
    "#.0.0#0....#",
    "#..0..0.#0.#",
    "#.0.#.0....#",
    "#...>...####",
    "#########   ",
  ],
  [
    "#################",
    "#<.^^^^.....#...#",
    "######.....0..0.#",
    "     #.0#.#.....#",
    "######..0...#0#.#",
    "#...0..#..0.....#",
    "#.0...0..#..0.#.#",
    "#..#.0..>...#...#",
    "#################",
  ],
];
// The last puzzle ends in a treasure room behind the stairs' place: there is no way further up.
const PUZZLE_TOP = [
  "#########",
  "#.......#",
  "#.c.t.c.#",
  "#.......#",
  "####+####",
];
for (let i = 0; i < 4; i++) BUILDERS["puzzle" + (i + 1)] = (L) => {
  clearAll(L);
  const rows = PUZZLES[i], w = Math.max(...rows.map((r) => r.length));
  const ox = (L.w - w) >> 1, oy = ((L.h - rows.length) >> 1) + (i === 3 ? 3 : 0);
  L.marks = stamp(L, rows, ox, oy);
  if (i === 3) {
    // the stairs' square becomes the door of the treasure room above it
    const [sx, sy] = L.upstairs;
    L.tiles[L.idx(sx, sy)] = FLOOR;
    Object.assign(L.marks, stamp(L, PUZZLE_TOP, sx - 4, sy - 5));
    L.upstairs = null;
  }
  L.start = [...L.stairs];
  finishRooms(L, { lit: true });
  L.rooms.forEach((r) => { r.cave = false; r.lit = true; });
  L.puzzle = true;
};

// ------------------------------------------------------------- the fort ----
const FORT = [
  ",,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,",
  ",,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,",
  ",,~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~,,",
  ",,~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~,,",
  ",,~~####################################~~,,",
  ",,~~#s...+....s#.........#s....+......s#~~,,",
  ",,~~#....#.....#.........#.....#.......#~~,,",
  ",,~~#....#.....+....s....+.....I..gg...#~~,,",
  "p,BBG....'.....#....k....#.....L..gg...#~~,,",
  ",,~~#....#.....+....s....+.....I..gg...#~~,,",
  ",,~~#....#.....#.........#.....#.......#~~,,",
  ",,~~#s...+....s#.........#s....+......s#~~,,",
  ",,~~####################################~~,,",
  ",,~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~,,",
  ",,~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~,,",
  ",,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,",
];
BUILDERS.fort = (L) => {
  clearAll(L);
  L.marks = stamp(L, FORT);
  L.start = [...L.marks.p[0]];
  finishRooms(L, { lit: true });
};

// ------------------------------------------------------- Medusa's island ----
const MEDUSA_HALL = [
  ",,,,,,,,,,,,,",
  ",###########,",
  ",#.........#,",
  ",#..t...t..#,",
  ",'....m..>.#,",
  ",#..t...t..#,",
  ",#.........#,",
  ",###########,",
  ",,,,,,,,,,,,,",
];
// Water from wall to wall: you land on an island in the west, and she waits on one in the east.
BUILDERS.medusa = (L) => {
  clearAll(L);
  for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) L.tiles[L.idx(x, y)] = WATER;
  const isle = (cx, cy, rx, ry) => {
    for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++)
      if (x > 1 && y > 1 && x < L.w - 2 && y < L.h - 2 && ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 + rand() * 0.25) L.tiles[L.idx(x, y)] = FLOOR;
  };
  const cy = (L.h >> 1) + rn(5) - 2;
  isle(6, cy, 4, 5);
  const hx = L.w - 17, hy = ((L.h - MEDUSA_HALL.length) >> 1) + 4;   // the hall's west edge, and the row of its door
  L.marks = stamp(L, MEDUSA_HALL, hx, hy - 4);
  isle(L.w - 11, 5, 3, 2); isle(L.w - 11, L.h - 6, 3, 2);
  // a few rocks in the sea: somewhere to rest, never a way across
  L.marks.i = [];
  for (let i = 0; i < 4; i++) { const x = 16 + i * 6 + rn(3), y = (rn(2) ? 4 + rn(6) : L.h - 10 + rn(6)); isle(x, y, 1, 1); L.marks.i.push([x, y]); }
  // A causeway, one square wide, from the island to her door. It is broken in two places:
  // a boulder stands before each gap, and a boulder pushed into the water fills it.
  for (let x = 9, y = cy; x <= hx; x++) {
    L.tiles[L.idx(x, y)] = FLOOR;
    if (x >= 20 && x < 28 && y !== hy && x % 2 === 0) { y += Math.sign(hy - y); L.tiles[L.idx(x, y)] = FLOOR; }
  }
  for (const [gx, gy] of [[16, cy], [hx - 5, hy]]) { L.tiles[L.idx(gx, gy)] = WATER; L.boulders.push({ x: gx - 2, y: gy }); }
  L.upstairs = [4, cy]; L.start = [4, cy];
  L.tiles[L.idx(4, cy)] = UPSTAIRS;
  L.fallBox = [2, cy - 5, 10, cy + 5];   // whoever drops in from above lands on the western island
  finishRooms(L, { lit: true });
};

// ----------------------------------------------------------- the castle ----
const KEEP = [
  "##########################################",
  "#....#s........s#..........#....#....#.d.#",
  "I....+..........#..........#.a..#.a..#.d.#",
  "#....#..........#..........#....#....#...#",
  "#....#s........s#....m.....#....#....#...#",
  "#....######'#####..........###'####'###+##",
  "#...............#..........+.............#",
  "G..........c....'....k.....#.............#",
  "#...............#..........+.............#",
  "#....######'#####..........###'####'###+##",
  "#....#s........s#....m.....#....#....#...#",
  "#....#..........#..........#....#....#...#",
  "I....+..........#..........#.a..#.a..#.w.#",
  "#....#s........s#..........#....#....#.d.#",
  "##########################################",
];
BUILDERS.castle = (L) => {
  clearAll(L);
  const rows = [band(52, ","), band(52, ","), ",,," + band(46, "~") + ",,,", ",,," + band(46, "~") + ",,,",
    ...KEEP.map((r, i) => (i === 7 ? ",<,BB" : ",,,~~") + r + (i === 7 ? "~~,x," : "~~,,,")),
    ",,," + band(46, "~") + ",,,", ",,," + band(46, "~") + ",,,", band(52, ","), band(52, ",")];
  L.marks = stamp(L, rows);
  L.stairs = [...L.marks.x[0]];   // no way down but the trap doors; this is where you come up
  L.arriveUp = [...L.marks.x[0]];
  finishRooms(L, { lit: true });
  L.fallBox = [L.upstairs[0] - 1, 2, L.upstairs[0] + 1, L.h - 3];   // and from above you land outside the moat
};

// --------------------------------------------- a temple, set into a cave ----
const TEMPLE = [
  "#########",
  "#.......#",
  "#.......#",
  "'...a...'",
  "#.......#",
  "#.......#",
  "#########",
];
// The Valley of the Dead: a dark cave of graves, with a temple of Moloch by the way in.
BUILDERS.valley = (L) => {
  for (let attempt = 0; attempt < 200; attempt++) {
    clearAll(L); carveCave(L);
    L.marks = stampInMaze(L, TEMPLE, L.w - 16, ((L.h - TEMPLE.length) >> 1) + rn(7) - 3);
    joinCave(L);
    if (sealOff(L).length < CAVE_MIN(L)) continue;
    finishRooms(L, { lit: false });
    const floor = [];
    for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === FLOOR && L.roomOf[k] === 0) floor.push(k);
    // you come in at the eastern end, and the way down is at the western one
    floor.sort((a, b) => (a % L.w) - (b % L.w));
    const west = floor.slice(0, 12), east = floor.slice(-12).filter((k) => k % L.w > L.w - 16 + TEMPLE[0].length);
    if (!east.length) continue;
    const up = east[rn(east.length)], dn = west[rn(west.length)];
    const d = L.distances(up % L.w, (up / L.w) | 0, 0, true);
    if (d[dn] < 0 || d[L.idx(...L.marks.a[0])] < 0) continue;
    L.upstairs = [up % L.w, (up / L.w) | 0]; L.start = [...L.upstairs]; L.stairs = [dn % L.w, (dn / L.w) | 0];
    L.tiles[up] = UPSTAIRS; L.tiles[dn] = STAIRS;
    return;
  }
};

// Juiblex's swamp: a dark cave half under water, the way down in the west and the way up in
// the east, and the slime lord on his island in the middle (NetHack's "juiblex" level).
BUILDERS.swamp = (L) => {
  for (let attempt = 0; attempt < 300; attempt++) {
    clearAll(L); carveCave(L); L.marks = {}; joinCave(L);
    const cave = sealOff(L);
    if (cave.length < 300) continue;
    // pools: a pond wherever the dice say, spreading a few squares
    for (let i = 0, n = Math.floor(cave.length / 16); i < n; i++) {
      let k = cave[rn(cave.length)];
      for (let j = 0, m = 3 + rn(7); j < m; j++) {
        L.tiles[k] = WATER;
        const nk = k + [1, -1, L.w, -L.w][rn(4)];
        if (L.tiles[nk] === FLOOR || L.tiles[nk] === WATER) k = nk;
      }
    }
    finishRooms(L, { lit: false });
    const all = cave.filter((k) => L.tiles[k] === FLOOR);
    if (all.length < 170) continue;
    // the dry land you can walk: from the east end, as far west as it goes
    all.sort((a, b) => (a % L.w) - (b % L.w));
    const up = all[all.length - 1 - rn(Math.min(14, all.length))];
    const d = L.distances(up % L.w, (up / L.w) | 0, 0, true);
    const floor = all.filter((k) => d[k] >= 0);
    if (floor.length < 140) continue;
    const dn = floor[rn(Math.min(10, floor.length))];
    const cx = L.w >> 1, cy = L.h >> 1;
    const mid = floor.slice().sort((a, b) => Math.hypot((a % L.w) - cx, ((a / L.w) | 0) - cy) - Math.hypot((b % L.w) - cx, ((b / L.w) | 0) - cy))[0];
    if (up === dn || mid === up || mid === dn || (up % L.w) - (dn % L.w) < 30) continue;
    L.marks.j = [[mid % L.w, (mid / L.w) | 0]];
    L.upstairs = [up % L.w, (up / L.w) | 0]; L.start = [...L.upstairs]; L.stairs = [dn % L.w, (dn / L.w) | 0];
    L.tiles[up] = UPSTAIRS; L.tiles[dn] = STAIRS;
    return;
  }
  BUILDERS.maze(L);
};

// ---------------------------------------------------------------- mazes ----
const mazeLevel = (L, pictures = []) => {
  clearAll(L); carveMaze(L);
  L.marks = {};
  let y = 5 + rn(3) * 2;
  for (const rows of pictures) {
    const w = Math.max(...rows.map((r) => r.length));
    Object.assign(L.marks, stampInMaze(L, rows, 5 + rn(((L.w - w - 10) >> 1)) * 2, y));
    y += rows.length + 4;
  }
  finishRooms(L, { lit: false });
  L.marks.ends = shuffle(deadEnds(L).filter(([x, y2]) => L.roomOf[L.idx(x, y2)] === 0));
  return L.marks;
};
const stairsFarApart = (L, opts = {}) => farStairs(L, { ok: (x, y) => L.roomOf[L.idx(x, y)] === 0 && L.rooms[0] && !L.boulderAt(x, y) && (L.marks.ends || []).some(([ex, ey]) => ex === x && ey === y), ...opts });
BUILDERS.maze = (L) => { mazeLevel(L); stairsFarApart(L); };

// A town of the dead: empty houses, a temple gone to ruin, and its lord in the square.
const GHOST_TOWN = [
  ",,,,,,,,,,,,,,,,,,,,,,,,,",
  ",####,,#####,,,####,,###,",
  ",#..#,,#...#,,,#..#,,#.#,",
  ",#..',,#.a.',,,'..#,,'.#,",
  ",####,,#...#,,,####,,###,",
  ",,,,,,,#####,,,,,,,,,,,,,",
  ",,,,,,,,,,,,o,,,,,,,,,,,,",
  ",###,,,####,,,,#####,,,,,",
  ",#.',,,#..#,,,,#...#,###,",
  ",#.#,,,'..#,,,,'...#,#.',",
  ",###,,,####,,,,#...#,###,",
  ",,,,,,,,,,,,,,,#####,,,,,",
  ",,,,,,,,,,,,,,,,,,,,,,,,,",
];
BUILDERS.ghosttown = (L) => { mazeLevel(L, [GHOST_TOWN]); stairsFarApart(L); };

// A demon lord's lair: a hall within a hall.
const LAIR = [
  "#############",
  "#...........#",
  "#.#########.#",
  "#.#.......#.#",
  "'.'...b...#.#",
  "#.#.......#.#",
  "#.#########.#",
  "#...........#",
  "#############",
];
BUILDERS.lair = (L) => { mazeLevel(L, [LAIR]); stairsFarApart(L); };

// A ruin with a magic portal: the only way into the Hollow King's tower.
const RUIN = [
  "#######",
  "#.....#",
  "#..p..#",
  "#.....#",
  "###'###",
];
BUILDERS.ruin = (L) => { mazeLevel(L, [RUIN]); stairsFarApart(L); };

// The bottom of the underworld: no stairs down, until the rite opens the way at the trembling square.
const SQUARE = [
  ",,,,,,,,,",
  ",,,,,,,,,",
  ",,,,,,,,,",
  ",,,,v,,,,",
  ",,,,,,,,,",
  ",,,,,,,,,",
  ",,,,,,,,,",
];
BUILDERS.bottom = (L) => {
  mazeLevel(L, [SQUARE]);
  stairsFarApart(L, { down: false });
  L.stairs = [...L.marks.v[0]];
};

// The sanctum: Moloch's high temple, ringed with fire.
const SANCTUM = [
  "%%%%%%%%%%%%%%%%%%%",
  "%#################%",
  "%#...............#%",
  "%#..###...###....#%",
  "%#..#.........#..#%",
  ",'......h..a.....#%",
  "%#..#.........#..#%",
  "%#..###...###....#%",
  "%#...............#%",
  "%#################%",
  "%%%%%%%%%%%%%%%%%%%",
];
BUILDERS.sanctum = (L) => {
  mazeLevel(L, [SANCTUM]);
  stairsFarApart(L, { down: false });
  // the way down ends here: the stairs up are as far from the temple door as the maze allows
  L.stairs = [...L.marks.a[0]];
};

// -------------------------------------------------------------- towers ----
// Vlad's tower: three small floors, climbed from the underworld. > leads back down.
const VLAD = [
  [
    "  #########  ",
    " ##.......## ",
    "##....#....##",
    "#..#..#..#..#",
    "#>.#..m..#.<#",
    "#..#..#..#..#",
    "##....#....##",
    " ##.......## ",
    "  #########  ",
  ],
  [
    "  #########  ",
    " ##...#...## ",
    "##.m..+..m.##",
    "#..####+#####",
    "#<.+..c..+.>#",
    "#..###+######",
    "##.m..+..m.##",
    " ##...#...## ",
    "  #########  ",
  ],
  [
    "  #########  ",
    " ##c.....c## ",
    "##..#####..##",
    "#...#.m.#...#",
    "#>..+.v.+...#",
    "#...#.m.#...#",
    "##..#####..##",
    " ##c.....c## ",
    "  #########  ",
  ],
];
VLAD.forEach((rows, i) => { BUILDERS["vlad" + (i + 1)] = (L) => { clearAll(L); L.marks = stamp(L, rows); L.start = [...L.stairs]; finishRooms(L, { lit: false, indoorLit: false }); }; });

// The Hollow King's tower: three floors in a ring of water. You come in by a magic portal (p).
const TOWER = [
  [
    "~~~~~~~~~~~~~~~~~~~~~",
    "~###################~",
    "~#p....#.....#....<#~",
    "~#.....+..m..+.....#~",
    "~#.....#.....#.....#~",
    "~###+#####+#####+###~",
    "~#.....#.....#.....#~",
    "~#..m..+..c..+..m..#~",
    "~#.....#.....#.....#~",
    "~###################~",
    "~~~~~~~~~~~~~~~~~~~~~",
  ],
  [
    "~~~~~~~~~~~~~~~~~~~~~",
    "~###################~",
    "~#<....#..m..#....>#~",
    "~#.....#.....#.....#~",
    "~###+#####+#####+###~",
    "~#.....+.....+.....#~",
    "~#..m..#..c..#..m..#~",
    "~#.....#.....#.....#~",
    "~###################~",
    "~~~~~~~~~~~~~~~~~~~~~",
  ],
  [
    "~~~~~~~~~~~~~~~~~~~~~",
    "~###################~",
    "~#>....#.....#.....#~",
    "~#.....+..m..+..c..#~",
    "~#.....#.....#.....#~",
    "~###+###..h..###+###~",
    "~#.....#.....#.....#~",
    "~#..c..+..m..+.....#~",
    "~#.....#.....#.....#~",
    "~###################~",
    "~~~~~~~~~~~~~~~~~~~~~",
  ],
];
TOWER.forEach((rows, i) => { BUILDERS["tower" + (i + 1)] = (L) => {
  clearAll(L); L.marks = stamp(L, rows);
  L.start = L.marks.p ? [...L.marks.p[0]] : [...L.stairs];
  finishRooms(L, { lit: true });
}; });

// ------------------------------------------------------------ the quest ----
const HOME = [
  ",,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,",
  ",,,,,T,,,,,,,,,,,,,,,,,,,,,,,,,T,,,,,,,,",
  ",,,,,,,,,###############,,,,,,,,,,,,,,,,",
  ",,T,,,,,,#.....#.......#,,,,,,,,,T,,,,,,",
  ",,,,,,,,,#..g..+...g...#,,,,,,,,,,,,,,,,",
  ",p,,,,,,,'.....#...l...',,,,,,,,,,,,,>,,",
  ",,,,,,,,,#..g..+...g...#,,,,,,,,,,,,,,,,",
  ",,,,T,,,,#.....#.......#,,,,,,T,,,,,,,,,",
  ",,,,,,,,,###############,,,,,,,,,,,,,,,,",
  ",,,,,,,,,,,,,,,,,T,,,,,,,,,,,,,,,,,,,,,,",
  ",,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,,",
];
BUILDERS.qhome = (L) => { clearAll(L); L.marks = stamp(L, HOME); L.start = [...L.marks.p[0]]; finishRooms(L, { lit: true }); };
const questCave = (L, down) => {
  for (let attempt = 0; attempt < 200; attempt++) {
    clearAll(L); carveCave(L); joinCave(L);
    if (sealOff(L).length < CAVE_MIN(L)) continue;
    caveRoom(L, rn(3) > 0);
    L.marks = {};
    farStairs(L, { down, ok: (x, y) => L.roomOf[L.idx(x, y)] === 0 });
    return;
  }
};
BUILDERS.qcave = (L) => questCave(L, true);
BUILDERS.qgoal = (L) => questCave(L, false);

// ----------------------------------------------------------- the planes ----
// Each is a cave of its own stuff: rock and boulders, open sky, fire, and sea.
const plane = (L, { rock = WALL, lit = true, open = 0.43 } = {}) => {
  for (let attempt = 0; attempt < 200; attempt++) {
    clearAll(L); carveCave(L);
    if (open > 0.5) for (let y = 3; y < L.h - 3; y++) for (let x = 3; x < L.w - 3; x++) if (rand() < open) L.tiles[L.idx(x, y)] = FLOOR;
    joinCave(L);
    if (sealOff(L).length < CAVE_MIN(L)) continue;
    if (rock !== WALL) for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < L.w - 1; x++) if (L.tiles[L.idx(x, y)] === WALL) L.tiles[L.idx(x, y)] = rock;
    caveRoom(L, lit);
    for (let k = 0; k < L.tiles.length; k++) if (L.tiles[k] === rock && rock !== WALL) L.roomOf[k] = 0;
    L.marks = {};
    farStairs(L, { up: false, down: false, ok: (x, y) => L.roomOf[L.idx(x, y)] === 0 });
    L.marks.p = [[...L.stairs]];   // the portal onward
    return;
  }
};
BUILDERS.earth = (L) => {
  plane(L, { lit: false });
  for (let i = 0; i < 40; i++) { const [x, y] = L.randomFloor((bx, by) => Math.max(Math.abs(bx - L.start[0]), Math.abs(by - L.start[1])) > 2 && !(bx === L.stairs[0] && by === L.stairs[1])); L.boulders.push({ x, y }); }
  // boulders may wall things in: open the way from the start to the portal again
  const d = () => L.distances(...L.start, 0, true)[L.idx(...L.stairs)];
  while (d() < 0 && L.boulders.length) L.boulders.pop();
};
BUILDERS.air = (L) => plane(L, { open: 0.8 });
BUILDERS.fire = (L) => plane(L, { rock: LAVA });
BUILDERS.water = (L) => plane(L, { rock: WATER });

// The Astral Plane: three temples, one for each god. Only one of them is yours.
const ASTRAL = (() => {
  const side = "#.........#,,,,,,,,,#.........#,,,,,,,,,#.........#";
  const open = "#" + band(49, ",") + "#";
  const put = (row, x, c) => row.slice(0, x) + c + row.slice(x + 1);
  return [
    band(51, "#"), side, side, side,
    "#....a....',,,,,,,,,#....b....#,,,,,,,,,'....c....#",
    side, side, side,
    "###########,,,,,,,,,#####'#####,,,,,,,,,###########",
    open, put(put(put(open, 15, "r"), 25, "r"), 35, "r"), open, open, open, open, put(open, 25, "z"), open,
    band(51, "#"),
  ];
})();
BUILDERS.astral = (L) => { clearAll(L); L.marks = stamp(L, ASTRAL); L.start = [...L.marks.z[0]]; finishRooms(L, { lit: true }); };

export const PICTURES = { PUZZLES, PUZZLE_TOP, FORT, MEDUSA_HALL, KEEP, TEMPLE, GHOST_TOWN, LAIR, RUIN, SQUARE, SANCTUM, VLAD, TOWER, HOME, ASTRAL };
