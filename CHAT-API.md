# Chat va bildirishnomalar API

Barcha HTTP so'rovlar `Authorization: Bearer <token>` talab qiladi. User faqat o'z suhbatlari va bildirishnomalarini oladi.

- `GET /messages` → `{ conversations: [{ user, lastMessage, unreadCount }], blockedUserIds: [...] }`, faqat joriy userga ko'rinadigan suhbatlar va uning blok ro'yxati, oxirgi xabar avval.
- `GET /messages/:userId` → `{ messages: [...] }`, faqat joriy userga ko'rinadigan xabarlar, eskisi avval.
- `POST /messages/:userId` `{ "text": "Salom" }` → `201 { message }`; bo'sh matn, boshqa suhbatdagi yoki yashirilgan `replyTo`, noto'g'ri ID: `400`, user topilmasa: `404`, rasm 5 MB yoki video 10 MB dan oshsa: `413`. Yangi audio xabar qabul qilinmaydi (`400`); oldingi audio xabarlar tarixda o'qiladi.
- Media uchun `mediaUrl` faqat `http(s)` havola yoki mos `data:image/...;base64,...` / `data:video/...;base64,...` ko'rinishida bo'ladi. Suhbatlar ro'yxatidagi `lastMessage` media faylning base64 mazmunini qaytarmaydi.
- `DELETE /messages/conversation/:userId` → suhbatni faqat joriy userdan yashiradi; yashirilgan eski xabarlarni ID orqali tahrirlash, o'chirish yoki reaksiyalash ham mumkin emas va ular o'qilgan deb belgilanmaydi. Boshqa user tarixi saqlanadi, yangi xabarlar yana ko'rinadi.
- `GET /notifications` → `{ notifications: [{ type, from, targetId, read, ... }] }`, yangi avval. `message` uchun `targetId` xabar IDsi; `like`/`comment` uchun post IDsi.
- `PATCH /notifications/read` → `{ message }`, faqat joriy userning bildirishnomalari.

Socket.IO faqat WebSocket transportidan foydalanadi: ulanish `auth: { token }` bilan tasdiqlanadi. Server `message:new` va `notification:new` hodisalarini tegishli user xonasiga yuboradi. Qayta ulanishda klient HTTP orqali holatni qayta oladi. `createNotification(user, from, type, targetId)` boshqa controllerlardan chaqirilishi mumkin; `comment` turi qabul qilinadi.

## Lokal sinov

Frontend va backend uchun mos branchni oling. Node.js 24 bilan har ikki papkada `npm ci` bajaring. Backendda `.env.example` asosida `.env` yarating, `MONGO_URI` va `JWT_SECRET` ni o‘z muhitingizda sozlang. MongoDB ishlayotganida `npm start` bilan serverni oching. `npm test` vaqtinchalik MongoDB ishlatadi va birinchi safar MongoDB binar faylini yuklashi mumkin.

- `GET /messages/:userId?limit=30&before=<messageId>` eski sahifani qaytaradi. Birinchi so‘rovda `before` yuborilmaydi. Javobda `hasMore` bor.
- `chat:ready` ichida `multipart: true` bo‘lsa `POST /messages/:userId` ga `multipart/form-data` yuborish mumkin. `media` fayli, `kind` (image/video), ixtiyoriy `text`, `clientId` va `replyTo`. Rasm 5 MiB, video 10 MiB. JSON ham ishlaydi. Proksi ishlatilsa, so‘rov hajmi cheklovini hisobga oling.
- Matn uchun `message:send` hodisasiga `to`, `text`, `clientId` va ixtiyoriy `replyTo` yuboriladi. Tasdiq `{ status, message }`. HTTP orqali takroriy urinishda o‘sha `clientId` ishlatiladi.
- Qabul qiluvchi `message:new` ichida `sender` (id maydoni `_id`, `username` va `fullName`), `text` va `kind` oladi. `notification:new` alohida hisoblagichni yangilaydi.
