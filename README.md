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
| K (or Ctrl+D) | Kick |
| `#` | More commands: chat, kick, monster power, engrave, sit, untrap, turn undead, invoke, ride |
| J | Journal: abilities, skills, discoveries, conducts |
| Mouse over a monster | Shows what it is, and whether it is tame or peaceful |
| M, then a direction | Take that step without picking anything up, and without striking what is in the way |
| Shift+M | Sound on or off |

The WASD + QEZX block goes by where the keys sit, not by the letters on them: on a French keyboard
it is ZQSD + AEWX, on a German one WASD + QEYX, and the game shows the letters of the keyboard in
use. The number row uses a card without Shift there, too.

## What is in it

- Nine roles and five races, each with NetHack's starting kit, alignment and gods. The character
  screen does not show the kit: you find out what you carry when the game begins.
- When the game is over you are asked whether you want to see what your belongings really were,
  your attributes and abilities, and the creatures you vanquished, before the score.
- A pet carries only what its body can bear: a little dog fetches a dagger, not a statue.
- Punished, you drag a heavy iron ball behind you on its chain.
- The Dungeons of Doom with the Gnomish Mines, Minetown, the Oracle and the Big Room,
  and everything below them: see "The dungeon".
- Water, lava, ice, trees, iron bars, drawbridges and boulders you can push.
- Shops and shopkeepers, temples and priests, altars, fountains, sinks, thrones and graves.
- Levels are 80 by 21 squares. Their rooms are joined by corridors, some of which lead
  nowhere; doors may be empty, open, shut, locked, rigged to blow up, or hidden in the wall,
  and a stretch of corridor may be hidden too. Search (wait) next to a wall to find what it
  hides, or kick it; a wand of opening or of secret door detection does it from afar.
- You can step diagonally between two corners of rock (not with more than 600 on your back,
  nor in a large shape, nor on the boulder puzzles), and diagonally through a doorway that
  has no door: an empty one, or one whose door was broken. A door kicked in is always broken.
- Closets lie walled up behind rooms, and now and then a vault of gold is shut in solid rock.
  Stay in it and a guard comes through the wall, asks your name, and leads you out through
  rock that closes behind you: if you leave the gold (Commands: Drop gold) and keep up.
- One room of a level may be a shop, a throne room, a leprechauns' hoard, a zoo, a temple, a
  beehive, a graveyard, an anthill, a barracks, a swamp or a cockatrice nest. You hear them
  through the rock before you find them.
- Shops come in twelve trades, each with its own stock; Minetown has a chandler and most of
  three other trades. Now and then a piece of merchandise is a mimic.
- Prayer, luck, alignment, sacrifice, crowning, artifacts, wishes, genocide: see "Luck and the gods".
- Gems and worthless glass, and unicorns that want them.
- Weight and encumbrance, weapon skills, two-weapon combat and volleys.
- Forty spells with spellbooks, power and spell memory.
- Engraving and Elbereth, riding, traps and how to disarm them.
- Pets, hunger, corpses and what eating them does to you.
- Save files: the game saves as you play and offers to continue. Death removes the save.
- Bones: where you die, a later adventurer may find your ghost and what you carried.
- Conducts: the journal keeps track of what you have gone without.
- Kicking, wishes in your own words, statues, monsters that use what they carry, being
  swallowed, polymorph and lycanthropy: see "Monsters and you".

Saves and bones live in the browser's own storage, on the computer you play on.

## Luck and the gods

Both are hidden, as in NetHack. A potion or wand of enlightenment shows where you stand,
and the journal keeps what it told you.

- **Luck** runs from -10 to +10 and drifts back to its base every 600 turns. A luckstone in
  the pack stops the drift and adds three. Luck counts in every blow and throw, in searching,
  in opening and kicking doors, at fountains and thrones, and in what a prayer brings.
- Killing the peaceful, praying too soon, breaking a mirror and eating your own kind cost
  luck. Sacrifices bring it, and so does a gem thrown to a unicorn of your own alignment.
  Killing such a unicorn costs five.
- The game reads the real calendar: a full moon gives one point of luck for the night, and
  Friday the 13th takes one away (so prayer fails until you have mended it).
- **Alignment** is how well you have served your god. It rises when you kill what is hostile
  to your side and falls when you anger or kill the peaceful, rob graves or kill your pet.
  It can go no higher than 10 plus one for every 200 turns played.
- A prayer is heard only if your luck and your alignment are not below zero, and the higher
  they are the more gets mended. The quest elder asks for an alignment of 20.
- A hero who has strayed can be absolved by sacrifice at an altar of their own god. The same
  sacrifice at another god's altar converts them, once, and for good.
- Pray with luck at its highest, an alignment of 20 and nothing wrong with you, and your god
  may **crown** you: six resistances, a sword (Excalibur for a lawful hero with a long sword
  in hand, Vorpal Blade for a neutral one, Stormbringer for a chaotic one), and prayers
  that are heard less often from then on.
- Those who share your alignment are often peaceful, less so the further you have strayed.

## Monsters and you

- **Kicking** (K): monsters, things on the floor (they fly, and fragile ones break), locked
  boxes, doors, and the furniture: a throne may spill gold, a tree fruit or bees, a sink a
  ring, and a wall hurts.
- **Wishes** are written out, as in NetHack: `2 blessed scrolls of charging`,
  `blessed +2 speed boots`, `Excalibur`. Greed for more than +3 or for many at once usually
  fails, and an artifact may refuse to come.
