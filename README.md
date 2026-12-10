# Hack Cards

A turn-based dungeon crawl in a low-poly 3D cave, inspired by classic roguelikes.
Delve twenty cave levels and take the Ember Crown from the Hollow King. Every item
you find becomes a card in your hand. Move with WASD, diagonally with Q E Z X.
All models are made in code (game/js/models.js); the game is in game/js/.

---

# Game jam starter kit

This kit gets your team going for the jam. It works right after unzipping,
with nothing else to download. It holds:

- `CLAUDE.md`: the rules for your Claude: how to build the game and submit it
  to the jam-board server (https://jam-board.rginfra.dev). **It contains your team's upload
  token.** Keep it private: don't push it to a public repository or share it
  outside the team.
- `run.py`: plays the game locally with one command (see "Get started"), and
  makes `game/thumbnail.png` with `--thumbnail` (see "Thumbnail"). Python 3
  only, nothing to install.
- `gitstats.sh`: makes the stats JSON from your git history (CLAUDE.md
  says how to use it). `.gitignore` keeps this copy out of git, so it does
  not count as your work.
- `.gitignore`: keeps OS and editor junk, `node_modules/`, build output,
  zips, `stats.json` and `.env` out of git. It does not ignore
  `game/vendor/` or `game/thumbnail.png`: those must be committed, because
  the submission zips only committed files.
- `game/index.html`: a minimal three.js game to start from. It already
  follows the jam's rules: with `?autoplay=1` in its URL a simple bot plays
  it, it plays no audio and it uses no storage.
- `game/vendor/`: three.js r185 (`three.module.min.js`, which loads
  `three.core.min.js` next to it), its `GLTFLoader` for 3D models in
  `addons/`, and its MIT `LICENSE`. The game loads it through an import map,
  so it works without internet. It is left out of your line counts.
- `game/thumbnail.png`: a **placeholder** for your tile on the big screen.
  Replace it with a real screenshot of your game (see below).

Ready-made 3D models (trees, houses, cars, people ...) to use in your game:
browse the asset library at https://jam-board.rginfra.dev/assets/, or ask Claude to "find a
tree in the asset library".

## Get started

### The easy way: let Claude do it

You don't need to type any commands.

1. **Unzip** this kit into a folder you will find again, for example
   `Documents/our-game` (Windows: right-click the zip, "Extract All…". Mac:
   double-click the zip).
2. **Open that folder in Claude Code**: the **Code** tab of the Claude
   desktop app (download it at https://claude.com/download and sign in).
   Claude Code is an AI assistant that can work with the files on your
   computer.
3. **Paste this first message** into Claude:

   > Read CLAUDE.md and README.md, set up this folder and start the game in
   > my browser. I'm not a programmer, so explain things in plain words.

4. **Say yes** when Claude asks for permission or wants to install Python
   or Git (free helper programs: Python runs your game on your computer,
   Git keeps track of your changes). Your game then opens in your browser,
   and that page reloads by itself whenever Claude changes the game.
5. **Tell Claude what game you want**, in your own words. When you want it on
   the big screen, say "Submit my game".

Stuck? Tell Claude "this doesn't work, help me", or find an organiser.

### The manual way

For people who like a terminal (a window where you type commands).

1. Make the folder a git repository (needs Git):
   `git init && git add -A && git commit -m "Starter kit"`.
2. Play the game locally (needs Python 3): run `python3 run.py`
   (macOS/Linux) or `py run.py` (Windows; `python run.py` works too). It
   serves `game/` on `http://127.0.0.1:8000/` and opens your browser (module
   scripts do not load from `file://`, so the game needs a local server). Stop
   it with Ctrl+C. The page reloads by itself when you (or Claude) save a
   file in `game/`, so there is no need to refresh it. On Windows, double-clicking `run.py` works if Python is
   installed. Try the game with and without `?autoplay=1` added to the URL.
   Any other static server for `game/` works too.
3. Start Claude in this folder (`claude`) and make the game your own.

## Thumbnail

`game/thumbnail.png` is shown on your tile on the big screen. The one in this
kit only says "PLACEHOLDER": replace it with a picture of your game as soon
as it looks like something. The easy way: ask Claude to "make a new
thumbnail". It runs `python3 run.py --thumbnail` (Windows: `py run.py
--thumbnail`), which plays the game for a few seconds in Chrome, Chromium or
Edge without a window, saves the picture and stops. Without one of those it
opens the game in your default browser instead (keep that tab in front);
`--browser` always does that, if the picture looks wrong. A screenshot of your own
works too: a PNG, 16:9, about 640×360, under 500 KB. Commit it, and make a
new one when the game's look changes.
