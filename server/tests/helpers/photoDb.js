'use strict';

// 九宮格照片用的假 DB：mockDb（房間）＋ 記憶體 Storage ＋ 統計函式
const { makeMockDb } = require('./mockDb');

function makePhotoDb({ urlFor = path => `http://storage.test/${path}` } = {}) {
  const db = makeMockDb();
  const files = new Map();
  return {
    ...db,
    files,
    storage: {
      from: () => ({
        async upload(path, body) { files.set(path, body); return { data: { path }, error: null }; },
        async remove(paths) { paths.forEach(p => files.delete(p)); return { data: [], error: null }; },
        async createSignedUrls(paths) { return { data: paths.map(p => ({ signedUrl: urlFor(p) })), error: null }; },
      }),
    },
    async rpc() {
      const rows = db._rows('nine_grid_photos');
      return { data: [{ total: rows.length, bytes: rows.reduce((n, r) => n + r.bytes, 0) }], error: null };
    },
  };
}

module.exports = { makePhotoDb };
