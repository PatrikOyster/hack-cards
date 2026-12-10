#!/usr/bin/env python3
"""Play the game in game/ locally: serve it on 127.0.0.1 and open the browser.

Browsers block ES modules (three.js) on file://, so the game needs a web server.
Usage: python3 run.py [--port 8000]   (Windows: py run.py). Stop with Ctrl+C.

The page reloads by itself when files in game/ change: HTML pages from game/
get a small script that asks /__reload for the folder's version (newest
change time, file count and size) once a second and reloads the page when it
has changed and stayed the same for 300 ms.

python3 run.py --thumbnail makes game/thumbnail.png instead: it opens the game
with ?autoplay=1 at 640x360, takes a picture of it after a few seconds, saves
it and stops. It uses Chrome, Chromium or Edge without a window (headless) if
one is installed, and otherwise (or with --browser) the default browser.
"""
import argparse
import ntpath
import os
import posixpath
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

GAME_DIR = Path(__file__).resolve().parent / "game"
THUMBNAIL = GAME_DIR / "thumbnail.png"
MAX_THUMBNAIL = 500 * 1024  # the jam-board's limit for a thumbnail

# The page --thumbnail opens: the game in a same-origin 640x360 iframe. After
# a few seconds it copies the game's biggest canvas, right after one of the
# game's frames (a WebGL picture is gone once the frame is shown), into a
# 640x360 PNG and posts it back here.
CAPTURE_PAGE = b"""<!doctype html>
<meta charset="utf-8">
<title>Making the thumbnail</title>
<style>
  body { margin: 0; padding: 16px; background: #111; color: #eee; font: 16px system-ui, sans-serif; }
  iframe { display: block; width: 640px; height: 360px; border: 0; margin-top: 12px; }
</style>
<p id="msg">Making game/thumbnail.png: the game plays itself for a few seconds. Keep this tab in front.</p>
<iframe id="game" src="/?autoplay=1"></iframe>
<script>
const msg = document.getElementById("msg");
const frame = document.getElementById("game");
let done = false;

function fail(text) {
  msg.textContent = "Could not make the thumbnail: " + text;
  fetch("/__thumbnail/error", { method: "POST", body: text });
}

frame.addEventListener("load", () => setTimeout(capture, 4000));

function capture() {
  const win = frame.contentWindow;
  const canvases = [...win.document.querySelectorAll("canvas")];
  if (!canvases.length) return fail("the game has no <canvas> to take a picture of. Take a screenshot instead.");
  const src = canvases.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
  const raf = win.requestAnimationFrame;
  win.requestAnimationFrame = (cb) => raf.call(win, (t) => {
    cb(t);
    if (!done) { win.requestAnimationFrame = raf; save(src); }
  });
  // A game that does not draw with requestAnimationFrame.
  setTimeout(() => save(src), 2000);
}

function save(src) {
  if (done) return;
  done = true;
  const out = document.createElement("canvas");
  out.width = 640;
  out.height = 360;
  const g = out.getContext("2d");
  // Fill 640x360, cropping the middle if the game is not 16:9.
  const s = Math.max(640 / src.width, 360 / src.height);
  const w = src.width * s, h = src.height * s;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 640, 360);
  g.drawImage(src, (640 - w) / 2, (360 - h) / 2, w, h);
  const px = g.getImageData(0, 0, 640, 360).data;
  let same = true;
  for (let i = 4; i < px.length && same; i += 4) {
    same = px[i] === px[0] && px[i + 1] === px[1] && px[i + 2] === px[2];
  }
  if (same) return fail("the picture came out blank (one colour). Keep the tab in front and try again, or take a screenshot instead.");
  out.toBlob(async (blob) => {
    const r = await fetch("/__thumbnail", { method: "POST", body: blob });
    msg.textContent = r.ok ? "Saved game/thumbnail.png. You can close this tab." : "Could not save it: " + (await r.text());
  }, "image/png");
}
</script>
"""

# Added to HTML pages from game/ (not in --thumbnail mode). VERSION is the
# folder's version when the page was served. When the server is gone it
# retries quietly, more slowly each time, up to every 10 seconds.
RELOAD_SCRIPT = """<script>
(() => {
  let seen = "VERSION", pending = null, wait = 1000;
  async function check() {
    try {
      const r = await fetch("/__reload", { cache: "no-store" });
      if (!r.ok) throw 0;
      const v = await r.text();
      wait = 1000;
      if (v === seen) pending = null;
      else if (v === pending) return location.reload(); // settled for 300 ms
      else { pending = v; wait = 300; }
    } catch {
      wait = Math.min(wait * 2, 10000);
    }
    setTimeout(check, wait);
  }
  setTimeout(check, wait);
})();
</script>
"""


