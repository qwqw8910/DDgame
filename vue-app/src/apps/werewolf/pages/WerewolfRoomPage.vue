<template>
    <div class="relative isolate flex h-[100dvh] w-full flex-col overflow-hidden font-text text-ink transition-colors duration-700 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
        :class="isNight ? 'bg-[#070b14]' : 'bg-canvas'">
        <!-- 日夜背景：低不透明度鋪底，不影響文字對比（素材登記在 data/assets.js） -->
        <img v-if="bgSrc" :src="bgSrc" alt="" draggable="false" aria-hidden="true"
            class="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-20 transition-opacity duration-700" />
        <ConnectionBanner :connected="roomState.connected" :active="roomState.inRoom" />

        <RoomHeader title="月夜村莊" :room-id="roomState.roomId" :progress="headerProgress"
            @leave="goHome" @invite="handleCopyLink">
            <template #actions="{ btnClass }">
                <WolfSoundPanel :btn-class="btnClass" />
                <button type="button" :class="btnClass" aria-label="規則說明" title="規則說明" @click="showGuide = true">
                    <RoomIcon name="book" />
                </button>
            </template>
            <template #players="{ btnClass }">
                <RoomPlayerPanel :players="roomState.players" :my-id="roomState.myPlayerId"
                    :host-id="roomState.room?.host_player_id" :is-host="roomState.isHost" :trigger-class="btnClass"
                    @kick="id => kickPlayer(id)" @transfer-host="id => transferHost(id)" />
            </template>
        </RoomHeader>

        <!-- 日夜交替的眼皮轉場 -->
        <WolfEyelids :play-key="lidKey" :text="lidText" />

        <!-- 規則說明 -->
        <GameGuideModal v-model="showGuide" title="月夜村莊・規則" confirm-text="關閉">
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

        <!-- 載入中 -->
        <div v-if="state.loading" class="fullscreen-overlay fullscreen-overlay--blur">
            <div class="mb-3"><WwIcon id="night" :size="48" /></div>
            <span class="spinner mb-3.5"></span>
            <p class="text-body text-base">{{ state.loadingText || '連線中…' }}</p>
        </div>

        <!-- 被踢出 / 無法加入 -->
        <RoomBlocked v-else-if="state.kicked || (state.error && !roomState.room && !nicknameTaken)" :kicked="!!state.kicked"
            :message="state.kicked || state.error" @back="goLobby" />

        <!-- 暱稱遮罩 -->
        <RoomNicknameGate v-else-if="showNicknameOverlay || nicknameTaken" :server-error="nicknameTaken ? state.error : ''"
            title="月夜村莊" :room-id="(route.query.id || '').toUpperCase()"
            hint="請使用和 Discord 相同的暱稱，大家才認得出你。" @submit="joinWithNickname" />

        <main v-else-if="roomState.room && view" class="flex min-h-0 w-full flex-1 flex-col gap-2"
            :class="phase === 'lobby' ? 'mx-auto max-w-3xl overflow-y-auto p-3' : 'overflow-hidden p-2 sm:p-3'">

            <RoomSpectatorBar v-if="roomState.isSpectator && phase !== 'lobby'" class="shrink-0"
                message="你正在觀戰：只看得到公開資訊，不能行動。"
                :can-join="roomState.spectatorCanJoin" @join="upgradeFromSpectator" />

            <!-- ═════════════ 大廳 ═════════════ -->
            <RoomLobby v-if="phase === 'lobby'" class="flex-1" :room-id="roomState.roomId" :players="roomState.players"
                :my-id="myId" :host-id="roomState.room.host_player_id" :is-host="roomState.isHost"
                :min-players="1" :max-players="roomState.room.max_players" start-label="開始遊戲" :start-blocker="startBlocker"
                :can-join="roomState.isSpectator && roomState.spectatorCanJoin"
                :players-count="`${totalPlayers} 人${view.bots.length ? `（含 ${view.bots.length} 個機器人）` : ''}`"
                @invite="handleCopyLink" @start="startGame" @join="upgradeFromSpectator">
                <template #settings>
                    <div class="flex flex-col gap-4">
                        <p class="m-0 text-base text-ink-muted">
                            板子：{{ boardText }}
                        </p>
                        <label class="flex flex-col gap-1 text-base text-ink">
                            勝負模式
                            <select :class="selectClass" :disabled="!roomState.isHost" :value="view.settings.winMode"
                                @change="setSettings({ winMode: $event.target.value })">
                                <option v-for="(label, k) in WIN_MODE_LABELS" :key="k" :value="k">{{ label }}</option>
                            </select>
                        </label>
                        <label class="flex flex-col gap-1 text-base text-ink">
                            每人發言時間
                            <select :class="selectClass" :disabled="!roomState.isHost" :value="view.settings.speakSeconds"
                                @change="setSettings({ speakSeconds: Number($event.target.value) })">
                                <option v-for="s in SPEAK_CHOICES" :key="s" :value="s">{{ s }} 秒</option>
                            </select>
                        </label>
                        <label class="flex flex-col gap-1 text-base text-ink">
                            夜晚每一步時間（狼人那一步多 10 秒）
                            <select :class="selectClass" :disabled="!roomState.isHost" :value="view.settings.nightStepSeconds"
                                @change="setSettings({ nightStepSeconds: Number($event.target.value) })">
                                <option v-for="s in NIGHT_STEP_CHOICES" :key="s" :value="s">{{ s }} 秒</option>
                            </select>
                        </label>
                        <label class="flex min-h-11 items-center gap-3 text-base text-ink">
                            <input type="checkbox" class="size-5 cursor-pointer accent-[var(--color-brand)]" :disabled="!roomState.isHost"
                                :checked="view.settings.deadSeeAll" @change="setSettings({ deadSeeAll: $event.target.checked })" />
                            出局的人可以看到所有人的身份
                        </label>
                        <p class="m-0 text-base text-ink-faint">夜晚每一步的時間是固定的（有人行動完也要等），這樣沒人能從節奏猜出誰有能力。</p>

                        <div v-if="view.devBots && roomState.isHost" class="flex flex-wrap items-center gap-2">
                            <span class="text-base text-ink-muted">測試用機器人補滿：</span>
                            <button v-for="n in BOARD_SIZES" :key="n" type="button" :class="ghostBtnClass" @click="setBots(n)">{{ n }} 人</button>
                            <button type="button" :class="ghostBtnClass" @click="setBots(0)">移除</button>
                        </div>
                    </div>
                </template>
            </RoomLobby>

            <!-- ═════════════ 牌局進行中 / 結算 ═════════════ -->
            <template v-else>
                <!-- 狀態列 -->
                <div class="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-tile bg-raised px-3 py-2 shadow-(--shadow-tile)" aria-live="polite">
                    <div class="flex min-w-0 items-center gap-2">
                        <WwIcon :id="isNight ? 'night' : 'day'" :size="28" />
                        <div class="flex min-w-0 flex-col">
                            <span class="truncate text-lg font-bold leading-tight">{{ statusLabel }}</span>
                            <span class="truncate text-base leading-tight text-ink-muted">{{ statusHint }}</span>
                        </div>
                    </div>
                    <div class="flex items-center gap-3">
                        <span class="text-base text-ink-muted">存活 {{ aliveCount }} / {{ view.seats.length }}</span>
                        <span v-if="view.endsAt && remaining >= 0" role="timer"
                            :class="['font-mono text-2xl font-bold tabular-nums', remaining <= 5 ? 'text-ruby animate-timer-pulse' : 'text-ink']">
                            {{ formatSeconds(remaining) }}
                        </span>
                    </div>
                </div>

                <!-- 盤面（左／上）+ 我的操作區（右／下）：整塊固定在視窗內，不捲動 -->
                <div class="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,46%)] gap-2 side:grid-cols-[minmax(0,1fr)_clamp(300px,32vw,400px)] side:grid-rows-1">

                    <!-- 座位盤面 -->
                    <section aria-label="座位盤面" class="relative min-h-0 min-w-0">
                        <div class="grid h-full w-full gap-[clamp(4px,1vw,10px)] transition-opacity duration-700"
                            :class="isNight && !pick ? 'opacity-60' : ''" :style="boardStyle">
                            <WolfSeat v-for="s in view.seats" :key="s.id" :seat="s" :is-me="s.id === myId"
                                :mate="mateIds.includes(s.id)" :avatar-index="s.seatNo - 1"
                                :speaking="isSpeaker(s.id)" :voted="votedIds.includes(s.id)"
                                :selectable="!!pick && pick.ok(s.id)" :selected="chosenId === s.id"
                                :count="seatCount(s.id)" :check="checkOf(s.id)" :tags="tags[s.id] ?? []" @click="onSeatClick(s)" />
                        </div>

                        <!-- 入夜前緩衝倒數：請大家把語音麥克風關掉（全員同步） -->
                        <Transition name="phase-fade">
                            <div v-if="inPrelude" class="pointer-events-none absolute inset-0 z-10 grid place-items-center p-3" role="status">
                                <div class="flex max-w-[90%] flex-col items-center gap-1 rounded-tile bg-black/80 px-6 py-4 text-center text-white shadow-lg backdrop-blur-sm">
                                    <WwIcon id="mute" :size="40" />
                                    <p class="m-0 text-2xl font-bold">請準備關閉麥克風</p>
                                    <p class="m-0 font-mono text-5xl font-bold tabular-nums">{{ Math.max(1, remaining) }}</p>
                                </div>
                            </div>
                        </Transition>

                        <!-- 公告：天亮 / 放逐結果 -->
                        <Transition name="phase-fade">
                            <div v-if="announce" class="pointer-events-none absolute inset-0 grid place-items-center p-3">
                                <div class="max-w-[90%] rounded-tile bg-black/80 px-5 py-4 text-center text-white shadow-lg backdrop-blur-sm">
                                    <p class="m-0 text-2xl font-bold">{{ announce.title }}</p>
                                    <p v-if="announce.body" class="m-0 mt-1 text-lg">{{ announce.body }}</p>
                                </div>
                            </div>
                        </Transition>
                    </section>

                    <!-- 我的操作區：內容多時僅此區內部捲動 -->
                    <aside aria-label="我的操作區" class="flex min-h-0 min-w-0 flex-col gap-2 overflow-y-auto overscroll-contain">
                        <!-- 結算橫幅 -->
                        <div v-if="phase === 'finished' && view.result" role="status"
                            class="animate-pop-in shrink-0 overflow-hidden rounded-tile bg-raised p-4 text-center shadow-(--shadow-tile)"
                            :class="view.result.winner === 'good' ? 'border-t-4 border-success' : 'border-t-4 border-ruby'">
                            <img v-if="winBanner" :src="winBanner" alt="" draggable="false"
                                class="-mx-4 -mt-4 mb-3 block aspect-[3/1] w-[calc(100%+2rem)] max-w-none object-cover" />
                            <div v-else class="mb-1 text-5xl leading-none" aria-hidden="true">{{ view.result.winner === 'good' ? '🌅' : '🌕' }}</div>
                            <h2 class="m-0 font-display text-2xl font-normal">{{ TEAM_NAMES[view.result.winner] }}獲勝</h2>
                            <p class="m-0 mt-1 text-base text-ink-muted">{{ REASON_LABELS[view.result.reason] }}</p>
                            <p v-if="me" class="m-0 mt-2 text-lg font-semibold" :class="iWon ? 'text-success-text' : 'text-ruby'">
                                {{ iWon ? '你贏了 +1 勝場' : '這局你輸了' }}
                            </p>
                            <div class="mt-3 flex flex-wrap justify-center gap-2">
                                <button type="button" :class="primaryBtnClass" @click="showReplay = true">真相回放</button>
                                <button v-if="roomState.isHost" type="button" :class="ghostBtnClass" @click="playAgain">再來一局</button>
                            </div>
                            <p v-if="!roomState.isHost" class="m-0 mt-2 text-base text-ink-faint">等房主按「再來一局」…</p>
                        </div>

                        <!-- 我的身份 -->
                        <div v-if="me" class="flex shrink-0 items-center gap-3 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
                            <div class="w-24 shrink-0"><RoleCard :role="me.role" peekable /></div>
                            <div class="min-w-0 text-base">
                                <p class="m-0 font-semibold">{{ me.seatNo }} 號・{{ me.alive ? '存活' : '已出局' }}</p>
                                <p class="m-0 text-ink-muted">按住左邊的牌翻開身份，放開就蓋回去。</p>
                                <button type="button" :class="[ghostBtnClass, 'mt-2']" @click="showMission = true">我要怎麼玩？</button>
                                <p v-if="me.wolfMates.length" class="m-0 mt-1 text-ink-muted">
                                    同伴：<span class="text-ink">{{ me.wolfMates.map(seatLabel).join('、') }}</span>
                                </p>
                            </div>
                        </div>
                        <div v-else class="shrink-0 rounded-tile bg-raised p-3 text-base text-ink-muted shadow-(--shadow-tile)">
                            你正在觀戰，看不到任何人的身份。
                        </div>

                        <!-- 預言家紀錄 -->
                        <div v-if="me?.seerLog?.length" class="shrink-0 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
                            <p class="m-0 mb-1 text-base font-semibold">查驗紀錄</p>
                            <ul class="m-0 flex list-none flex-col gap-0.5 p-0 text-base">
                                <li v-for="r in me.seerLog" :key="r.round">
                                    第 {{ r.round }} 夜：{{ seatLabel(r.targetId) }}
                                    <b :class="r.isWolf ? 'text-ruby' : 'text-success-text'">{{ r.isWolf ? '是狼人' : '是好人' }}</b>
                                </li>
                            </ul>
                        </div>

                        <!-- 快速陣營標記：點座位後出現，只有自己看得到，不送伺服器 -->
                        <div v-if="focusSeat" class="shrink-0 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
                            <div class="mb-2 flex items-center justify-between gap-2">
                                <p class="m-0 min-w-0 truncate text-base font-semibold">🏷️ 標記 {{ seatLabel(focusSeat.id) }}</p>
                                <button type="button" :class="ghostBtnClass" @click="focusId = null">收起</button>
                            </div>
                            <div class="flex flex-wrap gap-2" role="group" aria-label="快速陣營標記">
                                <button v-for="t in TAGS" :key="t.id" type="button" :aria-pressed="(tags[focusSeat.id] ?? []).includes(t.id)"
                                    :title="t.label"
                                    class="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-full border-0 px-3 text-base transition-[background-color,scale] duration-150 active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                                    :class="(tags[focusSeat.id] ?? []).includes(t.id) ? 'bg-brand text-on-brand' : 'bg-fill text-ink hover:bg-hairline'"
                                    @click="toggleTag(focusSeat.id, t.id)">
                                    <span aria-hidden="true">{{ t.emoji }}</span>{{ t.label }}
                                </button>
                            </div>
                            <p class="m-0 mt-2 text-base text-ink-faint">只有你看得到，每個座位最多 2 張；再點一次取消。</p>
                        </div>

                        <!-- 各階段操作 -->
                        <div ref="actionCardEl" class="flex shrink-0 flex-col gap-3 rounded-tile bg-raised p-3 shadow-(--shadow-tile)">
                            <!-- 發牌 -->
                            <template v-if="phase === 'dealing'">
                                <p class="m-0 text-lg font-semibold">{{ me ? '看一下你的身份' : '發牌中' }}</p>
                                <template v-if="me">
                                    <p class="m-0 text-base text-ink-muted">第一次玩？打開任務卡，看你是誰、要做什麼。不要讓別人看到。</p>
                                    <button type="button" :class="primaryBtnClass" @click="showMission = true">打開我的任務卡</button>
                                </template>
                                <p v-else class="m-0 text-base text-ink-muted">玩家正在看自己的身份，請稍等。</p>
                                <!-- 搗亂者：指定對象 + 台詞（整局有效） -->
                                <template v-if="me?.role === 'prankster' && !me.confirmed">
                                    <p class="m-0 text-base font-semibold"><WwIcon kind="role" id="prankster" :size="22" /> 指定一個人，他發言時必須說這句話</p>
                                    <p class="m-0 text-base text-ink-muted">先在左邊點一個座位，再寫下台詞。整局有效，你死了才會消失。對方不會知道是誰指定的。</p>
                                    <input v-model="prankText" type="text" :maxlength="PRANK_TEXT_MAX" placeholder="例如：我昨晚睡得很好" aria-label="要對方說的話"
                                        :class="inputClass" />
                                    <button type="button" :class="primaryBtnClass" :disabled="!picked || !prankText.trim()"
                                        @click="setPrank(picked, prankText.trim())">
                                        {{ picked ? `指定 ${seatLabel(picked)}，我知道了` : '先選一個座位' }}
                                    </button>
                                    <p class="m-0 text-base text-ink-faint">時間到沒寫的話，系統會隨機幫你選人和台詞。</p>
                                </template>
                                <button v-else-if="me" type="button" :class="[ghostBtnClass, 'w-full']" :disabled="me.confirmed" @click="confirmRole">
                                    {{ me.confirmed ? '已確認，等其他人…' : '我知道了' }}
                                </button>
                                <p v-if="me?.prank" class="m-0 text-base text-success-text">已指定 {{ seatLabel(me.prank.targetId) }}：「{{ me.prank.text }}」</p>
                            </template>

                            <!-- 夜晚 -->
                            <template v-else-if="phase === 'night'">
                                <!-- 夜晚進度：所有人看到一樣的回合順序與目前位置 -->
                                <!-- 手機直式輪到自己行動時收起，讓行動按鈕留在畫面內（狀態列仍顯示目前回合） -->
                                <div v-if="view.night" class="flex-col gap-2 border-b border-hairline pb-3" :class="actingNow ? 'hidden side:flex' : 'flex'">
                                    <ol class="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="今晚的回合順序">
                                        <li v-for="(k, i) in view.night.steps" :key="k" :aria-current="!inPrelude && i === view.night.stepNo - 1 ? 'step' : undefined"
                                            class="rounded-full px-3 py-1 text-base"
                                            :class="!inPrelude && i === view.night.stepNo - 1 ? 'bg-brand font-semibold text-on-brand' : !inPrelude && i < view.night.stepNo - 1 ? 'text-ink-faint' : 'bg-fill text-ink'">
                                            <span v-if="!inPrelude && i < view.night.stepNo - 1" aria-label="已結束">✓ </span>
                                            <span v-else-if="!inPrelude && i === view.night.stepNo - 1" aria-hidden="true">▶ </span>{{ NIGHT_STEPS[k].name }}
                                        </li>
                                    </ol>
                                    <p class="m-0 text-base" role="status">{{ nightStepText }}</p>
                                </div>

                                <template v-if="me?.prompt && me.alive && !inPrelude">
                                    <!-- 守衛 -->
                                    <template v-if="me.prompt.step === 'guard'">
                                        <p class="m-0 text-lg font-semibold"><WwIcon id="guard" :size="22" /> 今晚要守護誰？</p>
                                        <p class="m-0 text-base text-ink-muted">在左邊點一個座位{{ me.prompt.forbiddenId ? `（不能連續守 ${seatLabel(me.prompt.forbiddenId)}）` : '' }}。</p>
                                        <template v-if="!me.prompt.done">
                                            <button type="button" :class="primaryBtnClass" :disabled="!picked"
                                                @click="nightAct({ target: picked })">{{ picked ? `守護 ${seatLabel(picked)}` : '先選一個座位' }}</button>
                                            <button type="button" :class="ghostBtnClass" @click="nightAct({ skip: true })">今晚不守</button>
                                        </template>
                                    </template>

                                    <!-- 狼人 -->
                                    <template v-else-if="me.prompt.step === 'wolves'">
                                        <p class="m-0 text-lg font-semibold"><WwIcon id="wolfAttack" :size="22" /> 今晚要刀誰？</p>
                                        <p class="m-0 text-base text-ink-muted">點座位提名，點同一個再按一次可取消。多數決，平票隨機。可以空刀、也可以刀自己人。</p>
                                        <p class="m-0 text-base">
                                            提名：<span class="text-ink-muted">{{ marksText }}</span>
                                        </p>
                                    </template>

                                    <!-- 女巫 -->
                                    <template v-else-if="me.prompt.step === 'witch'">
                                        <p class="m-0 text-lg font-semibold"><WwIcon id="antidote" :size="22" /> 女巫行動</p>
                                        <p class="m-0 text-base">
                                            {{ me.prompt.attackedId ? `今晚被襲擊的是 ${seatLabel(me.prompt.attackedId)}` : '今晚平安，沒有人被襲擊' }}
                                        </p>
                                        <template v-if="!me.prompt.done">
                                            <button type="button" :class="primaryBtnClass" :disabled="!canSave"
                                                @click="nightAct({ save: true })">
                                                {{ me.witch.antidote ? (canSave ? '使用解藥救他' : '無法使用解藥') : '解藥已用完' }}
                                            </button>
                                            <button type="button" :class="witchPoisonMode ? primaryBtnClass : ghostBtnClass" :disabled="!me.witch.poison"
                                                @click="togglePoison">
                                                {{ me.witch.poison ? (witchPoisonMode ? '取消下毒' : '使用毒藥…') : '毒藥已用完' }}
                                            </button>
                                            <button v-if="witchPoisonMode" type="button" :class="primaryBtnClass" :disabled="!picked"
                                                @click="nightAct({ poison: picked })">{{ picked ? `毒殺 ${seatLabel(picked)}` : '在左邊選一個座位' }}</button>
                                            <button type="button" :class="ghostBtnClass" @click="nightAct({ skip: true })">這晚不用藥</button>
                                        </template>
                                    </template>

                                    <!-- 預言家 -->
                                    <template v-else-if="me.prompt.step === 'seer'">
                                        <p class="m-0 text-lg font-semibold"><WwIcon id="seerCheck" :size="22" /> 今晚要查驗誰？</p>
                                        <template v-if="!me.prompt.done">
                                            <button type="button" :class="primaryBtnClass" :disabled="!picked"
                                                @click="nightAct({ target: picked })">{{ picked ? `查驗 ${seatLabel(picked)}` : '先選一個座位' }}</button>
                                            <button type="button" :class="ghostBtnClass" @click="nightAct({ skip: true })">今晚不查</button>
                                        </template>
                                        <p v-else-if="latestSeer" class="m-0 text-lg">
                                            {{ seatLabel(latestSeer.targetId) }}：<b :class="latestSeer.isWolf ? 'text-ruby' : 'text-success-text'">{{ latestSeer.isWolf ? '狼人' : '好人' }}</b>
                                        </p>
                                    </template>

                                    <p v-if="me.prompt.done" class="m-0 text-base text-success-text">已完成，請等這一步結束（每一步時間固定）。</p>
                                </template>
                                <template v-else>
                                    <p class="m-0 text-lg font-semibold"><WwIcon id="mute" :size="22" /> 天黑請閉眼</p>
                                    <p class="m-0 text-base text-ink-muted">請在 Discord 關閉麥克風，等天亮。</p>
                                </template>

                                <!-- 夜間預測小遊戲：所有人（含死者、沒有技能的人、有技能的人）看到一模一樣的面板，只是好玩，不影響遊戲 -->
                                <div v-if="me" class="flex flex-col gap-2 border-t border-hairline pt-3">
                                    <p class="m-0 text-base font-semibold">🔮 猜猜今晚誰會出局 <span class="font-normal text-ink-faint">（只是好玩，不影響遊戲）</span></p>
                                    <div class="flex flex-wrap gap-2" role="group" aria-label="預測今晚出局的人">
                                        <button v-for="s in aliveSeatList" :key="s.id" type="button" :aria-pressed="me.guess === s.id"
                                            :aria-label="`預測 ${seatLabel(s.id)}`"
                                            class="inline-flex size-11 cursor-pointer items-center justify-center rounded-full border-0 text-base font-bold tabular-nums transition-[background-color,scale] duration-150 active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none"
                                            :class="me.guess === s.id ? 'bg-brand text-on-brand' : 'bg-fill text-ink hover:bg-hairline'"
                                            @click="guessSeat(s.id)">{{ s.seatNo }}</button>
                                    </div>
                                    <p class="m-0 text-base text-ink-muted">
                                        {{ me.guess ? `你猜：${seatLabel(me.guess)}（再點一次取消）` : '點號碼猜一個，也可以不猜。' }}
                                        <span v-if="me.guessStats.total" class="text-ink-faint">　累計猜中 {{ me.guessStats.hits }} / {{ me.guessStats.total }} 夜</span>
                                    </p>
                                </div>

                                <!-- 狼人夜間頻道：整個夜晚都在，不因輪到誰而變化 -->
                                <div v-if="me?.role === 'wolf' && me.alive" class="flex flex-col gap-2 border-t border-hairline pt-3">
                                    <p class="m-0 text-base font-semibold">狼人頻道（只有狼人看得到）</p>
                                    <ul ref="wolfChatEl" class="m-0 flex max-h-32 list-none flex-col gap-1 overflow-y-auto p-0 text-base">
                                        <li v-for="m in me.wolfChat ?? []" :key="m.id" class="break-words">
                                            <span class="text-ink-muted">{{ seatLabel(m.from) }}：</span>{{ m.text }}
                                        </li>
                                        <li v-if="!(me.wolfChat ?? []).length" class="text-ink-faint">還沒有訊息</li>
                                    </ul>
                                    <form class="flex gap-2" @submit.prevent="sendWolfChat">
                                        <input v-model="chatText" type="text" maxlength="200" placeholder="跟同伴說…" aria-label="狼人頻道訊息"
                                            :class="inputClass" />
                                        <button type="submit" :class="ghostBtnClass">送出</button>
                                    </form>
                                </div>
                            </template>

                            <!-- 天亮 -->
                            <template v-else-if="phase === 'dawn'">
                                <p class="m-0 text-lg font-semibold"><WwIcon id="day" :size="22" /> 天亮了</p>
                                <p class="m-0 text-base text-ink-muted">{{ dawnText }}</p>
                                <p v-if="guessResult" class="m-0 text-base" :class="guessResult.hit ? 'text-success-text' : 'text-ink-muted'">
                                    🔮 {{ guessResult.hit ? '你猜中了！' : '這次沒猜中。' }}（你猜 {{ seatLabel(guessResult.targetId) }}）
                                </p>
                            </template>

                            <!-- 遺言 -->
                            <template v-else-if="phase === 'lastwords'">
                                <p class="m-0 text-lg font-semibold"><WwIcon id="lastwords" :size="22" /> {{ seatLabel(view.actorId) }} 的遺言</p>
                                <template v-if="view.actorId === myId">
                                    <p class="m-0 text-base text-ink-muted">請在 Discord 留下遺言，說完按下面的按鈕。</p>
                                    <button type="button" :class="primaryBtnClass" @click="endLastWords">遺言說完了</button>
                                </template>
                                <p v-else class="m-0 text-base text-ink-muted">請安靜聆聽。</p>
                            </template>

                            <!-- 獵人 -->
                            <template v-else-if="phase === 'hunter'">
                                <p class="m-0 text-lg font-semibold"><WwIcon id="hunterShot" :size="22" /> {{ seatLabel(view.actorId) }} 要開槍</p>
                                <template v-if="view.actorId === myId">
                                    <p class="m-0 text-base text-ink-muted">在左邊選一個座位帶走，或放棄開槍。</p>
                                    <button type="button" :class="primaryBtnClass" :disabled="!picked" @click="hunterShoot(picked)">
                                        {{ picked ? `帶走 ${seatLabel(picked)}` : '先選一個座位' }}
                                    </button>
                                    <button type="button" :class="ghostBtnClass" @click="hunterShoot(null)">放棄開槍</button>
                                </template>
                                <p v-else class="m-0 text-base text-ink-muted">等待獵人決定…</p>
                            </template>

                            <!-- 發言 / PK -->
                            <template v-else-if="phase === 'speak' || phase === 'pk'">
                                <p v-if="me?.mission" :key="view.speak.currentId" class="animate-pop-in m-0 rounded-inset border border-brand px-3 py-2 text-base"
                                    :class="view.speak.currentId === myId ? 'bg-brand/15 font-semibold' : 'text-ink-muted'">
                                    {{ view.speak.currentId === myId ? '輪到你了，請自然地說出：' : '你的發言任務：' }}「{{ me.mission.text }}」
                                </p>
                                <p class="m-0 text-lg font-semibold"><WwIcon id="speaking" :size="22" /> {{ phase === 'pk' ? 'PK 發言' : '輪流發言' }}</p>
                                <p class="m-0 text-base">
                                    輪到 <b>{{ seatLabel(view.speak.currentId) }}</b>
                                    <span class="text-ink-muted">（第 {{ view.speak.idx + 1 }} / {{ view.speak.order.length }} 位）</span>
                                </p>
                                <button v-if="view.speak.currentId === myId" type="button" :class="primaryBtnClass" @click="endSpeech">我說完了</button>
                                <p v-else class="m-0 text-base text-ink-muted">用 Discord 語音聽他說，之後輪到你。</p>
                            </template>

                            <!-- 投票 -->
                            <template v-else-if="phase === 'vote'">
                                <p class="m-0 text-lg font-semibold"><WwIcon id="vote" :size="22" /> {{ view.vote.round === 2 ? 'PK 投票' : '投票放逐' }}</p>
                                <template v-if="canVote">
                                    <p class="m-0 text-base text-ink-muted">在左邊點座位，再按確認（可以改票，全員投完才開票）。</p>
                                    <p v-if="me.myVote" class="m-0 text-base">你目前投：<b>{{ me.myVote === 'abstain' ? '棄票' : seatLabel(me.myVote) }}</b></p>
                                    <button type="button" :class="primaryBtnClass" :disabled="!picked" @click="vote(picked)">
                                        {{ picked ? `投給 ${seatLabel(picked)}` : '先選一個座位' }}
                                    </button>
                                    <button type="button" :class="ghostBtnClass" @click="vote('abstain')">棄票</button>
                                </template>
                                <p v-else class="m-0 text-base text-ink-muted">
                                    {{ me?.alive ? 'PK 的人不能投票，等其他人投完。' : '你已出局，只能旁觀。' }}
                                </p>
                                <p class="m-0 text-base text-ink-muted">已投 {{ votedIds.length }} / {{ view.vote.voterIds.length }}</p>
                            </template>

                            <!-- 放逐結果 -->
                            <template v-else-if="phase === 'exile' && view.lastVote">
                                <p class="m-0 text-lg font-semibold"><WwIcon id="ballot" :size="22" /> 票型</p>
                                <ul class="m-0 flex list-none flex-col gap-0.5 p-0 text-base">
                                    <li v-for="(t, voter) in view.lastVote.votes" :key="voter">
                                        {{ seatLabel(voter) }} → <b>{{ t === 'abstain' ? '棄票' : seatLabel(t) }}</b>
                                    </li>
                                </ul>
                            </template>

                            <!-- 結算 -->
                            <template v-else-if="phase === 'finished'">
                                <p class="m-0 text-base text-ink-muted">身份已全部公開，點「真相回放」看整局經過。</p>
                            </template>
                        </div>

                        <!-- 搗亂者：對方發言時表態，全場會看到公告 -->
                        <div v-if="me?.prank && phase !== 'dealing' && phase !== 'finished'"
                            class="flex shrink-0 flex-col gap-2 rounded-tile bg-raised p-3 shadow-(--shadow-tile)"
                            :class="prankTargetSpeaking ? 'ring-2 ring-brand' : ''">
                            <p class="m-0 text-base font-semibold"><WwIcon kind="role" id="prankster" :size="22" /> {{ seatLabel(me.prank.targetId) }} 要說：「{{ me.prank.text }}」</p>
                            <p class="m-0 text-base text-ink-muted">
                                {{ prankHint }}
                                已表態：滿意 {{ me.prank.happy }} 次、不滿意 {{ me.prank.unhappy }} 次。
                            </p>
                            <div class="flex gap-2">
                                <button type="button" :class="[primaryBtnClass, 'flex-1']" :disabled="!canVerdict" @click="prankVerdict('happy')">😊 滿意</button>
                                <button type="button" :class="[ghostBtnClass, 'flex-1']" :disabled="!canVerdict" @click="prankVerdict('unhappy')">😈 不滿意</button>
                            </div>
                        </div>

                        <p v-if="!focusSeat && phase !== 'finished'" class="m-0 shrink-0 px-1 text-base text-ink-faint">🏷️ 點任何座位，可以貼只有你看得到的標記（預言家、疑狼…）。</p>

                        <p v-if="me && !me.alive && phase !== 'finished'" class="m-0 shrink-0 rounded-tile bg-raised p-3 text-base text-ink-muted shadow-(--shadow-tile)">
                            你已出局。請保持安靜，不要在語音裡透露任何資訊。
                        </p>
                    </aside>
                </div>
            </template>
        </main>

        <!-- 我的任務卡 -->
        <MissionCard :open="showMission && !state.kicked && !!roomState.room" :role="me?.role" :win-mode="view?.winMode" :mates="mateNames"
            :seconds="phase === 'dealing' ? Math.max(0, remaining) : 0" :confirm-label="missionConfirmLabel"
            @close="showMission = false" @confirm="confirmFromMission" />

        <WolfReplay v-if="view?.result" :open="showReplay" :result="view.result" :seats="view.seats" @close="showReplay = false" />

        <!-- 輪到我發言：畫面邊緣閃一下 -->
        <div v-if="edgeFlash" class="pointer-events-none fixed inset-0 z-[60] animate-pulse shadow-[inset_0_0_0_6px_var(--color-lemon),inset_0_0_80px_var(--color-lemon)] motion-reduce:animate-none" aria-hidden="true"></div>

        <Transition name="toast">
            <div v-if="toast.show" :class="['toast', 'show', toast.type]">{{ toast.msg }}</div>
        </Transition>
    </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useWerewolf } from '../composables/useWerewolf.js'
