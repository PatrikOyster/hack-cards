# Hack Cards

A turn-based dungeon crawl in a low-poly 3D cave, built on the rules of NetHack.
Go down past Medusa and the Castle into the Underworld, take the Ember Crown, and carry
it up through the planes to your god's altar. Everything
you carry is a card: click it to use it, drag it onto your equipment to wear it,
drag it out into the dungeon to throw it.

The game is static HTML and JavaScript with [three.js](https://threejs.org/). There is
no server code and no build step. All models are made in code.

## Play

ES modules do not load from `file://`, so the game needs a local web server.
With Python 3 installed:

```sh
python3 run.py        # Windows: py run.py
```

This serves `game/` on http://127.0.0.1:8000/ and opens the browser. The page reloads
by itself when files in `game/` change. Any other static server for `game/` works too.
Add `?autoplay=1` to the address to watch a bot play.

## Keys

| Key | What it does |
| --- | --- |
| WASD + QEZX (or HJKL + YUBN) | Move, and attack by walking into a monster |
| Space | Wait a turn |
| Enter, `<` | Take the stairs down, up |
| 1–0, or click | Use a card from the backpack |
| T, V | Throw, shoot a bow |
| F, G | Eat, pick up what you stand on |
| Shift+Z | Cast a spell |
| Shift+E | Write on the floor |
| Shift+P | Pray |
| `#` | More commands: chat, engrave, sit, untrap, turn undead, invoke, ride |
| J | Journal: abilities, skills, discoveries, conducts |
| Mouse over a monster | Shows what it is, and whether it is tame or peaceful |
| M | Sound on or off |

## What is in it

- Nine roles and five races, each with NetHack's starting kit, alignment and gods.
- The Dungeons of Doom with the Gnomish Mines, Minetown, the Oracle and the Big Room,
  and everything below them: see "The dungeon".
- Water, lava, ice, trees, iron bars, drawbridges and boulders you can push.
- Shops and shopkeepers, temples and priests, altars, fountains, sinks, thrones and graves.
- Prayer, luck, sacrifice, artifacts, wishes, genocide.
- Weight and encumbrance, weapon skills, two-weapon combat and volleys.
- Forty spells with spellbooks, power and spell memory.
- Engraving and Elbereth, riding, traps and how to disarm them.
- Pets, hunger, corpses and what eating them does to you.
- Save files: the game saves as you play and offers to continue. Death removes the save.
- Bones: where you die, a later adventurer may find your ghost and what you carried.
- Conducts: the journal keeps track of what you have gone without.

Saves and bones live in the browser's own storage, on the computer you play on.

## The dungeon

The dungeon has the shape of NetHack's, some forty levels and nine branches. The level
maps are drawn for this game, and so are the names of its people and places.

- **The main dungeon** runs down past the Oracle and the Big Room to Medusa's island,
  where a broken causeway crosses the sea, and ends at the Castle in its moat. The
  Castle has no stairs down: trap doors in its towers drop you into the Underworld.
- **The Gnomish Mines**, with Minetown and Mines' End.
- **The Boulder Halls**: four floors up from the level below the Oracle. Push the
  boulders into the holes to reach the stairs. They cannot be pulled.
- **The Gilded Fort**: reached by a magic portal; the Gold Baron sits on its vault.
- **The quest**: a portal leads home. At experience level 14 your elder sends you
  after your people's enemy, who keeps the Silver Bell. Each role has its own.
- **The Underworld**: the Valley of the Dead, mazes, Orcus's ghost town and the lairs
  of Baalzebub and Asmodeus. Vlad's tower (the Candelabrum) and the Hollow King's
  tower (the Book of the Dead) stand beside it.
- **The rite**: at the bottom the ground trembles on one square. Ring the Bell, light
  the Candelabrum with seven candles and read the Book there to open the way to
  Moloch's Sanctum, where the high priest holds the Ember Crown.
- **The ascent**: with the Crown, the stairs up from level 1 lead to the planes of
  Earth, Air, Fire and Water and then the Astral Plane. Lay the Crown on the altar of
  your own god to win. The three Riders guard the temples.

## Layout

- `game/index.html`, `game/style.css`: the page.
- `game/js/game.js`: the rules. `skills.js`, `spells.js`, `commands.js`, `save.js` and
  `realm.js` (the dungeon's branches, terrain, the quest, the rite and the ascent) add to them.
- `game/js/data.js`, `monsters.js`: items, roles and monsters.
- `game/js/dungeon.js`: level generation. `special.js` holds the hand-drawn levels.
- `game/js/view.js`, `models.js`: the 3D view and its models.
- `game/js/ui.js`, `main.js`, `creator.js`: cards, panels, input.
- `game/js/bot.js`: the autoplay bot.
- `game/vendor/`: three.js (MIT licence, see `game/vendor/LICENSE`).
- `game/fonts/`: the IBM VGA 8x16 font (CC BY-SA 4.0, see `game/fonts/LICENSE.txt`).

## Thanks

To the NetHack DevTeam and the NetHack wiki, whose rules this game follows as closely as it can.

The font is "WebPlus IBM VGA 8x16" from
[The Ultimate Oldschool PC Font Pack](https://int10h.org/oldschool-pc-fonts/) by VileR, used
unchanged under the [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) licence.
