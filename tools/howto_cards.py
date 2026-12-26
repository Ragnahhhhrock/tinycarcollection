"""Cuts carded photos out of their backgrounds for the how-to animation: python3 tools/howto_cards.py"""
import cv2, numpy as np
from PIL import Image
# outline of each card in its photo, clockwise from the left edge; the hook slot is part of the outline
OUT = {
 'w1': ('004', [(8,108),(110,3),(410,11),(420,20),(419,85),(332,81),(321,72),(318,58),(305,51),(290,55),(285,70),(285,102),(297,119),(500,123),(546,91),(596,93),(607,898),(11,898)]),
 'audi': ('200', [(13,112),(115,9),(410,22),(420,32),(417,104),(335,94),(326,76),(310,61),(294,65),(289,90),(293,128),(312,137),(515,143),(560,116),(599,118),(606,520),(616,898),(8,898)]),
 'gt3rs': ('180', [(34,106),(130,6),(437,20),(446,29),(444,95),(352,87),(343,66),(325,57),(311,65),(306,110),(317,128),(540,138),(577,111),(621,116),(621,898),(11,898)]),
 'fordgt': ('045', [(27,92),(110,6),(420,6),(429,15),(427,88),(342,87),(331,76),(326,61),(310,55),(296,70),(294,110),(307,130),(520,133),(555,103),(603,105),(607,898),(4,898)]),
 'rs': ('003', [(17,97),(110,4),(395,6),(403,13),(402,89),(320,89),(309,76),(303,60),(288,53),(276,65),(275,105),(287,128),(500,130),(530,101),(577,104),(582,700),(583,868),(570,883),(17,883)]),
 'gt3': ('061', [(1,97),(95,4),(395,9),(404,18),(403,97),(320,90),(309,78),(301,59),(285,51),(273,60),(271,105),(282,122),(500,125),(540,98),(580,100),(600,500),(611,894),(2,894)]),
}
W, H, PAD = 608, 928, 32   # card size at full quality, and room for the shadow
def cut(name, tc, pts, width):
    a = np.array(Image.open(f'public/cars/TC{tc}.webp').convert('RGB'))
    p = np.array(pts, np.float32); top = p[:, 1].min()
    edge = lambda q, r, y: (q[0] + (r[0] - q[0]) * (y - q[1]) / (r[1] - q[1]), y)
    tr = p[[i for i in range(len(p)) if p[i, 1] < 125][-1]]; br, bl = max(p, key=lambda q: q[0] + q[1]), p[-1]
    src = np.float32([edge(p[0], bl, top), edge(tr, br, top), edge(tr, br, bl[1]), bl])
    M = cv2.getPerspectiveTransform(src, np.float32([(0,0),(W,0),(W,H),(0,H)]) + PAD)
    size = (W + 2 * PAD, H + 2 * PAD); img = cv2.warpPerspective(a, M, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    q = cv2.perspectiveTransform(p[None], M)[0]; mask = np.zeros(size[::-1], np.uint8)
    cv2.fillPoly(mask, [np.round(q * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); mask = cv2.GaussianBlur(cv2.erode(mask, np.ones((3, 3))), (0, 0), .8)
    sh = cv2.GaussianBlur(np.roll(mask, 10, 0), (0, 0), 9) * .38; al = mask + sh * (1 - mask / 255); f = (mask / np.maximum(al, 1))[..., None]
    rgb = img * f + np.array([7, 24, 54]) * (1 - f)
    im = Image.fromarray(np.dstack([rgb, al]).clip(0, 255).astype(np.uint8), 'RGBA')
    im.resize((width, round(width * size[1] / size[0])), Image.LANCZOS).save(f'public/howto/{name}.webp', quality=82, method=6)
if __name__ == '__main__':
    for n, (tc, pts) in OUT.items(): cut(n, tc, pts, 672 if n in ('w1', 'gt3rs') else 420)