import { useWerewolfDarkTheme } from '../composables/useWerewolfDarkTheme.js'
import { getSavedNickname, saveNickname } from '@/shared/data/identity.js'
import RoomPlayerPanel from '@/shared/components/RoomPlayerPanel.vue'
import ConnectionBanner from '@/shared/components/ConnectionBanner.vue'
import GameGuideModal from '@/shared/components/GameGuideModal.vue'
import RoomHeader from '@/shared/components/room/RoomHeader.vue'
import RoomIcon from '@/shared/components/room/RoomIcon.vue'
import RoomLobby from '@/shared/components/room/RoomLobby.vue'
import RoomNicknameGate from '@/shared/components/room/RoomNicknameGate.vue'
import RoomBlocked from '@/shared/components/room/RoomBlocked.vue'
import RoomSpectatorBar from '@/shared/components/room/RoomSpectatorBar.vue'
import WwIcon from '../components/WwIcon.vue'
import RoleCard from '../components/RoleCard.vue'
import MissionCard from '../components/MissionCard.vue'
import WolfSeat from '../components/WolfSeat.vue'
import WolfReplay from '../components/WolfReplay.vue'
import WolfSoundPanel from '../components/WolfSoundPanel.vue'
import WolfEyelids from '../components/WolfEyelids.vue'
import { useWwSound } from '../composables/useWwSound.js'
import { useWwNotify } from '../composables/useWwNotify.js'
import { useWwTags, TAGS } from '../composables/useWwTags.js'
import {
    ROLES, ROLE_ORDER, BOARDS, BOARD_SIZES, MIN_SIZE, MAX_SIZE, TEAM_NAMES, REASON_LABELS, WIN_MODE_LABELS, PHASE_LABELS,
    SPEAK_CHOICES, NIGHT_STEP_CHOICES, NIGHT_STEPS, PRANK_TEXT_MAX, formatSeconds,
} from '../data/constants.js'

