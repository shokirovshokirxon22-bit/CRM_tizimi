// Pullik tizim bekor qilindi: eski o'rnatishlarda qolgan to'lov jadvallarini o'chiradi (yangi bazada ular yo'q, shunda hech narsa qilmaydi).
// shops.sub_until / plan / lifetime ustunlari ataylab o'chirilmaydi: SQLite'da ustunni o'chirish jadvalni qayta yaratadi va bu
// boshqa jadvallardagi bog'liq ma'lumotlarni (xodimlar, mahsulotlar...) o'chirib yuborishi mumkin. Ustunlar ishlatilmaydi va zarar qilmaydi.
exports.up = async (k) => {
  for (const t of ['sub_reminders', 'payme_tx', 'orders', 'plans', 'trial_phones']) await k.schema.dropTableIfExists(t);
};
exports.down = async () => {};
