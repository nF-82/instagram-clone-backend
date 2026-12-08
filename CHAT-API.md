# Chat va bildirishnomalar API

Barcha HTTP so'rovlar `Authorization: Bearer <token>` talab qiladi. User faqat o'z suhbatlari va bildirishnomalarini oladi.

- `GET /messages` → `{ conversations: [{ user, lastMessage }] }`, oxirgi xabar avval.
- `GET /messages/:userId` → `{ messages: [...] }`, eski xabar avval.
- `POST /messages/:userId` `{ "text": "Salom" }` → `201 { message }`; bo'sh matn yoki noto'g'ri ID: `400`, user topilmasa: `404`.
- `GET /notifications` → `{ notifications: [...] }`, yangi avval.
- `PATCH /notifications/read` → `{ message }`, faqat joriy userning bildirishnomalari.

Socket.IO faqat WebSocket transportidan foydalanadi: ulanish `auth: { token }` bilan tasdiqlanadi. Server `message:new` va `notification:new` hodisalarini tegishli user xonasiga yuboradi. Qayta ulanishda klient HTTP orqali holatni qayta oladi. `createNotification(user, from, type)` boshqa controllerlardan chaqirilishi mumkin.
