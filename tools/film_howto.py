"""Films public/howto.js as a 1080x1920 video. Usage: film_howto.py out.mp4 [from to] or film_howto.py stills t t t"""
import sys, subprocess, threading, http.server, functools, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).parent.parent / 'public'
PAGE = b"""<!doctype html><meta charset=utf-8><link rel=stylesheet href=/style.css><style>body{margin:0;padding:0}#b{width:360px}</style><div id=b></div><script type=module>import{howto}from'/howto.js';window.a=howto(document.querySelector('#b'));a.seek(16);await Promise.all(['400 16px Saira','600 16px Saira','700 16px "Saira Condensed"','800 16px "Saira Condensed"'].map(f=>document.fonts.load(f)));await Promise.all([...document.images].map(i=>i.decode()));window.ok=1</script>"""
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path != '/film': return super().do_GET()
        self.send_response(200); self.send_header('content-type', 'text/html'); self.end_headers(); self.wfile.write(PAGE)
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 360, 'height': 640}, device_scale_factor=3)
    pg.goto(f'http://127.0.0.1:{srv.server_port}/film'); pg.wait_for_function('window.ok')
    shot = lambda t, **k: (pg.evaluate('t=>a.seek(t)', t), pg.screenshot(type='jpeg', quality=92, **k))[1]
    if sys.argv[1] == 'stills':
        for t in sys.argv[2:]: shot(float(t), path=f'/tmp/s_{t}.jpg')
    else:
        a, z = (float(x) for x in (sys.argv[2:4] or (0, 41)))
        ff = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', '30', '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-video_track_timescale', '15360', sys.argv[1]], stdin=subprocess.PIPE)
        for i in range(round(a * 30), round(z * 30)): ff.stdin.write(shot(i / 30))
        ff.stdin.close(); sys.exit(ff.wait())
    b.close()