- **Statues** stand in some rooms, a few with a spellbook inside. A pick-axe or a force bolt
  breaks them, stone to flesh wakes them, and from level 8 some are traps that come to life.
  What is turned to stone, you included, is left as a statue holding what it carried.
- **Monsters have things of their own**: weapons they wield, armour they wear, and now and
  then a wand, a potion or a scroll. Hurt, they heal themselves, teleport, call for help or
  dig through the floor; near you they turn invisible, speed up or gain a level; lined up
  with you they zap wands, hurl potions, shoot arrows and throw daggers. They pick up what
  they can use, and drop it all when they die. Probing shows what one carries.
- **A monster moves and shoots in the same turn**: it steps, and if that lines it up with
  you it breathes, spits, zaps or throws at once. Cobras and nagas spit venom.
- **Monsters that leave the level come back**: one that flees up or down the stairs, falls
  through a trap door or digs through the floor is waiting on the level it went to, a
  little healed.
- **Being swallowed**: fog clouds, vortices, air elementals, ochre jellies, trappers, lurkers
  above and purple worms take your square and carry you with them. Every step in there is a
  blow at it; it lets you go in time, unless it digests you first. A wand of digging cuts a
  way out.
- **Polymorph**: a wand or potion of polymorph, a polymorph trap or the meat of a chameleon
  turns you into a monster for a while. You fight with every attack the monster has in
  NetHack (a jabberwock bites twice and claws twice, an owlbear grabs and crushes, a
  cockatrice's touch petrifies, a nymph steals), and have its speed, strength, hit points
  and resistances. What does not fit breaks or falls off, and a body without hands cannot
  throw, open doors or boxes, or hold a key; a wand can still be zapped and a scroll read,
  as in NetHack. At 0 hit points you are yourself again. Dragon scale mail makes you that
  dragon; a ring of polymorph control lets you choose; an amulet of unchanging stops it all.
- **Monster power** (`#`, then M): a dragon breathes, a cobra spits, an umber hulk gazes,
  a were-beast calls its kin, a mind flayer sends out a blast, a gremlin splits in a
  fountain, a unicorn uses its horn, a shrieker shrieks, a vampire changes shape.
- **A polymorph beam changes things too**: every object it passes over, or at your feet when
  zapped down, becomes another of its kind. Some resist, some shudder and are destroyed, and
  a golem may rise from the pile. Boulders mostly become statues.
- **Were-creatures** walk as humans with weapons and turn into the beast, more often at
  night and under a full moon; the beast calls jackals, rats or wolves to its side. Only the
  beast's bite passes lycanthropy on. Once bitten you turn into the beast now and then;
  holy water, a sprig of wolfsbane or a prayer cures it. With polymorph control you are
  asked before each change.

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
- **The Underworld**: the Valley of the Dead, Juiblex's swamp below it, mazes, Orcus's
  ghost town and the lairs of Baalzebub and Asmodeus. Vlad's tower (the Candelabrum) and the Hollow King's
  tower (the Book of the Dead) stand beside it.
- **The rite**: at the bottom the ground trembles on one square. Ring the Bell, light
  the Candelabrum with seven candles and read the Book there to open the way to
  Moloch's Sanctum, where the high priest holds the Ember Crown.
- **The ascent**: with the Crown, the stairs up from level 1 lead to the planes of
  Earth, Air, Fire and Water and then the Astral Plane. Lay the Crown on the altar of
  your own god to win. The three Riders guard the temples.

## Layout

- `game/index.html`, `game/style.css`: the page.
- `game/js/game.js`: the rules. `skills.js`, `spells.js`, `commands.js`, `save.js`,
  `realm.js` (the dungeon's branches, terrain, the quest, the rite and the ascent), `kick.js`,
  `wish.js`, `statue.js`, `muse.js` (monsters' own things), `migrate.js` (monsters between
  levels), `engulf.js`, `poly.js`, `form.js` (fighting in a monster's shape; `attacks.js` is
  NetHack's table of attacks) and `polyobj.js` (polymorphed objects) add to them.
- `game/js/data.js`, `monsters.js`: items, roles and monsters.
- `game/js/dungeon.js`: level generation. `special.js` holds the hand-drawn levels.
- `game/js/secrets.js`: hidden doors and corridors, rigged doors, closets, the vault and its guard.
- `game/js/rooms.js`: shops by trade, lairs, and the sounds of a level.
- `game/js/view.js`, `models.js`: the 3D view and its models of items, stairs, fixtures and traps.
  `figures.js` builds the hero and every monster, and `shapes.js` is the modelling kit both are
  made with (turned and rounded shapes, limbs, materials). `terrain.js` builds the ground and the
  walls (flagstones, coursed stone, earth, the rock as one skin) and `surfaces.js` paints their
  textures when the game loads. `zoo.html` is a gallery of the figures (`?b=quad` for one build,
  `?as=statue`), the items (`?b=items`) and the fixtures (`?b=fixtures`), and `lab.html` is the art
  lab where the looks were first tried.
- `game/js/ui.js`, `main.js`, `creator.js`: cards, panels, input.
- `game/js/bot.js`: the autoplay bot.
- `game/vendor/`: three.js (MIT licence, see `game/vendor/LICENSE`).
- `game/fonts/`: the IBM VGA 8x16 font (CC BY-SA 4.0, see `game/fonts/LICENSE.txt`).

## Thanks

To the NetHack DevTeam and the NetHack wiki, whose rules this game follows as closely as it can.

The font is "WebPlus IBM VGA 8x16" from
[The Ultimate Oldschool PC Font Pack](https://int10h.org/oldschool-pc-fonts/) by VileR, used
unchanged under the [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) licence.