import { BG } from '../data/assets.js'

useWerewolfDarkTheme()

const route = useRoute()
const router = useRouter()

const {
    state, roomState, connect,
    setSettings, setBots, startGame, confirmRole, setPrank, nightAct, guess, prankVerdict, wolfChat, endSpeech, endLastWords, hunterShoot, vote, playAgain,
    clearError, clearNotice, disconnect, copyInviteLink,
    kickPlayer, transferHost, leaveRoom, upgradeFromSpectator,
} = useWerewolf()

// ── 音效 / 轉場 ───────────────────────────────────────────────────
// 夜晚每一步的音效與轉場對所有人一致（只依階段觸發），不會洩漏誰有能力。
const { play, setAmbient, stopAll } = useWwSound()
const { notify } = useWwNotify()
const lidKey = ref(0)
const lidText = ref('')

// ── 樣式 ──────────────────────────────────────────────────────────
const selectClass = 'h-11 w-full rounded-inset border-0 bg-fill px-3 text-base text-ink shadow-[inset_0_0_0_1px_var(--color-hairline)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand'
const inputClass = 'h-11 min-w-0 flex-1 rounded-inset border-0 bg-fill px-3 text-base text-ink shadow-[inset_0_0_0_1px_var(--color-hairline)] outline-none placeholder:text-ink-faint focus-visible:shadow-[inset_0_0_0_2px_var(--color-brand)]'
const ghostBtnClass = 'inline-flex h-11 cursor-pointer items-center justify-center rounded-full border-0 bg-fill px-4 text-base text-ink transition-[background-color,scale] duration-150 ease-soft hover:bg-hairline active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none'
const primaryBtnClass = 'inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-full border-0 bg-brand px-4 text-base font-medium text-on-brand transition-[opacity,scale] duration-150 ease-soft active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 motion-reduce:transition-none'

