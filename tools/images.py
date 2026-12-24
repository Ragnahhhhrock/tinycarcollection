"""Draws the share images and icons. Needs: pip install playwright pillow. Run from the repo root after `npm run build`."""
import asyncio, base64, functools, http.server, threading
from pathlib import Path
from playwright.async_api import async_playwright
from PIL import Image
P = Path('public'); f = lambda n: base64.b64encode((P / 'fonts' / n).read_bytes()).decode()
FONTS = ''.join(f"@font-face{{font-family:{a};font-weight:{w};src:url(data:font/woff2;base64,{f(n)})}}" for a, w, n in [('S', 600, 'saira-latin-600-normal.woff2'), ('C', 800, 'saira-condensed-latin-800-normal.woff2')])
def card(w, h, truck, square):
    k = 1.32 if square else 1
    return f'''<style>{FONTS}*{{box-sizing:border-box;margin:0}}body{{width:{w}px;height:{h}px;background:#0b3a82;color:#fff;font-family:S;position:relative;overflow:hidden}}
.road{{position:absolute;left:0;right:0;bottom:0;height:{150 if not square else 250}px;background:#eef2f7;border-top:10px solid #ffcb05}}
h1{{font:800 {112*k:.0f}px/1 C;position:absolute;left:{64*k:.0f}px;top:{58*k:.0f}px}}p{{position:absolute;left:{66*k:.0f}px;font:600 {33*k:.0f}px/1.25 S;top:{(58+325)*k:.0f}px;width:{430*k:.0f}px}}
.pl{{position:absolute;background:#fff;color:#0b3a82;border-radius:26px;padding:12px;{'right:56px;top:52px;width:560px' if not square else 'right:70px;top:86px;width:470px'}}}.pl div{{border:7px solid #0b3a82;border-radius:17px;text-align:center;padding:8px 0 16px}}
.pl span{{display:block;font:600 34px/1.1 S}}.pl b{{display:block;font:800 {178 if not square else 156}px/.86 C}}
img{{position:absolute;{'right:6px;bottom:4px;width:690px' if not square else 'left:50px;bottom:24px;width:1100px'}}}</style>
<div class="road"></div><h1>Tiny Car<br>Collection</h1><p>Scan the card. Know if you already own it.</p><div class="pl"><div><span>2025</span><b>157</b></div></div><img src="data:image/png;base64,{truck}">'''
async def main():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory='public')); threading.Thread(target=srv.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        g = await b.new_page(viewport={'width': 1400, 'height': 900}, reduced_motion='reduce')
        await g.goto(f'http://127.0.0.1:{srv.server_port}/404.html')
        await g.evaluate("""async () => { document.body.innerHTML = '<div id=h></div>'; document.head.insertAdjacentHTML('beforeend', '<style>html,body{background:none!important}.stage{background:none!important;height:760px!important;width:1400px}.stage p{display:none}</style>'); (await import('/viewer.js')).mount(document.querySelector('#h')); }""")
        await g.wait_for_timeout(2500); await g.locator('.stage').screenshot(path='/tmp/truck.png', omit_background=True)
        im = Image.open('/tmp/truck.png').convert('RGBA'); im = im.crop(im.getbbox()); im.save('/tmp/truck.png'); t = base64.b64encode(Path('/tmp/truck.png').read_bytes()).decode()
        for n, w, h, s in (('og-image', 1200, 630, False), ('og-square', 1200, 1200, True)):
            q = await b.new_page(viewport={'width': w, 'height': h}); await q.set_content(card(w, h, t, s)); await q.evaluate('document.fonts.ready'); await q.wait_for_timeout(300); await q.screenshot(path=str(P / f'{n}.png'))
        await b.close()
    srv.shutdown()
asyncio.run(main())