def game_version():
    """A string that changes when a file under game/ is added, removed or
    written (thumbnail.png left out: --thumbnail writes it)."""
    newest = count = size = 0
    stack = [str(GAME_DIR)]
    while stack:
        try:
            entries = list(os.scandir(stack.pop()))
        except OSError:
            continue
        for e in entries:
            try:
                if e.is_dir():
                    stack.append(e.path)
                elif e.path != str(THUMBNAIL):
                    st = e.stat()
                    newest = max(newest, st.st_mtime_ns)
                    count += 1
                    size += st.st_size
            except OSError:  # removed while we looked
                pass
    return f"{newest}-{count}-{size}"


def add_reload_script(html):
    """Put RELOAD_SCRIPT before the last </body>, or at the end."""
    script = RELOAD_SCRIPT.replace("VERSION", game_version()).encode()
    i = html.lower().rfind(b"</body>")
    return html + script if i < 0 else html[:i] + script + html[i:]


class Handler(SimpleHTTPRequestHandler):
    server: "Server"
    # Set explicitly: the Windows registry can map .js to text/plain, which
    # breaks module scripts.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
        ".json": "application/json",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # edits show on reload
        super().end_headers()

    def do_GET(self):
        page = None if self.server.thumbnail else self.html_page()
        if self.server.thumbnail and self.path == "/__thumbnail":
            self.reply(200, CAPTURE_PAGE, "text/html; charset=utf-8")
        elif self.path.split("?")[0] == "/__reload":
            self.reply(200, game_version().encode())
        elif page:
            try:
                html = Path(page).read_bytes()
            except OSError:
                return super().do_GET()
            self.reply(200, add_reload_script(html), self.guess_type(page))
        else:
            super().do_GET()

    def html_page(self):
        """The HTML file this GET serves from game/, or None."""
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            if not self.path.split("?")[0].endswith("/"):
                return None  # SimpleHTTPRequestHandler redirects to add the /
            path = os.path.join(path, "index.html")
        return path if path.lower().endswith((".html", ".htm")) and os.path.isfile(path) else None

    def do_POST(self):
        if not self.server.thumbnail or self.path not in ("/__thumbnail", "/__thumbnail/error"):
            self.reply(404, b"not found")
            return
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        # Record the result before answering: make_thumbnail reads it as
        # soon as done is set.
        if self.path == "/__thumbnail/error":
            self.server.finish(body.decode("utf-8", "replace"))
            self.reply(200, b"ok")
        elif not body.startswith(b"\x89PNG\r\n\x1a\n"):
            self.server.finish("the browser did not send a PNG.")
            self.reply(400, b"not a PNG")
        elif len(body) > MAX_THUMBNAIL:
            self.server.finish(f"the picture is {len(body) // 1024} KB, over the 500 KB limit. Take a smaller screenshot instead.")
            self.reply(400, b"over 500 KB")
        else:
            THUMBNAIL.write_bytes(body)
            self.server.finish(None)
            self.reply(200, b"saved")

    def reply(self, code, body, content_type="text/plain; charset=utf-8"):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format, *args):
        # Keep --thumbnail's output short, and leave out the page's
        # once-a-second /__reload checks.
        if not self.server.thumbnail and not getattr(self, "path", "").startswith("/__reload"):
            super().log_message(format, *args)


class Server(ThreadingHTTPServer):
    thumbnail = False
    done = threading.Event()
    error = "no picture arrived within 90 seconds. Is the browser tab still open?"

    def finish(self, error):
        self.error = error
        self.done.set()


def main():
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--port", type=int, default=8000, help="first port to try (default 8000)")
    parser.add_argument("--thumbnail", action="store_true", help="make game/thumbnail.png from the game, then stop")
    parser.add_argument("--browser", action="store_true", help="with --thumbnail: use the visible default browser, not headless Chrome/Edge")
    args = parser.parse_args()
    handler = partial(Handler, directory=str(GAME_DIR))
    for port in range(args.port, args.port + 10):
        try:
            server = Server(("127.0.0.1", port), handler)
            break
        except OSError:  # port busy: try the next one
            continue
    else:
        raise SystemExit(f"No free port from {args.port} to {args.port + 9}; try --port.")
    url = f"http://127.0.0.1:{port}/"
    if args.thumbnail:
        make_thumbnail(server, url + "__thumbnail", args.browser)
        return
    print(f"Serving {GAME_DIR}\n{url}\nPress Ctrl+C to stop")
    webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