// ── Toast ─────────────────────────────────────────────────────────
const toast = ref({ show: false, msg: '', type: '' })
let _toastTimer = null
function showToast(msg, type = '', duration = 3000) {
    toast.value = { show: true, msg, type }
    clearTimeout(_toastTimer)
    _toastTimer = setTimeout(() => { toast.value.show = false }, duration)
}

// ── 暱稱遮罩 ──────────────────────────────────────────────────────
const showNicknameOverlay = ref(false)
const nicknameTaken = computed(() => state.errorCode === 'NICKNAME_TAKEN' && !roomState.room)
function joinWithNickname(nickname) {
    clearError()
    saveNickname(nickname)
    showNicknameOverlay.value = false
    connect((route.query.id || '').toUpperCase(), nickname, false)
}

// ── 視圖衍生資料 ──────────────────────────────────────────────────
const showGuide = ref(false)
const showReplay = ref(false)
const view = computed(() => state.view)
const phase = computed(() => view.value?.phase ?? 'lobby')
const me = computed(() => view.value?.me ?? null)
const myId = computed(() => roomState.myPlayerId)
const isNight = computed(() => phase.value === 'night' || phase.value === 'dealing')
const bgSrc = computed(() => {
    if (phase.value === 'lobby') return null
    const b = isNight.value ? BG.night : BG.day
    return b.img ? b.src : null
})
const winBanner = computed(() => {
    const w = view.value?.result?.winner
    const b = w === 'good' ? BG.winGood : w === 'wolf' ? BG.winWolf : null
    return b?.img ? b.src : null
})
const aliveCount = computed(() => (view.value?.seats ?? []).filter(s => s.alive).length)
const iWon = computed(() => !!view.value?.result?.winnerIds.includes(myId.value))
const mateIds = computed(() => me.value?.wolfMates ?? [])
const votedIds = computed(() => view.value?.vote?.votedIds ?? [])
watch(phase, (p, old) => { if (p !== 'finished') showReplay.value = false; if (old === 'lobby' && p === 'dealing') showToast('遊戲開始！先看一下你的身份', 'info') })


