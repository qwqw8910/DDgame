"""把 ComfyUI 原圖轉成遊戲用的 WebP：去背、切成四個角色、把顏色校到封面的色調。

用法（在這個資料夾執行）：python process.py
需要 Pillow、numpy。輸出到 vue-app/public/quoridor/。
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / "vue-app/public/quoridor"

LINE = (74, 38, 20)  # 描邊色，取自封面；元件裡的 --qd-line 是同一個值
# 每個座位：原圖裡的顏色 → 要換成的顏色（描邊、底色、陰影、配件）。
SEATS = [
    [((59, 18, 2), LINE), ((248, 62, 51), (228, 80, 64)), ((207, 48, 39), (196, 62, 52)), ((79, 168, 48), (96, 176, 72))],
    [((59, 18, 2), LINE), ((44, 122, 248), (59, 125, 210)), ((41, 97, 191), (45, 102, 178)), ((55, 101, 235), (40, 88, 160))],
    [((59, 18, 2), LINE), ((255, 253, 21), (250, 204, 56)), ((235, 225, 18), (226, 172, 36))],
    [((59, 18, 2), LINE), ((72, 189, 43), (92, 176, 74)), ((53, 146, 41), (66, 140, 56))],
]


def cutout(img):
    """從圖的邊緣往內填色找出背景；角色裡面的白色不會被刪掉。"""
    rgb = np.asarray(img.convert("RGB")).astype(float)
    light = rgb.min(2) > 200
    h, w = light.shape
    bg = np.zeros((h, w), bool)
    queue = deque((y, x) for y in range(h) for x in range(w) if (y in (0, h - 1) or x in (0, w - 1)) and light[y, x])
    for p in queue:
        bg[p] = True
    while queue:
        y, x = queue.popleft()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < h and 0 <= nx < w and light[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True
                queue.append((ny, nx))
    # 緊貼背景的幾個像素是「描邊混白底」：由亮度反推透明度，顏色直接用描邊色，才不會留白邊
    near = np.asarray(Image.fromarray(bg).convert("L").filter(ImageFilter.MaxFilter(7))) > 0
    line = np.array(SEATS[0][0][0], float)
    alpha = np.where(bg, 0.0, 1.0)
    edge = near & ~bg
    alpha[edge] = np.clip((255 - rgb[..., 0][edge]) / (255 - line[0]), 0, 1)
    soft = edge & (alpha < 0.98)
    rgb[soft] = line
    return rgb, alpha


def recolor(rgb, pairs):
    """每個像素依「離哪個原色比較近」混合各組的位移量；抗鋸齒的中間色會平滑過渡。"""
    src = np.array([a for a, _ in pairs], float)
    shift = np.array([b for _, b in pairs], float) - src
    dist = ((rgb[..., None, :] - src) ** 2).sum(-1)
    weight = 1 / (dist + 30) ** 1.5
    weight /= weight.sum(-1, keepdims=True)
    return np.clip(rgb + weight @ shift, 0, 255)


def split(alpha):
    """依空白欄位切出四個角色的左右範圍。"""
    cols = np.where((alpha > 0.5).any(0))[0]
    runs = np.split(cols, np.where(np.diff(cols) > 10)[0] + 1)
    return [(r[0], r[-1]) for r in runs if len(r) > 60]


def grow(img, box, scale):
    """把頭上的配件放大（以底部中央為準），墊在身體後面；手機上一格只有 30px，嫩葉原尺寸看不出來。"""
    x0, y0, x1, y1 = box
    part = img.crop(box)
    img.paste((0, 0, 0, 0), box)
    size = (round((x1 - x0) * scale), round((y1 - y0) * scale))
    part = part.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")
    layer = Image.new("RGBA", img.size)
    layer.paste(part, ((x0 + x1 - size[0]) // 2, y1 - size[1] + 6))
    return Image.alpha_composite(layer, img)


def pawns(source, suffix, width, height, out_height, leaf):
    """四個角色用同一個畫布與比例、腳底對齊，放進遊戲時位置才會一致。leaf = 原圖裡嫩葉的範圍。"""
    rgb, alpha = cutout(Image.open(HERE / source))
    spans = split(alpha)
    assert len(spans) == len(SEATS), spans
    for seat, (x0, x1) in enumerate(spans):
        rows = np.where((alpha[:, x0:x1 + 1] > 0.5).any(1))[0]
        assert x1 - x0 < width - 4 and rows[-1] - rows[0] < height - 4, (seat, x1 - x0, rows[-1] - rows[0])
        left = (x0 + x1) // 2 - width // 2
        top = rows[-1] + 4 - height
        box = (left, top, left + width, top + height)
        colored = Image.fromarray(np.dstack([recolor(rgb, SEATS[seat]), alpha * 255]).round().astype("uint8"), "RGBA")
        mask = Image.new("L", colored.size, 0)
        mask.paste(colored.getchannel("A").crop((x0 - 4, 0, x1 + 5, colored.height)), (x0 - 4, 0))
        colored.putalpha(mask)
        if seat == 0:
            colored = grow(colored, leaf, 1.55)
        size = (round(width * out_height / height), out_height)
        colored.crop(box).convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA").save(OUT / f"pawn-{seat}{suffix}.webp", quality=88, method=6)


def wood():
    """裁掉原圖四周的邊框，整體亮度與色調校到封面棋盤的淺木色。"""
    img = Image.open(HERE / "wood.png").convert("RGB").crop((24, 24, 984, 984))
    a = np.asarray(img).astype(float)
    # 大範圍的明暗先壓平（原圖左右色差明顯），只留木紋線條，再加深一點線條
    base = np.asarray(img.filter(ImageFilter.GaussianBlur(60))).astype(float)
    grain = (a - base) * 1.25
    Image.fromarray(np.clip(np.array([240, 200, 138]) + grain + (base - base.mean((0, 1))) * 0.35, 0, 255).astype("uint8")).save(
        OUT / "wood.webp", quality=86, method=6)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    pawns("stand.png", "", 300, 440, 320, leaf=(190, 186, 250, 254))
    wood()
    for f in sorted(OUT.glob("*.webp")):
        print(f.name, Image.open(f).size, f"{f.stat().st_size / 1024:.1f}KB")
