// ================================================================
//  九宮格失控修復 — Socket.io Composable
//  socket／房間／狀態的共用部分在 shared/composables/createGameClient.js；本檔只列 ng:* 事件。
//  題目（ng:board）與筆跡（ng:cells）不在 ng:state 裡，存在 pictures。
// ================================================================
import { createGameClient } from '@/shared/composables/createGameClient.js'
import { APP_ID, MAX_PLAYERS } from '../data/constants.js'
import { createPictures } from '../engine/pictures.js'
import { getGalleryKey } from '../data/galleryKey.js'

const pictures = createPictures()
let link = null

const client = createGameClient({
  namespace: '/nine-grid', prefix: 'ng', appId: APP_ID, defaultMaxPlayers: MAX_PLAYERS,
  syncOnJoin: 'always',
  syncOnResume: true,
  extraState: {
    clock: 0, // 伺服器時間 − 本機時間
    photos: { scope: 'room', status: 'idle', items: [], more: false, stale: false }, // 房主挑照片；scope = room 房內／server 全部；stale = 房裡有人又上傳了
  },
  applyView(view, store) {
    if (view.now) store.clock = view.now - Date.now()
    store.view = view
  },
  registerExtra(socket, store) {
    link = socket
    socket.on('ng:board', pictures.setBoard)
    socket.on('ng:cells', pictures.addCells)
    socket.on('ng:photo-added', () => { store.photos.stale = true })
    socket.on('ng:photos', ({ scope = 'room', mode, items, more }) => {
      if (scope !== store.photos.scope) return // 已經切到另一頁了
      if (mode === 'error') { store.photos.status = 'error'; return }
      const list = mode === 'older' ? [...store.photos.items, ...items] : items
      Object.assign(store.photos, { status: 'ready', items: list, more })
    })
  },
  roomHooks: () => ({
    // 每次進房或重連都要送：讓後端知道房裡有誰的照片
    onJoinAck: data => link.emit('ng:gallery', { roomId: data.room.id, galleryKey: getGalleryKey() }),
  }),
  onReset(store) {
    pictures.reset()
    Object.assign(store.photos, { scope: 'room', status: 'idle', items: [], more: false, stale: false })
  },
})

export function useNineGrid() {
  const { api, emit, store } = client.use()
  return {
    ...api,
    pictures,
    // 補拿缺的題目與筆跡
    load:       (what) => emit('load', what),
    loadPhotos: (scope, before) => {
      if (scope !== store.photos.scope) Object.assign(store.photos, { scope, items: [], more: false })
      store.photos.status = 'loading'
      if (!before && scope === 'room') store.photos.stale = false
      emit('photos', before ? { scope, before } : { scope })
    },
    setOptions: (options) => emit('set-options', options),
    start:      () => emit('start'),
    submit:     (task, ops) => emit('submit', { ...task, ops }),
    vote:       (award, cell) => emit('vote', { award, cell }),
    skip:       () => emit('skip'),
    restart:    () => emit('restart'),
  }
}