const seatById = computed(() => Object.fromEntries((view.value?.seats ?? []).map(s => [s.id, s])))
const seatLabel = id => {
    const s = seatById.value[id]
    return s ? `${s.seatNo} 號 ${s.nickname}` : '?'
}
const isSpeaker = id => (phase.value === 'speak' || phase.value === 'pk') && view.value?.speak?.currentId === id

// 盤面欄數：6 人 3×2、9 人 3×3、12 人 4×3
const boardStyle = computed(() => {
    const n = view.value?.seats.length || 6
    const cols = n <= 9 ? 3 : 4
    const rows = Math.ceil(n / cols)
    return { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }
})

// ── 大廳 ──────────────────────────────────────────────────────────
const totalPlayers = computed(() => roomState.players.length + (view.value?.bots.length ?? 0))
const startBlocker = computed(() => (BOARD_SIZES.includes(totalPlayers.value)
    ? ''
    : `目前 ${totalPlayers.value} 人，需要 ${MIN_SIZE}～${MAX_SIZE} 人才能開始${view.value?.devBots ? '（可用測試機器人補滿）' : ''}`))
const boardText = computed(() => {
    const b = BOARDS[totalPlayers.value]
    if (!b) return `人數 ${MIN_SIZE}～${MAX_SIZE} 人，角色會依人數自動配置`
    return `${b.name}（${totalPlayers.value} 人）：${ROLE_ORDER.filter(k => b.roles[k]).map(k => `${ROLES[k].name}×${b.roles[k]}`).join('、')}`
})
const headerProgress = computed(() => {
    if (!view.value || phase.value === 'lobby') return ''
    if (phase.value === 'finished') return '結算'
    return `第 ${view.value.round} ${isNight.value ? '夜' : '天'}・${PHASE_LABELS[phase.value]}`
})

