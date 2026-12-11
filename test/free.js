// Loyiha bepul: sinov muddati, bloklash va to'lov yo'llari yo'q. Eski (pullik) bazadan bepul versiyaga xavfsiz o'tish.
const os = require('os'), path = require('path'), fs = require('fs'), assert = require('assert');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ombor-free-'));
process.env.SQLITE_FILE = path.join(tmp, 't.db');
Object.assign(process.env, { JWT_SECRET: 'test-secret', AUTH_RATE_LIMIT: '1000', SMS_RATE_LIMIT: '1000', SMS_PROVIDER: 'memory', SMS_DAILY_LIMIT: '0', CRON_SECRET: 'cron-test' });
if (process.env.TEST_DATABASE_URL) process.env.DATABASE_URL = process.env.TEST_DATABASE_URL; else delete process.env.DATABASE_URL;
const { createApp } = require('../src/app');
const { migrate, db } = require('../src/db');
const { outbox } = require('../src/sms');

let base, n = 0;
const call = async (m, u, t, b, hdr = {}) => {
  const r = await fetch(base + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}), ...hdr }, body: b ? JSON.stringify(b) : undefined });
  let j = null; try { j = await r.json(); } catch {} return { s: r.status, j };
};
const ok = (name, c) => { assert.ok(c, 'XATO: ' + name); n++; console.log('  \u2713', name); };
let seq = 1;
async function reg() {
  const phone = '99890400' + String(1000 + seq++);
  await db('sms_log').del();
  await call('POST', '/api/auth/register/start', null, { phone });
  const code = [...outbox].reverse().find((x) => x.phone === phone && /\d{6}/.test(x.text)).text.match(/\d{6}/)[0];
  const r = await call('POST', '/api/auth/register', null, { shopName: 'Bepul do\'kon', phone, password: 'secret1', code });
  assert.strictEqual(r.s, 201, JSON.stringify(r.j));
  return { token: r.j.token, loginId: r.j.user.loginId, shopId: r.j.shop.id, body: r.j };
}

