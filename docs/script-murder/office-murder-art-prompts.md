# 《辦公室謀殺案》地圖出圖提示詞（gpt-image-2）

> 用途：重畫現場平面圖＋樓層圖，給線上搜證用。
> 輸出位置：`vue-app/src/apps/script-murder/assets/office-murder/`（暫定，之後依 STRUCTURE.md 調整）。

## 0. 做法：圖只畫「底圖」，文字與熱點用程式疊

- 圖像模型畫**中文字**常常變成亂碼，畫**精確格局**也容易歪。所以：
  - 圖片：**不放任何文字**，只畫俯視的空間與家具。
  - 房間名稱、可搜證的熱點（點了會翻線索）、樓層切換：之後用 Vue＋SVG 疊在圖上。
- 每張圖都要「乾淨版」：沒有屍體。屍體用**粉筆輪廓**，避免太血腥（全年齡）。
- 比例：**16:9 橫向**（1536×864 或模型支援的最接近尺寸），手機橫看、桌機都好排。

## 1. 共用前綴（每一張都貼在最前面）

```
Top-down orthographic floor plan illustration of a modern Taiwanese office building
interior, viewed straight from above, clean flat vector style with soft shading,
muted noir mystery palette: desaturated navy (#1E2A3A), slate grey (#4B5563),
warm paper beige (#EDE6D6), with small accents of muted brick red (#9B3B3B),
dark ink outlines, subtle paper texture, evening light.
Walls drawn as thick dark lines, doors drawn as gaps with a quarter-circle swing arc.
No text, no letters, no numbers, no labels, no signage, no watermark, no people.
16:9 landscape.
```

## 2. 各張提示詞（接在共用前綴之後）

### map-3f-office.png　3F 採購部辦公室（命案現場，最重要）

依原劇本平面圖重畫，格局要照這個擺：

```
Layout from left to right:
LEFT ROOM (the purchasing office, about 65% of the width): windows with closed
curtains along the top wall and along the left wall. In the upper-left corner, two
office desks placed side by side vertically against the left wall (upper desk is a
colleague's desk, lower desk is the manager's desk with a desk lamp, a phone and a
small broken stone ornament in pieces). In front of the lower desk, two office chairs,
one knocked over. A white chalk body outline on the floor next to the desks, a dark
red dried stain beside it (subtle, not gory). A tall filing cabinet in the middle of
the room near the right wall, with a brown kraft paper envelope on top. Another tall
filing cabinet against the lower-left wall. Many scattered file folders and papers
across the floor. The room lights are off: the room is darker than the corridor.
RIGHT SIDE: the right wall of the office has two doors, one near the top (back door)
and one near the bottom (front door), both opening onto a stairwell area. The
stairwell has two parallel staircases side by side (one going down, one going up),
drawn as stair steps. To the far right, a long vertical corridor with light grey floor
tiles, brighter lighting.
```

### map-2f.png　2F（檔案室、會議室、廁所）

```
Layout: a central corridor running horizontally with the same stairwell on the right
side (two parallel staircases). Above the corridor on the left: an archive room packed
with tall metal shelving full of binders, a small table with a first-aid kit on it.
Above the corridor on the right: a meeting room with a long conference table and
about ten chairs, a projector screen. Below the corridor on the left: a restroom with
sinks and a towel rack, one damp towel hanging. Below the corridor on the right:
a small pantry. Evening, lights on in the meeting room only.
```

### map-1f.png　1F（大廳、更衣室、員工餐廳）

```
Layout: the main entrance with glass doors at the bottom center, a reception counter
and a waiting area with sofas in the lobby. The same stairwell on the right side
(two parallel staircases) starting from the lobby. On the left: a staff locker room
with rows of metal lockers and a bench. On the upper side: a staff canteen with
several round tables and a serving counter. Evening, warm lobby lighting.
```

### cover-office-murder.png　劇本封面（選用）

```
(Do not use the floor plan prefix for this one.)
Moody cinematic illustration of a dark office at dusk, seen from the doorway: an empty
office chair turned away, a desk lamp switched off, papers scattered on the floor,
a brown kraft paper envelope on a filing cabinet, a broken stone ornament on the desk,
city lights through the half-closed blinds. Muted navy and brick red palette, flat
vector with soft grain. No people, no blood, no text, no letters, no watermark.
16:9 landscape.
```

## 3. 收圖檢查

- [ ] 圖上沒有任何文字或亂碼字。
- [ ] 3F 的格局：兩張桌子在左上、文件櫃在中間靠右、兩扇門在右牆上下、樓梯兩道並排、走廊在最右。
- [ ] 沒有人物、沒有寫實血跡（只有粉筆輪廓＋淡淡的污漬）。
- [ ] 三張樓層圖的樓梯位置一致（都在右側），切換樓層時才對得起來。

## 4. 出圖進度

| 檔案 | 狀態 | 備註 |
|---|---|---|
| `docs/assets/script-murder/office-murder/map-3f-office.png` | ✅ 2026-12-23 完成 | 格局正確、無文字。桌燈是亮的：已確認沿用，視為「天花板燈關、桌燈開」 |
| `docs/assets/script-murder/office-murder/map-2f.png` | ✅ 2026-12-23 完成 | 樓梯是上下兩段而非左右並排，但都在右側，可用 |
| `docs/assets/script-murder/office-murder/map-1f.png` | ✅ 2026-12-23 完成 | 大廳、更衣室、餐廳正確；樓梯左右並排在右側 |
| `docs/assets/script-murder/office-murder/cover-office-murder.png` | ✅ 2026-12-23 完成 | 碎擺件、牛皮紙袋、散落文件都有，無文字 |