// ── 倒數（以伺服器時間校正）────────────────────────────────────────
const now = ref(Date.now())
let skew = 0
let _tick = null
watch(() => view.value?.serverNow, (sn) => { if (sn) skew = sn - Date.now() }, { immediate: true })
// 入夜前的緩衝倒數（night.startsAt 之前）：所有人看到同樣的「請準備關麥」，期間不能行動
const inPrelude = computed(() => phase.value === 'night' && !!view.value?.night?.startsAt && view.value.night.startsAt > now.value + skew)
// 取整到秒：Vue 的 computed 值沒變就不通知，所以整頁只會每秒重繪一次（不是每 250ms）
const remaining = computed(() => {
    const target = inPrelude.value ? view.value.night.startsAt : view.value?.endsAt
    return target ? Math.ceil((target - (now.value + skew)) / 1000) : 0
})

// ── 狀態列文字 ────────────────────────────────────────────────────
const statusLabel = computed(() => {
    if (phase.value === 'finished') return '遊戲結束'
    if (phase.value === 'dealing') return '發牌'
    if (phase.value === 'night' && nightStep.value) return `第 ${view.value.round} 夜・${nightStep.value.name}回合`
    return `第 ${view.value.round} ${isNight.value ? '夜' : '天'}・${PHASE_LABELS[phase.value]}`
})
// 目前的夜晚回合（入夜緩衝期間還沒開始）
const nightStep = computed(() => (phase.value === 'night' && !inPrelude.value ? NIGHT_STEPS[view.value.night?.step] ?? null : null))
const nightStepText = computed(() => {
    const s = nightStep.value
    if (!s) return '即將入夜，回合會照上面的順序進行。'
    const prompt = me.value?.alive ? me.value.prompt : null
    const tail = prompt ? (prompt.done ? '你已完成行動，請等待。' : '輪到你了！') : me.value?.alive ? '你現在不用操作，請等待。' : ''
    return `現在是${s.name}回合：${s.doing}。${tail}`
})
const statusHint = computed(() => {
    const v = view.value
    switch (phase.value) {
        case 'dealing': return '看完身份後按「我知道了」'
        case 'night': return inPrelude.value ? '請準備關閉麥克風' : `${nightStep.value?.doing ?? ''}・請關麥`
        case 'dawn': return '公布昨夜出局的人'
        case 'lastwords': return `${seatLabel(v.actorId)} 留遺言`
        case 'hunter': return `${seatLabel(v.actorId)} 決定要不要開槍`
        case 'speak': case 'pk': return `${seatLabel(v.speak.currentId)} 發言中`
        case 'vote': return `已投 ${votedIds.value.length} / ${v.vote.voterIds.length}`
        case 'exile': return v.lastVote?.exiledId ? `${seatLabel(v.lastVote.exiledId)} 被放逐` : '沒有人被放逐'
        case 'finished': return REASON_LABELS[v.result?.reason] ?? ''
        default: return ''
    }
})