(async () => {
  await migrate();
  const srv = createApp().listen(0); base = 'http://localhost:' + srv.address().port;

  /* ---------- Hamma narsa bepul va cheklovsiz ---------- */
  const A = await reg();
  ok("ro'yxatdan o'tish javobida obuna/sinov ma'lumoti yo'q", !('sub' in A.body));
  const lg = await call('POST', '/api/auth/login', null, { id: A.loginId, password: 'secret1' });
  ok("kirish va /me javobida obuna ma'lumoti yo'q", lg.s === 200 && !('sub' in lg.j) && !('sub' in (await call('GET', '/api/auth/me', A.token)).j));
  for (const u of ['products', 'debts', 'settings', 'staff', 'audit', 'expenses', 'buys', 'sales']) {
    const r = await call('GET', '/api/' + u, A.token);
    ok(`/api/${u} ochiq (${r.s})`, r.s === 200);
  }
  const st = await call('POST', '/api/staff', A.token, { name: 'Sotuvchi' });
  const S = await call('POST', '/api/auth/login', null, { id: st.j.loginId || st.j.login_id, password: st.j.password });
  ok('xodim kiradi va ishlaydi', S.s === 200 && (await call('GET', '/api/products', S.j.token)).s === 200);

  /* ---------- Pullik yo'llar yo'q ---------- */
  for (const [m, u] of [['GET', '/api/billing/plans'], ['GET', '/api/billing/status'], ['POST', '/api/billing/checkout'], ['POST', '/api/billing/public/lookup'], ['POST', '/api/pay/payme'], ['POST', '/api/pay/click/prepare'], ['GET', '/api/super/billing/summary'], ['GET', '/api/billing/cron'], ['GET', '/owner']]) {
    const r = await call(m, u, A.token, m === 'POST' ? {} : undefined);
    ok(`${m} ${u} mavjud emas (404)`, r.s === 404);
  }
  ok('/api/auth/register javobida sinov/obuna so\'zi yo\'q', !/sub|trial|plan/i.test(JSON.stringify(A.body)));

  /* ---------- Kunlik xizmat (/api/cron): faqat tarixni tozalaydi ---------- */
  ok('cron kalitsiz yopiq (403)', (await call('GET', '/api/cron')).s === 403);
  ok('cron noto\'g\'ri kalit bilan yopiq (403)', (await call('GET', '/api/cron', 'xato')).s === 403);
  const old = await db('audit_log').insert({ shop_id: A.shopId, action: 'x.test', entity: 'settings', summary: 'eski', created_at: Date.now() - 40 * 86400000 });
  const cr = await call('GET', '/api/cron', 'cron-test');
  ok('cron kalit bilan ishlaydi va 40 kunlik tarixni o\'chiradi', cr.s === 200 && cr.j.purged >= 1 && !(await db('audit_log').where({ summary: 'eski' }).first()));

  /* ---------- Eski (pullik) bazadan o'tish ---------- */
  // Pullik versiya o'rnatilgan baza: qo'shimcha ustunlar, 5 ta jadval, 010 migratsiyasi "bajarilgan", va muddati TUGAGAN do'kon
  await db.schema.alterTable('shops', (t) => { t.bigInteger('sub_until'); t.string('plan', 20).notNullable().defaultTo('trial'); t.boolean('lifetime').notNullable().defaultTo(false); });
  await db.schema.createTable('plans', (t) => { t.string('code', 20).primary(); t.string('name').notNullable(); });
  await db.schema.createTable('orders', (t) => { t.increments('id'); t.integer('shop_id'); });
  await db.schema.createTable('payme_tx', (t) => { t.increments('id'); t.integer('order_id'); });
  await db.schema.createTable('sub_reminders', (t) => { t.integer('shop_id').references('id').inTable('shops').onDelete('CASCADE'); t.integer('level'); });
  await db.schema.createTable('trial_phones', (t) => { t.string('phone_hash').primary(); });
  await db('plans').insert({ code: 'm1', name: '1 oy' }); await db('orders').insert({ shop_id: A.shopId }); await db('sub_reminders').insert({ shop_id: A.shopId, level: 5 });
  await db('shops').where({ id: A.shopId }).update({ sub_until: 1, plan: 'm1' }); // eski tizimda bu do'kon bloklangan bo'lardi
  await call('POST', '/api/products', A.token, { name: 'Eski mahsulot', unit: 'dona', cost: 1000, pct: 10, qty: 5 });
  const before = { shops: (await db('shops')).length, users: (await db('users')).length, products: (await db('products')).length };
  await db('knex_migrations').where('name', 'like', '011%').del(); // 011 hali bajarilmagandek
  ok("eski bazada 010_billing yozuvi bor (fayl ro'yxatga mos)", !!(await db('knex_migrations').where('name', '010_billing.js').first()));
  await migrate();
  let gone = true; for (const t of ['plans', 'orders', 'payme_tx', 'sub_reminders', 'trial_phones']) if (await db.schema.hasTable(t)) gone = false;
  ok("011 migratsiyasi eski to'lov jadvallarini o'chirdi", gone);
  const after = { shops: (await db('shops')).length, users: (await db('users')).length, products: (await db('products')).length };
  ok("do'konlar, foydalanuvchilar va mahsulotlar saqlanib qoldi (hech narsa o'chmadi)", JSON.stringify(before) === JSON.stringify(after) && after.products >= 1);
  const lg2 = await call('POST', '/api/auth/login', null, { id: A.loginId, password: 'secret1' });
  ok("eskida muddati tugagan do'kon endi bloklanmaydi: kiradi va ma'lumotlari ochiq", lg2.s === 200 && (await call('GET', '/api/products', lg2.j.token)).j.some((p) => p.name === 'Eski mahsulot'));
  const B = await reg();
  ok("eski ustunlar qolgan bazada ham yangi hisob ochiladi va ishlaydi", (await call('GET', '/api/products', B.token)).s === 200);
  await migrate();
  ok("migratsiyani qayta ishga tushirish xavfsiz (hech narsa buzilmaydi)", (await db('users')).length === after.users + 1);

  console.log(`\nBEPUL VERSIYA TESTI: HAMMASI JOYIDA (${n} ta tekshiruv)`); srv.close(); await db.destroy(); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.error('\n' + (e.stack || e)); process.exit(1); });