def find_browser(system=sys.platform, env=os.environ, exists=os.path.isfile, which=shutil.which):
    """(name, path) of an installed Chrome, Edge or Chromium, or None. The
    arguments are only there so tests can fake the computer."""
    if system == "win32":
        bases = [env.get(k) for k in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA")]
        for name, sub in (("Chrome", r"Google\Chrome\Application\chrome.exe"),
                          ("Edge", r"Microsoft\Edge\Application\msedge.exe"),
                          ("Chromium", r"Chromium\Application\chrome.exe")):
            for base in bases:
                if base and exists(ntpath.join(base, sub)):
                    return name, ntpath.join(base, sub)
    elif system == "darwin":
        for name, app in (("Chrome", "Google Chrome.app/Contents/MacOS/Google Chrome"),
                          ("Edge", "Microsoft Edge.app/Contents/MacOS/Microsoft Edge"),
                          ("Chromium", "Chromium.app/Contents/MacOS/Chromium")):
            for apps in ("/Applications", posixpath.join(env.get("HOME", "~"), "Applications")):
                if exists(f"{apps}/{app}"):
                    return name, f"{apps}/{app}"
    else:
        for name, cmd in (("Chrome", "google-chrome"), ("Chrome", "google-chrome-stable"),
                          ("Chromium", "chromium"), ("Chromium", "chromium-browser"),
                          ("Edge", "microsoft-edge"), ("Edge", "microsoft-edge-stable")):
            path = which(cmd)
            if path:
                return name, path
    return None


# WebGL without a GPU (SwiftShader), and a throwaway profile so the user's own
# is never touched. The window fits the whole capture page, so the game's
# iframe is fully on screen.
HEADLESS_FLAGS = ["--headless=new", "--disable-gpu-sandbox", "--enable-unsafe-swiftshader",
                  "--use-angle=swiftshader", "--window-size=800,600", "--mute-audio",
                  "--no-first-run", "--no-default-browser-check"]


def headless_thumbnail(server, url, command, timeout=30):
    """Open url in a headless browser (command: the browser and any arguments
    before the flags) and wait for the capture page's answer. Returns None
    when the page posted a result (a picture or an error, in server.error),
    or why it did not, so the caller can fall back to the visible browser."""
    profile = tempfile.mkdtemp(prefix="run-py-thumbnail-")
    try:
        try:
            proc = subprocess.Popen([*command, *HEADLESS_FLAGS, f"--user-data-dir={profile}", url],
                                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError as e:
            return f"did not start ({e.strerror or e})"
        try:
            deadline = time.monotonic() + timeout
            while not server.done.wait(0.2):
                if proc.poll() is not None:
                    return "stopped without a picture"
                if time.monotonic() > deadline:
                    return f"gave no picture within {timeout} seconds"
            return None
        finally:
            proc.terminate()
            try:
                proc.wait(5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
    finally:
        for _ in range(10):  # Windows: files stay locked for a moment after the browser ends
            shutil.rmtree(profile, ignore_errors=True)
            if not os.path.exists(profile):
                break
            time.sleep(0.3)


def make_thumbnail(server, url, use_browser=False):
    server.thumbnail = True
    server.done = threading.Event()
    server.daemon_threads = False  # server_close waits for the last answer to the browser
    threading.Thread(target=server.serve_forever, daemon=True).start()
    used = None  # the headless browser's name, if it made the picture
    try:
        browser = None if use_browser else find_browser()
        if browser:
            print(f"Making {THUMBNAIL} with headless {browser[0]}: the game plays itself for a few seconds.")
            why = headless_thumbnail(server, url, [browser[1]])
            if why is None:
                used = browser[0]
            else:
                print(f"Headless {browser[0]} {why}; opening the default browser instead.")
        elif not use_browser:
            print("No Chrome, Chromium or Edge found; opening the default browser instead.")
        if used is None:
            print(f"Making {THUMBNAIL}: the game opens in the browser and plays itself for a few seconds. Keep the tab in front.\n{url}")
            webbrowser.open(url)
            server.done.wait(90)
    except KeyboardInterrupt:
        server.error = "stopped."
    server.shutdown()
    server.server_close()
    if server.error:
        hint = " Try --browser to use the visible browser instead." if used and server.error != "stopped." else ""
        sys.exit(f"Could not make the thumbnail: {server.error}{hint}")
    print(f"Saved {THUMBNAIL} (640x360). Commit it so it is in the next submission.")


if __name__ == "__main__":
    main()