// ── 公告（盤面中央）───────────────────────────────────────────────
const dawnText = computed(() => {
    const d = view.value?.dawn?.deaths ?? []
    return d.length ? `昨夜出局：${d.map(x => seatLabel(x.id)).join('、')}` : '昨夜是平安夜，沒有人出局。'
})
const announce = computed(() => {
    const v = view.value
    if (!v) return null
    if (prankNoticeShown.value && v.prankNotice) {
        return v.prankNotice.verdict === 'happy'
            ? { title: '😊 搗亂者很滿意', body: `${seatLabel(v.prankNotice.targetId)} 的發言` }
            : { title: '😈 搗亂者希望你死去', body: `${seatLabel(v.prankNotice.targetId)} 的發言` }
    }
    if (phase.value === 'dawn') {
        const d = v.dawn?.deaths ?? []
        return { title: d.length ? '昨夜出局' : '平安夜', body: d.map(x => seatLabel(x.id)).join('、') }
    }
    if (phase.value === 'exile' && v.lastVote) {
        if (v.lastVote.exiledId) return { title: '放逐', body: seatLabel(v.lastVote.exiledId) }
        return { title: '沒有人被放逐', body: v.lastVote.tie ? '平票，沒有決出結果' : '' }
    }
    if (phase.value === 'pk' && v.lastVote?.pkIds?.length) return { title: '平票 PK', body: v.lastVote.pkIds.map(seatLabel).join(' vs ') }
    return null
})

// ── 座位互動 ──────────────────────────────────────────────────────
const picked = ref(null)
const prankText = ref('')
const witchPoisonMode = ref(false)
const chosenId = computed(() => {
    // 狼人：以自己的提名為準；投票：已送出的票優先
    if (me.value?.prompt?.step === 'wolves') return me.value.wolfMarks?.[myId.value] ?? null
    return picked.value
})

const canSave = computed(() => {
    const p = me.value?.prompt
    return !!(p && me.value.witch?.antidote && p.attackedId && (p.attackedId !== myId.value || p.canSaveSelf))
})
const canVote = computed(() => phase.value === 'vote' && !!me.value?.alive && view.value.vote.voterIds.includes(myId.value))

// 目前能在盤面上點選的目標：{ ok(id) } 或 null
const pick = computed(() => {
    const m = me.value
    if (!m || !m.alive || inPrelude.value) return null
    const alive = id => !!seatById.value[id]?.alive
    if (phase.value === 'night' && m.prompt && !m.prompt.done) {
        const step = m.prompt.step
        if (step === 'guard') return { ok: id => alive(id) && id !== m.prompt.forbiddenId }
        if (step === 'wolves') return { ok: alive }
        if (step === 'seer') return { ok: id => alive(id) && id !== myId.value }
        if (step === 'witch' && witchPoisonMode.value) return { ok: id => alive(id) && id !== myId.value }
    }
    if (phase.value === 'dealing' && m.role === 'prankster' && !m.confirmed) {
        return { ok: id => id !== myId.value && !seatById.value[id]?.left }
    }
    if (canVote.value) {
        const c = view.value.vote.candidates
        return { ok: id => alive(id) && id !== myId.value && (!c || c.includes(id)) }
    }
    if (phase.value === 'hunter' && view.value.actorId === myId.value) {
        return { ok: id => alive(id) && id !== myId.value }
    }
    return null
})

function onSeatClick(s) {
    if (s.id !== myId.value) focusId.value = s.id // 同時打開這個座位的標記列
    if (!pick.value?.ok(s.id)) return
    if (me.value.prompt?.step === 'wolves') {
        // 狼人：點即提名，再點同一個取消
        nightAct({ target: me.value.wolfMarks?.[myId.value] === s.id ? null : s.id })
        return
    }
    picked.value = picked.value === s.id ? null : s.id
    play('select')
}

// ── 快速陣營標記（只存本機）──────────────────────────────────────
const focusId = ref(null)
const focusSeat = computed(() => (focusId.value ? seatById.value[focusId.value] ?? null : null))
const { tags, toggle: toggleTag } = useWwTags(() => roomState.roomId, () => view.value?.gameNo ?? 0)
watch(() => view.value?.gameNo, () => { focusId.value = null })
watch(phase, (p) => { if (p === 'lobby') focusId.value = null })

// ── 夜間預測 / 搗亂者判定 ─────────────────────────────────────────
const aliveSeatList = computed(() => (view.value?.seats ?? []).filter(s => s.alive))
function guessSeat(id) {
    guess(me.value?.guess === id ? null : id)
    play('select')
}
const guessResult = computed(() => {
    const g = me.value?.guessLast
    return g && g.round === view.value?.round && phase.value === 'dawn' ? g : null
})
watch(() => me.value?.guessLast, (g, old) => {
    if (g && (!old || old.round !== g.round)) showToast(g.hit ? '🔮 你猜中了！' : '🔮 這次沒猜中', g.hit ? 'success' : 'info')
})
const prankTargetSpeaking = computed(() => !!me.value?.prank && isSpeaker(me.value.prank.targetId))
const canVerdict = computed(() => prankTargetSpeaking.value && !!me.value?.alive && !me.value.prank.verdictDone)
const prankHint = computed(() => {
    const p = me.value?.prank
    if (!p) return ''
    if (!me.value.alive) return '你已出局，任務失效，不能再表態。'
    if (!prankTargetSpeaking.value) return '等他發言時，聽他有沒有自然說出來，再表態；全場會看到公告。'
    return p.verdictDone ? '這一輪已經表態了。' : '他正在發言：滿意或不滿意？按下去全場會看到公告。'
})

// ── 我的任務卡 ────────────────────────────────────────────────────
const showMission = ref(false)
const mateNames = computed(() => mateIds.value.map(seatLabel).join('、'))
// 發牌階段且尚未確認才有確認鈕；搗亂者還要回操作區寫台詞，所以只有「蓋起來」
const missionConfirmLabel = computed(() => (
    phase.value === 'dealing' && me.value && !me.value.confirmed && me.value.role !== 'prankster' ? '我看懂了' : ''
))
function confirmFromMission() {
    confirmRole()
    showMission.value = false
}
// 換階段、輪到我行動或發言時自動收起，避免任務卡擋住操作
watch(() => [
    view.value?.gameNo, phase.value, view.value?.round, me.value?.prompt?.step, view.value?.vote?.round,
    isSpeaker(myId.value), view.value?.actorId === myId.value,
].join('|'), () => { showMission.value = false })
// 夜晚真的輪到我可以行動（入夜緩衝結束後）
const actingNow = computed(() => phase.value === 'night' && !inPrelude.value && !!me.value?.alive && !!me.value.prompt && !me.value.prompt.done)
const actionCardEl = ref(null)
watch(actingNow, (v) => {
    if (!v) return
    showMission.value = false
    // 手機版操作區很矮：把行動面板捲到看得到的位置
    nextTick(() => actionCardEl.value?.scrollIntoView({ block: 'start' }))
})
// 搗亂者：指定對象開始發言、可以表態時收起
watch(() => canVerdict.value, (v) => { if (v) showMission.value = false })

