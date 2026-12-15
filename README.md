# Hack Cards

A turn-based dungeon crawl in a low-poly 3D cave, built on the rules of NetHack.
Delve twenty levels down and take the Ember Crown from the Hollow King. Everything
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
| M | Sound on or off |

## What is in it

- Nine roles and five races, each with NetHack's starting kit, alignment and gods.
- The Dungeons of Doom with the Gnomish Mines, Minetown, the Oracle and the Big Room.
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

## Layout

- `game/index.html`, `game/style.css`: the page.
- `game/js/game.js`: the rules. `skills.js`, `spells.js`, `commands.js` and `save.js` add to them.
- `game/js/data.js`, `monsters.js`: items, roles and monsters.
- `game/js/dungeon.js`: level generation.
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
