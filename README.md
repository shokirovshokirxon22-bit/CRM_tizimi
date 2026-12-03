# Ombor backend

Node.js + Express + Knex. Bazа: lokal/bepul uchun **SQLite**, pullik serverda **PostgreSQL**
(kod o'zgarmaydi, faqat `DATABASE_URL`). Frontend `public/` papkasidan shu serverning o'zidan beriladi
(kamera/skaner uchun HTTPS kerak, hosting buni beradi).

## Ishga tushirish
    npm install
    cp .env.example .env      # JWT_SECRET va SUPER_KEY ni to'ldiring
    npm start                 # http://localhost:3000
    npm test                  # do'konlar izolyatsiyasi, rollar, nasiya, SMS tasdiqlash va limitlari, sotuvni bekor qilish, oflayn sotuv, parol tiklash, migratsiya, UI

## Qanday ishlaydi
- **Har bir biznes = alohida do'kon (shop).** Admin telefon raqamini **SMS kod bilan tasdiqlab** ro'yxatdan o'tadi
  (`POST /api/auth/register/start` -> `POST /api/auth/register`). Tasdiqlanmagan raqam bilan hisob ochib bo'lmaydi.
- **Kirish ID bilan.** Tizim har bir foydalanuvchiga 6 xonali takrorlanmas ID beradi; admin ham, xodim ham `ID + parol` bilan kiradi.
  (Eski hisoblar migratsiyadan keyin ID oladi; ular o'tish davrida telefon raqami bilan ham kira oladi.)
- Admin `POST /api/staff {name}` bilan xodim qo'shadi: **tizim ID va vaqtinchalik parolni o'zi beradi** (parol faqat shu javobda ko'rinadi).
  Xodim kirgach parolni o'zi o'zgartiradi (`POST /api/auth/password`). Xodim parolni unutsa admin `PATCH /api/staff/:id {resetPassword:true}` qiladi.
- **Admin parolini tiklash:** `POST /api/auth/reset/start` -> SMS kod -> `POST /api/auth/reset/confirm` (javobda ID ham qaytadi).
- **Telefonni o'zgartirish:** joriy parol + yangi raqamga SMS kod (`/api/auth/phone/start`, `/phone/confirm`).
- **Hisobni o'chirish:** `POST /api/auth/delete-account {password}`: do'kon, xodimlar va barcha ma'lumot o'chadi.
- Parol almashganda/tiklanganda eski tokenlar bekor bo'ladi. 8 ta xato urinishdan keyin hisob 15 daqiqaga bloklanadi.
- **Izolyatsiya:** `shop_id` har so'rovda bazadagi foydalanuvchi qatoridan olinadi (mijoz yuborgan ma'lumotdan emas).
  Har bir so'rov `WHERE shop_id = ?` bilan cheklangan. Boshqa do'kon ID si bilan murojaat qilsangiz 404 qaytadi.
- **Rollar:** `admin` hamma narsa; `seller` faqat sotadi. Sotuvchiga tannarx (`cost`), foiz (`pct`), foyda
  server tomonida umuman yuborilmaydi. Narx, tannarx va qoldiq tekshiruvi serverda.
- **Sotuvni bekor qilish** (`POST /api/sales/:id/void`): mahsulotlar omborga qaytadi, shu sotuvning qarzi (bo'lsa) o'chadi, sotuv hisobotlardan chiqadi.
  Sotuv bazadan o'chmaydi: kim va qachon bekor qilgani saqlanadi (admin `GET /api/sales?voided=1` bilan tarixni ko'radi).
  Admin istalgan sotuvni bekor qiladi. Sotuvchi faqat o'zining sotuvini, `SELLER_VOID_MINUTES` (default 15) daqiqa ichida va qarz bo'yicha to'lov olinmagan bo'lsa (`0` = sotuvchi umuman bekor qila olmaydi).
- Sotuvchi huquqlari admin sozlamalarida: `sellerEditPrice` (narxni o'zgartirish, default: yo'q),
  `sellerSeeDebts` (qarzdorlarni ko'rish, default: ha).
- O'chirilgan (`active:false`) xodim tokeni darrov ishlamay qoladi.

## API
| Yo'l | Kim | Vazifa |
|---|---|---|
| POST /api/auth/register/start, /register, /login | hamma | SMS kod, do'kon ochish, kirish (id + parol) |
| POST /api/auth/reset/start, /reset/confirm | hamma | admin parolini SMS orqali tiklash |
| POST /api/auth/phone/start, /phone/confirm, /delete-account | admin | raqam almashtirish, hisobni o'chirish |
| GET /api/auth/me, POST /api/auth/password | kirgan | profil / parol almashtirish (yangi token qaytadi) |
| GET, POST /api/staff, PATCH /api/staff/:id | admin | xodimlar (POST {name} -> ID+parol beriladi; PATCH: name, active, resetPassword) |
| GET /api/products?q=&barcode= | hamma | ro'yxat (sotuvchiga tannarxsiz) |
| POST, PUT, DELETE /api/products(/:id), POST /:id/restock | admin | mahsulot boshqaruvi |
| POST /api/sales, GET /api/sales(/:id) | hamma | sotish/savat/nasiya; sotuvchi faqat o'zinikini ko'radi |
| POST /api/sales/:id/void | admin (+sotuvchi, o'ziniki, muddat ichida) | sotuvni bekor qilish (ombor qaytadi, qarz o'chadi) |
| GET /api/debts, POST /:id/pay, GET /:id/payments, POST /api/debts | admin (+sotuvchi, ruxsat bilan) | qarzlar |
| GET, POST, DELETE /api/expenses | admin | xarajatlar |
| GET /api/reports/summary?from=&to=&tz= | admin | kirim, foyda, grafik, reyting, qarz, ombor qiymati |
| GET, PUT /api/settings | hamma / admin | sozlamalar |
| GET /api/ads?placement=home | kirgan | reklamalar |
| GET, POST, PUT, DELETE /api/super/ads | faqat siz | `x-super-key: <SUPER_KEY>` sarlavhasi bilan |

Sotuv: `POST /api/sales {customer, items:[{productId, qty, price?}], credit:{paidNow, phone, due}}`

## Bepul serverga qo'yish
1. Kodni GitHub'ga yuklang, Render/Railway/Fly kabi hostingda "Web Service" oching (Dockerfile bor).
2. Env: `JWT_SECRET`, `SUPER_KEY`, `NODE_ENV=production`, `TRUST_PROXY=1`, **SMS:** `ESKIZ_EMAIL`, `ESKIZ_PASSWORD` (pastga qarang).
3. **Muhim:** ko'p bepul hostinglarda disk doimiy emas, SQLite fayl yo'qolishi mumkin.
   Shuning uchun bepul tashqi PostgreSQL oching va `DATABASE_URL` ga yozing. Jadvallar server yonganda o'zi yaratiladi.
   (Bepul tariflar shartlari o'zgarib turadi, tanlashdan oldin tekshiring.)

## SMS sozlash (majburiy: ro'yxatdan o'tish va parol tiklash SMS kod bilan ishlaydi)
Hozir [Eskiz.uz](https://eskiz.uz) qo'llab-quvvatlanadi. Env: `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, ixtiyoriy `ESKIZ_FROM` (default `4546`)
va `SMS_TEMPLATE` (`{code}` o'rniga kod qo'yiladi). Eskiz'da SMS matni shabloni oldindan tasdiqlanadi: `SMS_TEMPLATE` ni o'sha matnga moslang.
SMS sozlanmasa production'da ro'yxatdan o'tish 503 qaytaradi. Sinov uchun `SMS_PROVIDER=console` (kod server logiga yoziladi; productionda xavfli).
Boshqa provayder kerak bo'lsa faqat `src/sms.js` dagi `sendSms` o'zgaradi. Kod 6 xonali, 5 daqiqa amal qiladi, 5 marta xato kiritish mumkin,
qayta yuborish 60 soniyada bir marta, bir raqamga soatiga 5 tadan ko'p emas.
Limitlar bazada hisoblanadi (`sms_log` jadvali), shuning uchun Vercel'da ham ishlaydi: IP bo'yicha `SMS_RATE_LIMIT` (default 10 / 15 daqiqa) va
butun tizim bo'yicha `SMS_DAILY_LIMIT` (default 300 / 24 soat, `0` = cheklovsiz). Kunlik limit Eskiz balansini bot hujumidan himoya qiladi:
tugasa foydalanuvchi "SMS xizmati band" (503) xabarini ko'radi va Vercel Logs'ga ogohlantirish yoziladi. Ko'proq foydalanuvchi bo'lsa limitni oshiring.
Yuborilmagan (Eskiz xato bergan) SMS limitga hisoblanmaydi.

## Pullik serverga o'tish
Kod o'zgarmaydi: yangi serverda shu loyihani (yoki Docker image) ishga tushiring, `DATABASE_URL` ni yangi
Postgres'ga yo'naltiring. Eski bazadan ko'chirish: `pg_dump` / `pg_restore`.

## Frontend (public/index.html)
Frontend endi shu API bilan ishlaydi (eski `localStorage` o'rniga). Interfeys o'sha, o'zgargani:
- Kirish/ro'yxatdan o'tish serverga; admin **Profil → Xodimlar** bo'limidan xodimga login va parol ochadi.
- **Sotuvchi** ko'rinishi: "Kiritish" tabi yo'q; tannarx, foiz, foyda, ombor summasi, grafik, reyting, xarajat va Excel yo'q;
  sotish narxi faqat admin ruxsat bersa o'zgaradi. Bular yashirilgani emas: ma'lumot sotuvchi brauzeriga umuman kelmaydi.
- **Sozlamalar → Xodimlar huquqlari:** narxni o'zgartirish va qarzdorlarni ko'rishni admin yoqadi/o'chiradi.
- **Eski ma'lumot:** agar shu qurilmada eski (localStorage) ma'lumot bo'lsa, admin birinchi kirganda "Serverga ko'chiramizmi?" deb so'raydi
  (faqat bo'sh do'konga, bir marta). Sozlamalarda ham tugma bor.
- PIN, fon va profil rasmi faqat shu qurilmada saqlanadi (serverga yuborilmaydi).
- Reklama: bosh sahifa (`home`) va sotuvlar (`sales`) tagida chiqadi. Qo'shish:
      curl -X POST $URL/api/super/ads -H "x-super-key: $SUPER_KEY" -H "content-type: application/json" \
           -d '{"title":"Aksiya","body":"Matn","placement":"home","link":"https://...","imageUrl":"https://..."}'
- `sw.js` faqat sahifaning o'zini keshlaydi (internet bo'lmasa ham ilova ochiladi). `/api/` so'rovlarini **hech qachon** keshlamaydi (foydalanuvchilar ma'lumoti aralashmasligi uchun).

## Oflayn sotuv
Do'konda internet uzilsa sotish to'xtamaydi:
- Kirgan qurilma oxirgi yuklangan mahsulotlar, sozlamalar va qarzlarni **o'z foydalanuvchisining** kaliti ostida saqlaydi (`oc:<id>`, `om`). Internet bo'lmasa ilova shu nusxa bilan ochiladi. **Yangi kirish (login) internetsiz ishlamaydi**: kamida bir marta onlayn kirgan bo'lish kerak. Token boshqa bo'lsa (boshqa odam kirgan) eski nusxa ishlatilmaydi.
- Sotuv internet yo'qligida qurilmadagi navbatga yoziladi (`oq:<id>`), mahalliy qoldiq kamayadi, yuqorida `📴 Oflayn · N ta sotuv kutmoqda` belgisi chiqadi (bosilsa ro'yxat ochiladi).
- Internet qaytganda (yoki ilova qayta ochilganda, har 30 soniyada) navbat vaqt tartibida o'zi yuboriladi: `POST /api/sales {clientId, offline:true, createdAt, items:[{productId, qty, seen}]}`.
- **Dublikat bo'lmaydi:** har bir sotuvga qurilma noyob `clientId` beradi (`sales.client_id`, migratsiya `005`). Javob yo'lda yo'qolib, sotuv qayta yuborilsa, server avvalgisini qaytaradi (200), ikkinchi marta yozmaydi.
- **Server qoidalari oflayn sotuvda:** narxni server o'zi hisoblaydi (sotuvchi pasaytira olmaydi; admin/ruxsat berilgan sotuvchi bergan narx o'tadi). Tovar mijozga allaqachon berilgan, shuning uchun qoldiq yetmasa ham sotuv yoziladi (qoldiq minusga ketishi mumkin) va javobda `warnings` qaytadi: narx yoki qoldiq farqi foydalanuvchiga ko'rsatiladi. Sotuv vaqti qurilmadagi haqiqiy vaqt (oxirgi 30 kun ichida, kelajakda emas).
- Server rad etsa (masalan mahsulot o'chirilgan) sotuv navbatda **xato bilan qoladi**, avtomatik qayta yuborilmaydi; egasi belgidan ochib ko'radi va o'chiradi yoki "Hozir yuborish" bosadi.
- Hisob o'chirilganda navbat va nusxa ham o'chadi. Oddiy chiqishda (logout) yuborilmagan sotuvlar qurilmada qoladi va shu foydalanuvchi qayta kirganda yuboriladi.
- Cheklovlar: oflayn paytda yangi mahsulot qo'shish, qarz to'lovi, xarajat, sotuvni bekor qilish ishlamaydi (faqat sotuv). Yuborilmagan sotuvlar "Sotildi" tabi va hisobotlarga server qabul qilgandan keyin kiradi. Chek (PDF/Telegram) oflayn sotuv uchun yuborilgandan keyin ochiladi.

## APK (Capacitor)
Frontend serverdan alohida (ilova ichida) bo'lsa, `index.html` boshiga qo'shing:
`window.OMBOR_API_BASE='https://sizning-server.uz'` va serverda `CORS_ORIGIN` ni bo'sh qoldiring yoki ilova manzilini yozing.

## Testlar
`npm test`: `test/smoke.js` (API: izolyatsiya, rollar, nasiya, import) va `test/ui.js` (haqiqiy frontend jsdom ichida,
admin/sotuvchi/boshqa do'kon/ko'chirish). Kamera skaneri va telefon ekrani bu testlarda tekshirilmaydi.

## Keyingi qadamlar
- Haqiqiy telefonda sinash (ayniqsa kamera/skaner, HTTPS hostingda).
- Sotuvni qisman qaytarish (bitta mahsulotni) hozircha yo'q: faqat butun sotuv bekor qilinadi.
- Katta do'konlar uchun: sotuvlar hozir 1000 tadan sahifalab yuklanadi; juda ko'p sotuvda hisobotlarni serverga o'tkazish.
- Yangi sxema o'zgarishlari `src/migrations/002_...js` fayllari orqali qo'shiladi.

## Vercel'ga qo'yish
1. GitHub'ga yuklang, Vercel'da "Add New → Project" qiling (Framework: Other).
2. Storage → Neon (Postgres) ulang: `DATABASE_URL` o'zi qo'shiladi.
3. Env: `JWT_SECRET`, `SUPER_KEY`, `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `SMS_TEMPLATE`. (`NODE_ENV=production` Vercel o'zi qo'yadi.)
4. Deploy. Jadvallar birinchi so'rovda o'zi yaratiladi. `public/` statik, `/api/*` -> `api/index.js`.
Cheklov: Vercel so'rov hajmi ~4.5 MB, shuning uchun juda katta eski zaxirani ko'chirish (`/api/import`) o'tmasligi mumkin.

## Xavfsizlik va kuzatuv
**Kirishni bloklash (brute-force).** Bloklash endi (foydalanuvchi ID + IP) juftligi bo'yicha (`src/lockout.js`, jadval `login_fail`). Bitta IP dan bitta ID ga 15 daqiqada `LOGIN_MAX_FAILS` (8) ta xato bo'lsa, **faqat shu IP** shu ID ga kira olmaydi. Egasi o'z IP sidan kirishda davom etadi: birovning ID sini terib uni to'sib bo'lmaydi. Uyushgan (ko'p IP) hujumga qarshi oxirgi chora: bitta ID ga hamma IP lardan 1 soatda `LOGIN_USER_HOURLY` (60) ta xato bo'lsa, shu ID uchun kirish vaqtincha to'xtaydi (`0` = o'chiq). Admin xodim parolini yangilasa yoki parol SMS bilan tiklansa, bloklar olinadi. IPv6 da butun /64 bitta hisoblanadi. **Vercel'da `TRUST_PROXY=1` bo'lishi shart**, aks holda hamma foydalanuvchi bitta IP bo'lib ko'rinadi.

**Faoliyat tarixi (audit).** Profil → "📜 Faoliyat tarixi" (faqat admin). Yoziladi: mahsulot qo'shish/tahrir (narx, foiz, qoldiq: avvalgi → yangi)/to'ldirish/o'chirish, sotuvchi narxni o'zgartirgan sotuv, oflayn sotuvda qoldiq yetmaganligi, sotuvni bekor qilish (sabab bilan), qarz va to'lov, xarajat, sozlamalar, xodim (qo'shish, parol yangilash, o'chirish), parol/telefon almashtirish. Har yozuvda **kim**, qachon va IP. Tarix faqat o'qiladi (API orqali o'zgartirib/o'chirib bo'lmaydi), parol, token va to'liq telefon yozilmaydi. Tarix yozilmasa ham asosiy amal to'xtamaydi. Tarix **faqat oxirgi 30 kun** saqlanadi: eskilari har kuni avtomatik o'chiriladi (`AUDIT_RETENTION_DAYS`, standart 30; 0 = o'chirmaslik). Tozalash kunlik xizmat vazifasi bilan ishlaydi (Vercel Cron yoki server o'zi, `src/reminders.js`). Oddiy sotuvlar tarixga ikki marta yozilmaydi (ular `sales` jadvalida sotuvchi bilan turadi).

**Xatolarni kuzatish (Sentry).** `SENTRY_DSN` bo'sh bo'lsa o'chiq. Yoqish: sentry.io da Node.js loyihasi oching, DSN ni Vercel'da `SENTRY_DSN` ga qo'ying. Faqat kutilmagan 5xx xatolar va brauzerdagi kutilmagan JS xatolari ketadi (brauzer xatosi `/api/client-error` orqali, brauzerga Sentry skripti yuklanmaydi). Sentry'ga telefon, parol, token, so'rov tanasi va sarlavhalar **yuborilmaydi** (`src/monitor.js` tozalaydi; tozalab bo'lmasa hodisa yuborilmaydi). Kutilgan xatolar (401, 400, 404, 409, 413) ketmaydi.

## Pullik tizim (obuna)

**Qanday ishlaydi**
- Yangi do'kon ro'yxatdan o'tganda **30 kun bepul** sinov oladi (kunlarni o'zgartirish mumkin). Sinov har bir telefon raqamga **bir marta** beriladi: hisobni o'chirib qayta ochsa sinov qaytmaydi.
- Sinovdan keyin tariflar: **1 oy**, **3 oy** va **umrbod**. Umrbod tarif faqat **birinchi 3 ta** xaridorga: 3 ta sotilgach u ro'yxatdan yo'qoladi (hisob o'chirilsa ham joy qaytmaydi; to'lov jarayonidagi odam uchun joy 30 daqiqa ushlab turiladi).
- Obunani **admin** to'laydi, uning **xodimlari** ham shu obunaga bo'ysunadi. Tarif bo'limi (Profil → 💎 Tarif / Premium) faqat adminga ko'rinadi.
- Muddat tugashi bilan hisob **bloklanadi**: ma'lumotlarga kirish yopiladi (402), lekin login ochiq va admin darrov **to'lov oynasiga** tushadi. To'lov tasdiqlangach blok o'zi ochiladi. Login oynasidagi **«💳 Obuna uchun to'lov»** tugmasi ham bor (admin ID si bilan, parolsiz).
- Tugashiga **5 kun va 1 kun** qolganda: ilovada banner + eslatma oynasi, hamda adminning telefoniga SMS.
- Muddat **faqat server vaqti bilan** hisoblanadi, qurilma soatini surish foyda bermaydi. Oflayn ishlaganda soat orqaga surilsa ilova onlayn tekshiruv talab qiladi.
- Muddati tugamasdan to'lansa, qolgan kunlar yo'qolmaydi (yangi muddat eski tugash sanasiga qo'shiladi).
- Obuna tugagan paytda qilingan sotuvlar qurilmada saqlanadi va to'lovdan keyin avtomatik yuboriladi.

**Sozlash (bir marta)**
1. `.env` (Vercel'da Environment Variables) ga `PUBLIC_URL`, `CRON_SECRET` va to'lov tizimi kalitlarini qo'ying (`.env.example` ga qarang).
2. **Payme** (business.payme.uz): kassa yarating, *Endpoint URL* = `PUBLIC_URL/api/pay/payme`. `PAYME_MERCHANT_ID` va `PAYME_KEY` ni qo'ying. Avval **sinov kassa** bilan Payme'ning o'z test sahifasida hamma stsenariyni o'tkazing (`PAYME_TEST=1`, test key), keyin jangovoy kassaga o'ting.
3. **Click** (merchant.click.uz): xizmat yarating, *Prepare URL* = `PUBLIC_URL/api/pay/click/prepare`, *Complete URL* = `PUBLIC_URL/api/pay/click/complete`. `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY` ni qo'ying.
4. Ikkalasidan bittasini sozlasangiz ham bo'ladi: sozlangan usullar tugmalari avtomatik chiqadi.
5. SMS eslatma matnini (`REMIND_SMS_TEMPLATE`) Eskiz'da shablon sifatida tasdiqlating. Vercel'da eslatmalarni `vercel.json` dagi Cron (har kuni) ishga tushiradi, oddiy serverda esa server o'zi har 6 soatda tekshiradi.

**Narxlarni o'zgartirish (egasi paneli)**
- Brauzerda `https://SAYTINGIZ/owner` oching va serveringizdagi `SUPER_KEY` ni kiriting.
- **Tariflar va narxlar** jadvalida har bir tarifning nomi, kuni, narxi, faol/nofaolligini o'zgartirib «Saqlash» bosing. Umrbod tarif uchun «Joylar» (nechta sotiladi) ham shu yerda. «Sinov» qatorida sinov kunlarini o'zgartirasiz (faqat yangi ro'yxatdan o'tganlarga ta'sir qiladi).
- Yangi tarif (masalan 6 oy) qo'shish ham shu yerda.
- Narx o'zgarsa **faqat keyingi to'lovlarga** ta'sir qiladi; allaqachon ochilgan to'lovlar eski narxda qoladi.
- **Do'konlar** bo'limida do'konni qidirib, naqd yoki o'tkazma bilan to'lagan mijozga «Tarif berish» orqali qo'lda tarif/kun berish mumkin. **Oxirgi to'lovlar** va umumiy tushum ham shu yerda.

**Ilovalar (iOS / Android)**
- Ilova ichida raqamli obuna sotish App Store va Google Play qoidalariga tegishli (Apple: In-App Purchase; Google: Play Billing). Qoidalar va hududlar o'zgarib turadi, do'konga yuborishdan oldin joriy shartlarni tekshiring.
- Shu sababli server `PAY_HIDDEN_PLATFORMS` (default `ios`) ro'yxatidagi platformalarda to'lov tugmalarini yashiradi va to'lov yaratishni rad etadi. Ilova `Capacitor.getPlatform()` orqali platformani o'zi aniqlaydi. Android uchun ham yashirmoqchi bo'lsangiz: `PAY_HIDDEN_PLATFORMS=ios,android`.
- To'lov sahifasi Capacitor `@capacitor/browser` plagini bo'lsa ilova ichidagi brauzerda, bo'lmasa tashqi brauzerda ochiladi. Ilova to'lov holatini o'zi tekshirib turadi, foydalanuvchi qaytgach hisob ochiq bo'ladi.

**Ilovani yuklash tugmalari.** Profil → «📲 Ilovani yuklash» (iOS va Android). Ilova do'konga chiqqach Vercel'da `IOS_APP_URL` va `ANDROID_APP_URL` ga to'liq havolani qo'ying (kodni o'zgartirish yoki qayta yuklash shart emas). Bo'sh bo'lsa tugma «Ilova tez orada chiqadi» deydi. Ilovaning o'zida bu tugma ko'rinmaydi.

**Qo'shimcha eslatmalar**
- Soliq cheki (fiskalizatsiya): Payme uchun `PAYME_IKPU` va `PAYME_PACKAGE_CODE` ni to'ldirsangiz chek tavsifi avtomatik yuboriladi. Kodlarni va soliq tartibini buxgalteringiz/Payme bilan aniqlang.
- Payme'dan to'lov qaytarilsa (refund), tegishli obuna kunlari ham ayriladi (umrbod bo'lsa bekor bo'ladi).
- Foydalanuvchi shartlari (oferta), qaytarish siyosati va maxfiylik siyosati sahifalarini tayyorlab qo'ying: to'lov tizimlari va do'konlar ularni talab qiladi.

**Testlar:** `npm test` ichida `test/billing.js` (tarif, bloklash, eslatma, umrbod joylar, egasi API), `test/pay.js` (Payme va Click protokollari), `test/billing_ui.js` (interfeys). Postgres'da sinash: `TEST_DATABASE_URL=postgres://... node test/billing.js`.
