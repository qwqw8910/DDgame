<!-- 封面圖：同一隻貓拆成九片，外圈每片都歪一點，一眼看出「接起來會走樣」 -->
<template>
    <svg viewBox="0 0 316 316" role="img" aria-label="一張拆成九格、接得歪歪的貓">
        <g v-for="t in TILES" :key="t.x + '-' + t.y" :transform="`rotate(${t.turn} ${t.x + 50} ${t.y + 50})`">
            <svg :x="t.x" :y="t.y" width="100" height="100" :viewBox="`${t.col * 100} ${t.row * 100} 100 100`">
                <rect width="300" height="300" fill="#fff" />
                <g :transform="t.shift" stroke="#17181c" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none">
                    <path d="M62 128L54 34l62 44q34-12 68 0l62-44-8 94q22 64-22 108-66 48-132 0-44-44-22-108z" :fill="t.fur" />
                    <path d="M118 142v14M182 142v14" stroke-width="15" />
                    <path d="M142 172h16l-8 10z" fill="#e63946" />
                    <path d="M150 182q-12 20-26 6M150 182q12 20 26 6" />
                    <path d="M92 176l-62-10M92 190l-60 14M208 176l62-10M208 190l60 14" />
                </g>
            </svg>
            <rect :x="t.x" :y="t.y" width="100" height="100" fill="none" stroke="#17181c" stroke-width="3" />
        </g>
    </svg>
</template>

<script setup>
// [列, 欄, 轉幾度, 毛色, 畫歪的方式]
const TILES = [
    [0, 0, -4, '#9bd770', 'translate(14 -10)'], [0, 1, 1, '#ff8a1f', 'translate(-14 12)'], [0, 2, 5, '#f59bb0', 'translate(-30 26) scale(1.06)'],
    [1, 0, 2, '#7cc8f5', 'translate(20 14)'], [1, 1, 0, '#ff8a1f', ''], [1, 2, -2, '#ffd23f', 'translate(-34 -20) scale(1.12)'],
    [2, 0, -5, '#ff8a1f', 'translate(-20 -40) scale(1.14)'], [2, 1, -1, '#c9ced8', 'translate(0 22)'], [2, 2, 4, '#7b4bc4', 'translate(8 -16)'],
].map(([row, col, turn, fur, shift]) => ({ row, col, turn, fur, shift, x: 4 + col * 104, y: 4 + row * 104 }))
</script>
