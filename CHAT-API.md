# Chat va bildirishnomalar API

Barcha HTTP so'rovlar `Authorization: Bearer <token>` talab qiladi. User faqat o'z suhbatlari va bildirishnomalarini oladi.

- `GET /messages` → `{ conversations: [{ user, lastMessage }], blockedUserIds: [...] }`, faqat joriy userga ko'rinadigan suhbatlar va uning blok ro'yxati, oxirgi xabar avval.
- `GET /messages/:userId` → `{ messages: [...] }`, faqat joriy userga ko'rinadigan xabarlar, eskisi avval.
- `POST /messages/:userId` `{ "text": "Salom" }` → `201 { message }`; bo'sh matn, boshqa suhbatdagi yoki yashirilgan `replyTo`, noto'g'ri ID: `400`, user topilmasa: `404`, rasm 5 MB yoki video 10 MB dan oshsa: `413`. Yangi audio xabar qabul qilinmaydi (`400`); oldingi audio xabarlar tarixda o'qiladi.
- Media uchun `mediaUrl` faqat `http(s)` havola yoki mos `data:image/...;base64,...` / `data:video/...;base64,...` ko'rinishida bo'ladi. Suhbatlar ro'yxatidagi `lastMessage` media faylning base64 mazmunini qaytarmaydi.
- `DELETE /messages/conversation/:userId` → suhbatni faqat joriy userdan yashiradi; yashirilgan eski xabarlarni ID orqali tahrirlash, o'chirish yoki reaksiyalash ham mumkin emas va ular o'qilgan deb belgilanmaydi. Boshqa user tarixi saqlanadi, yangi xabarlar yana ko'rinadi.
- `GET /notifications` → `{ notifications: [{ type, from, targetId, read, ... }] }`, yangi avval. `message` uchun `targetId` xabar IDsi; `like`/`comment` uchun post IDsi.
- `PATCH /notifications/read` → `{ message }`, faqat joriy userning bildirishnomalari.

Socket.IO faqat WebSocket transportidan foydalanadi: ulanish `auth: { token }` bilan tasdiqlanadi. Server `message:new` va `notification:new` hodisalarini tegishli user xonasiga yuboradi. Qayta ulanishda klient HTTP orqali holatni qayta oladi. `createNotification(user, from, type, targetId)` boshqa controllerlardan chaqirilishi mumkin; `comment` turi qabul qilinadi.
