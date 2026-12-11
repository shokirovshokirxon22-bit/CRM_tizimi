// Kunlik xizmat vazifasi: bir oydan eski faoliyat tarixini o'chiradi (AUDIT_RETENTION_DAYS, standart 30 kun).
// Chaqiriladi: Vercel Cron -> GET /api/cron (CRON_SECRET bilan) yoki oddiy serverda har 6 soatda (src/server.js).
// Cron sozlanmagan bo'lsa ham tarix yozuv qo'shilganda ba'zan o'zi tozalanadi (src/audit.js).
const crypto = require('crypto');
const { purgeOld } = require('./audit');
const { ApiError, h } = require('./util');

async function run() {
  return { purged: await purgeOld() };
}

const cron = h(async (req, res) => {
  const key = process.env.CRON_SECRET || '';
  const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(key), b = Buffer.from(got);
  if (!key || a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new ApiError(403, "Ruxsat yo'q");
  res.json({ ok: true, ...(await run()) });
});

// Oddiy (Vercel bo'lmagan) serverda vaqti-vaqti bilan ishga tushirish
function schedule() {
  if (process.env.VERCEL || process.env.NODE_ENV === 'test') return;
  const tick = () => run().catch((e) => console.error('[maintenance]', e.message));
  setTimeout(tick, 60 * 1000).unref();
  setInterval(tick, 6 * 60 * 60 * 1000).unref();
}

module.exports = { run, cron, schedule };
