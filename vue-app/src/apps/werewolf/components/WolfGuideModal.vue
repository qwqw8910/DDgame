<template>
    <GameGuideModal v-model="open" title="月夜村莊・規則" confirm-text="關閉">
        <div class="flex flex-col gap-3 leading-relaxed text-body">
            <p class="m-0">好人（平民 + 神職）要把所有狼人放逐；狼人要讓好人死到滿足勝利條件。每一輪由「夜晚 → 天亮 → 發言 → 投票」組成，<strong class="text-heading">由系統擔任法官</strong>。</p>
            <p class="m-0 font-semibold text-heading">夜晚順序：守衛 → 狼人 → 女巫 → 預言家</p>
            <ul class="m-0 flex list-disc flex-col gap-1 pl-5">
                <li v-for="k in ROLE_ORDER" :key="k"><strong class="text-heading">{{ ROLES[k].name }}</strong>：{{ ROLES[k].hint }}</li>
            </ul>
            <p class="m-0">同守同救（守衛與女巫解藥同時保護同一人）會讓他死亡；女巫只有第一晚可以自救。</p>
            <p class="m-0">白天：依序發言（語音在 Discord），然後公開投票。最高票者出局並留遺言；平票的人 PK 後再投一次，仍平票就沒有人出局。</p>
            <p class="m-0">勝負：狼人全滅 → 好人勝。屠邊：神職或平民任一方全滅 → 狼人勝；屠城：好人全滅 → 狼人勝。</p>
            <p class="m-0">入夜前有 3 秒倒數，請在這段時間把語音麥克風關掉。夜晚等待時可以「猜猜今晚誰會出局」，結算會公布最神算子。</p>
            <p class="m-0">點任何座位可以貼只有你看得到的標記（預言家、疑狼…），投票時一目了然。有人說完按「我說完了」會有交棒音效，輪到你時畫面邊緣會閃一下；也可以在 🔊 面板開啟「輪到我時通知」。</p>
            <p class="m-0">夜晚請關閉麥克風；出局的人請保持安靜。</p>
        </div>
    </GameGuideModal>
</template>

<script setup>
import GameGuideModal from '@/shared/components/GameGuideModal.vue'
import { ROLES, ROLE_ORDER } from '../data/constants.js'

const open = defineModel({ type: Boolean })
</script>
