import functools
import http.server
import os
import shutil
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    data, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
    seconds = float(sys.argv[3]) if len(sys.argv) > 3 else 10
    fps = int(sys.argv[4]) if len(sys.argv) > 4 else 15
    os.makedirs(out, exist_ok=True)

    work = tempfile.mkdtemp()
    shutil.copytree(os.path.join(HERE, "scene"), os.path.join(work, "scene"))
    shutil.copy(data, os.path.join(work, "scene", "tree.json"))
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    handler = functools.partial(Quiet, directory=work)
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    port = server.server_address[1]

    frames = os.path.join(work, "frames")
    os.makedirs(frames)
    n = int(seconds * fps)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 1200, "height": 460})
        page.on("console", lambda m: print("console:", m.text) if m.type == "error" else None)
        page.goto(f"http://127.0.0.1:{port}/scene/index.html?record&data=tree.json")
        page.wait_for_function("window.sceneReady === true", timeout=120000)
        canvas = page.locator("canvas")
        for i in range(n):
            page.evaluate(f"window.renderFrame({i / fps})")
            canvas.screenshot(path=os.path.join(frames, f"{i:04d}.png"))
        browser.close()
    server.shutdown()

    shutil.copy(os.path.join(frames, "0000.png"), os.path.join(out, "tree.png"))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-i", os.path.join(frames, "%04d.png"),
                    "-vf", "scale=1200:-1:flags=lanczos", "-c:v", "libwebp", "-lossless", "0", "-q:v", "70",
                    "-compression_level", "6", "-loop", "0", os.path.join(out, "tree.webp")], check=True)
    if os.path.abspath(data) != os.path.join(out, "tree.json"):
        shutil.copy(data, os.path.join(out, "tree.json"))
    shutil.rmtree(work, ignore_errors=True)
    print("wrote", os.path.join(out, "tree.webp"), os.path.getsize(os.path.join(out, "tree.webp")), "bytes")


if __name__ == "__main__":
    main()