// 搗亂者的全場公告：顯示 4.5 秒（伺服器只在那位被指定者發言的那一輪保留公告）
const prankNoticeShown = ref(false)
let _prankNoticeTimer = null
watch(() => view.value?.prankNotice?.at, (at) => {
    if (!at) { prankNoticeShown.value = false; return }
    prankNoticeShown.value = true
    play(view.value.prankNotice.verdict === 'happy' ? 'prank' : 'exile')
    clearTimeout(_prankNoticeTimer)
    _prankNoticeTimer = setTimeout(() => { prankNoticeShown.value = false }, 4500)
})

function togglePoison() {
    witchPoisonMode.value = !witchPoisonMode.value
    picked.value = null
}

// 換階段 / 換夜晚步驟 → 清掉選取
watch(() => [phase.value, view.value?.round, me.value?.prompt?.step, view.value?.vote?.round, view.value?.speak?.kind].join('|'), () => {
    picked.value = null
    witchPoisonMode.value = false
})

const marksText = computed(() => {
    const marks = Object.entries(me.value?.wolfMarks ?? {})
    return marks.length ? marks.map(([w, t]) => `${seatLabel(w)}→${seatLabel(t)}`).join('、') : '還沒有人提名（空刀）'
})

// 座位上的數字徽章：狼人提名數（夜晚）、得票數（放逐結果）
function seatCount(id) {
    if (phase.value === 'night' && me.value?.prompt?.step === 'wolves') {
        return Object.values(me.value.wolfMarks ?? {}).filter(t => t === id).length
    }
    if (phase.value === 'exile') return view.value.lastVote?.counts?.[id] ?? 0
    return 0
}

// 預言家查驗結果掛在座位上
const latestSeer = computed(() => {
    const log = me.value?.seerLog ?? []
    return log.length ? log[log.length - 1] : null
})
function checkOf(id) {
    const log = me.value?.seerLog
    if (!log || !seatById.value[id]?.alive || seatById.value[id].role) return null
    return [...log].reverse().find(r => r.targetId === id) ?? null
}

// ── 狼人頻道 ──────────────────────────────────────────────────────
const chatText = ref('')
const wolfChatEl = ref(null)
function sendWolfChat() {
    const t = chatText.value.trim()
    if (!t) return
    wolfChat(t)
    chatText.value = ''
}
watch(() => me.value?.wolfChat?.length, () => nextTick(() => {
    const el = Array.isArray(wolfChatEl.value) ? wolfChatEl.value[0] : wolfChatEl.value
    if (el) el.scrollTop = el.scrollHeight
}))

// 階段 → 環境音與音效
watch(phase, (p, old) => {
    setAmbient(p === 'dealing' || p === 'night' ? 'night' : p === 'lobby' || p === 'finished' ? null : 'day')
    if (p === 'dealing') play('flip')
    else if (p === 'night') play('night')
    else if (p === 'dawn') play('dawn')
    else if (p === 'vote' && old !== 'vote') play('vote')
    else if (p === 'exile') play('exile')
    else if (p === 'finished') play(!me.value || iWon.value ? 'win' : 'lose')
}, { immediate: true })
// 日夜交替：眼皮轉場（開局發牌、結算、回大廳不播）
watch(isNight, (n) => {
    if (phase.value === 'lobby' || phase.value === 'dealing' || phase.value === 'finished') return
    lidText.value = n ? '天黑請閉眼' : '天亮了'
    lidKey.value += 1
})
// 倒數最後 5 秒：滴答聲（所有人同步，不分角色）
watch(remaining, (n) => {
    if (inPrelude.value) { if (n >= 1) play('count'); return } // 入夜緩衝：3-2-1 短音
    if (n >= 1 && n <= 5 && view.value?.endsAt && phase.value !== 'lobby' && phase.value !== 'finished') play('tick')
})

// 輪流發言換人 = 「過麥」：全員聽到交棒音；輪到我時畫面邊緣閃一下，並（選配）跳出瀏覽器通知
const edgeFlash = ref(false)
let _flashTimer = null
function flashEdge() {
    edgeFlash.value = true
    clearTimeout(_flashTimer)
    _flashTimer = setTimeout(() => { edgeFlash.value = false }, 2400)
}
watch(() => ((phase.value === 'speak' || phase.value === 'pk') && view.value?.speak ? `${phase.value}|${view.value.speak.idx}` : ''), (k, old) => {
    if (!k) return
    const sameStage = !!old && old.split('|')[0] === k.split('|')[0]
    if (sameStage) play('pass')
    if (isSpeaker(myId.value)) {
        setTimeout(() => play(me.value?.mission ? 'prank' : 'turn'), sameStage ? 260 : 0)
        flashEdge()
        notify('輪到你發言了', '回到月夜村莊，開口說話吧')
    }
})
// 其他「輪到我」的時刻：只在分頁不在前景時才會真的跳通知
watch(phase, (p) => {
    if (p === 'vote' && canVote.value) notify('開始投票了', '回到月夜村莊投票')
    else if (p === 'lastwords' && view.value?.actorId === myId.value) notify('輪到你留遺言', '回到月夜村莊')
    else if (p === 'hunter' && view.value?.actorId === myId.value) notify('輪到你開槍', '回到月夜村莊決定')
})
// 有人被獵人帶走
watch(() => (view.value?.seats ?? []).filter(s => s.cause === 'shot').length, (n, old) => { if (n > (old ?? 0)) play('shot') })
onBeforeUnmount(stopAll)

// ── 通知 / 錯誤 ───────────────────────────────────────────────────
watch(() => state.notice, (msg) => {
    if (msg) { showToast(msg, 'info', 4500); clearNotice() }
})
watch(() => state.error, (msg) => {
    if (msg && roomState.room) { showToast(msg, 'error'); clearError() }
})

function handleCopyLink() {
    copyInviteLink()
    showToast('邀請連結已複製 🔗', 'success')
}

// ── 離開 ──────────────────────────────────────────────────────────
function goLobby() {
    disconnect()
    router.push({ name: 'werewolf' })
}
async function goHome() {
    const inGame = phase.value !== 'lobby' && phase.value !== 'finished' && !!me.value
    const msg = inGame ? '離開房間後你的座位會視為出局，確定要離開嗎？' : '確定要離開房間嗎？離開後再進來會是全新的人。'
    if (!confirm(msg)) return
    await leaveRoom()
    goLobby()
}

// ── 初始化 ────────────────────────────────────────────────────────
onMounted(() => {
    _tick = setInterval(() => { now.value = Date.now() }, 250)

    const roomId = (route.query.id || '').toUpperCase()
    const nickname = route.query.nickname?.trim() || getSavedNickname()
    const isCreating = route.query.create === '1'
    const maxPlayers = parseInt(route.query.max) || 9

    if (!roomId) { router.push({ name: 'werewolf' }); return }

    if (!nickname) {
        showNicknameOverlay.value = true
        return
    }

    // 建立房間後立刻把 create=1 從網址移除，避免 F5 重整時重建
    if (isCreating) {
        router.replace({ name: 'werewolf-room', query: { id: roomId, nickname } })
    }
    connect(roomId, nickname, isCreating, maxPlayers)
})

onUnmounted(() => {
    clearInterval(_tick)
    clearTimeout(_toastTimer)
    clearTimeout(_flashTimer)
    clearTimeout(_prankNoticeTimer)
    disconnect() // 瀏覽器返回鍵離開頁面時也要斷線，避免留下幽靈在線玩家
})
</script>
