"""Moves a real save between two separate addresses in a browser. Run: python tests/save-transfer-browser.py [chromium|firefox|webkit]
Serves this checkout twice (127.0.0.1 and localhost are different origins). Closes everything it starts."""
import functools, http.server, json, pathlib, sys, tempfile, threading, urllib.parse
from playwright.sync_api import sync_playwright

ROOT = str(pathlib.Path(__file__).resolve().parent.parent)
class Quiet(http.server.SimpleHTTPRequestHandler):
    moved_to = None
    def log_message(self, *a): SEEN.append(self.path)
    def do_GET(self):
        if self.path.startswith("/retroarcade-progress/"): self.path = "/transfer/" + self.path[len("/retroarcade-progress/"):]
        elif Quiet.moved_to and self.server is a:      # GitHub's behaviour once RetroArcade has its own domain
            self.send_response(301); self.send_header("Location", Quiet.moved_to + self.path); self.end_headers(); return
        super().do_GET()
SEEN = []
def serve():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s
SAVE = {"version": 2, "boards": {"apex": [{"n": "ANG", "s": 9100, "d": "2026-12-01"}]}, "ach": {"first": 1}, "tickets": 420,
        "ticketsEarned": 900, "prizes": ["bear"], "profile": {"name": "Zoë", "title": "VIP", "joined": "2026-01-01"},
        "settings": {"crt": False, "master": 0.4, "muted": True}}
READ = "() => Object.fromEntries(Object.entries(localStorage))"
a, b = serve(), serve()
OLD, NEW = f"http://127.0.0.1:{a.server_port}", f"http://localhost:{b.server_port}"
try:
    with sync_playwright() as p:
        br = getattr(p, sys.argv[1] if len(sys.argv) > 1 else "chromium").launch()
        for width in (1440, 390):
            ctx = br.new_context(viewport={"width": width, "height": 900}); ctx.set_default_timeout(10000); pg = ctx.new_page()
            errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "/transfer/" in pg.url and "favicon" not in m.location.get("url", "") else None)
            pg.goto(f"{OLD}/transfer/?to={NEW}/")
            pg.wait_for_selector("html[data-ready]"); assert "No saved progress" in pg.inner_text("#message")
            pg.evaluate("s => { localStorage.setItem('retroarcade3d_v1', s); localStorage.setItem('retroArcadeSnakeHi', '77'); localStorage.setItem('unrelated', 'x') }", json.dumps(SAVE))
            before = pg.evaluate(READ)
            # The new address was opened once already, so the arcade wrote its blank save there.
            other = ctx.new_page(); other.goto(f"{NEW}/transfer/"); other.evaluate("import('/arcade/js/core/save.js').then(() => 1)"); other.close()
            pg.goto(f"{OLD}/transfer/?to={NEW}/"); pg.click("#move"); pg.wait_for_url(f"{NEW}/transfer/**")
            pg.wait_for_selector("#import:visible"); assert not pg.is_visible("#keep"), "a blank save is not a conflict"
            pg.click("#import"); pg.wait_for_selector("#play:visible"); assert "#" not in pg.url
            # The arcade's own loader reads it.
            got = pg.evaluate("import('/arcade/js/core/save.js?fresh').then(m => JSON.parse(JSON.stringify(m.Save.data)))")
            for k in ("boards", "ach", "tickets", "ticketsEarned", "prizes", "profile"): assert got[k] == SAVE[k], k
            for k, v in SAVE["settings"].items(): assert got["settings"][k] == v, k
            now = pg.evaluate(READ); assert now["retroArcadeSnakeHi"] == "77" and "unrelated" not in now
            # A second visit with real progress asks first; replace then undo returns it.
            pg.evaluate("localStorage.setItem('retroArcadeSnakeHi', '500')"); mine = pg.evaluate(READ)
            pg.goto(f"{OLD}/transfer/?to={NEW}/"); assert pg.evaluate(READ) == before, "old address changed"
            pg.click("#move"); pg.wait_for_selector("#keep:visible"); pg.click("#import"); pg.click("#undo")
            after = pg.evaluate(READ); mine.pop("retroarcade_backup_before_transfer", None); assert after == mine
            # File copy round trip.
            with pg.expect_download() as d: pg.click("#save")
            f = str(d.value.path()); pg.evaluate("localStorage.clear()"); pg.reload()
            pg.set_input_files("#file", f); pg.click("#import"); pg.wait_for_selector("#play:visible")
            assert pg.evaluate("localStorage.getItem('retroArcadeSnakeHi')") == "500"
            pg.goto("about:blank"); pg.goto(f"{NEW}/transfer/#progress=broken"); pg.wait_for_selector("#message.bad")
            assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "overflow"
            # After the move: RetroArcade redirects, and a player who never prepared still gets everything back.
            pg.evaluate("localStorage.clear()"); Quiet.moved_to = NEW
            pg.goto(f"{OLD}/transfer/"); assert pg.url.startswith(NEW), "the old address should redirect"
            copy = f"{OLD}/retroarcade-progress/?to={NEW}/"
            pg.goto(f"{NEW}/transfer/?to={NEW}/&from=" + urllib.parse.quote(copy, safe=""))
            pg.goto(f"{NEW}/?moved"); pg.wait_for_selector("#progress-notice:visible")
            pg.goto(f"{NEW}/"); pg.wait_for_timeout(300); assert not pg.is_visible("#progress-notice"), "shown before the move"
            pg.goto(f"{NEW}/transfer/?to={NEW}/&from=" + urllib.parse.quote(copy, safe=""))
            pg.click("#find"); pg.wait_for_url(copy); pg.click("#move"); pg.click("#import"); pg.wait_for_selector("#play:visible")
            moved = pg.evaluate(READ); assert json.loads(moved["retroarcade3d_v1"])["tickets"] == 420 and moved["retroArcadeSnakeHi"] == "77"
            pg.goto(f"{NEW}/?moved"); pg.wait_for_timeout(300); assert not pg.is_visible("#progress-notice"), "shown to a player with progress"
            Quiet.moved_to = None
            if width == 390: pg.screenshot(path=str(pathlib.Path(tempfile.gettempdir()) / "arcade-transfer-390.png"))
            assert not errors, errors
            print(f"width {width}: passed"); ctx.close()
        assert not any("progress=" in s for s in SEEN), "progress reached a server"
        print("no request carried the progress"); br.close()
finally:
    a.shutdown(); b.shutdown()
