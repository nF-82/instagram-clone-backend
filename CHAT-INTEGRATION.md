# Chat va Notifications integratsiyasi

Chat va Notifications asosiy serverga ulangan. `npm run dev` hammasini bir portda ochadi.
Frontdagi `VITE_API_URL` asosiy server manziliga qarashi kerak.

## Mavjud contract
- Barcha quyidagi HTTP route va WebSocket uchun register/login qaytargan JWT ishlatiladi (`userId`).
- `GET /messages`: `{ conversations: [{ user, lastMessage }], blockedUserIds }`, faqat shu userga ko'rinadigan suhbatlar va o'z blok ro'yxati. `lastMessage` media mazmunini qaytarmaydi.
- `GET /messages/:userId`: `{ messages }`, faqat shu userga ko'rinadigan xabarlar, eskisi birinchi.
- `POST /messages/:userId`: `{ text }`, muvaffaqiyat: 201 `{ message }`; bo‘sh/uzun matn, noto‘g‘ri ID va o‘ziga yuborish: 400; user yo‘q: 404.
- `DELETE /messages/conversation/:userId`: eski xabarlarni faqat joriy userdan yashiradi; boshqa user tarixi saqlanadi.
- `GET /notifications`: `{ notifications }`, yangisi birinchi; xabar bildirishnomasida `targetId` xabar IDsi. `comment` turi va post `targetId` ham qo'llanadi.
- `PATCH /notifications/read`: kirgan userning bildirishnomalarini o‘qilgan qiladi.
- Tokensiz yoki yaroqsiz token: 401. Parol javobga chiqmaydi.
- WebSocket: `auth.token`; `message:new` va `notification:new` faqat tegishli user xonasiga.
- Like/follow/comment kodi `src/utils/createNotification.js` ni import qilib `createNotification(user, from, type, targetId)` chaqirishi mumkin. Post sahifasi va izoh yuborish endpointi bu checkoutda hali yo'q.

## Tekshirish
`npm test` alohida vaqtinchalik MongoDB bilan HTTP, WebSocket, ruxsat va userlar orasidagi ajratishni tekshiradi. Haqiqiy bazaga test yozuvi kiritmaydi.


## 2026-12-08 — birlashtirishdan keyingi tekshiruv
- Asosiy backend `npm test`: 3 ta test o‘tdi, 0 xato. Haqiqiy HTTP server + Socket.IO + vaqtinchalik MongoDB ishlatildi; real loyiha bazasiga test ma’lumoti yozilmadi.
- Tekshirildi: register/login tokeni bilan HTTP va WebSocket, userlar ro‘yxati/id, ruxsatsiz tahrirni rad etish, admin tahriri va o‘chirish, noto‘g‘ri/yo‘q id, band username, parol o‘zgargach login, ikki tomonlama chat, bo‘sh/uzun/noto‘g‘ri matn, bildirishnoma tartibi va o‘qilgan qilish, begona userdan ajratish, qayta ulanish, muddati tugagan token, o‘chirilgan userni rad etish.
- Front `npm run build` o‘tdi. `npm run lint` xatosiz, oldingi 5 ta warning qoldi (Home 2, Chat 3).
- Front `src/config.js`: VITE_API_URL berilmasa http://localhost:8000 ishlatiladi; oxirgi slash tozalanadi. Frontda .env yo‘q edi, oldin undefined/users kabi manzil hosil bo‘lardi.
- Asosiy backend .env MONGO_URI baza nomi TASKS.md talabidagi nf82-instagram qilib tuzatildi; maxfiy qiymatlar chiqarilmadi, eski bazadagi ma’lumotlar ko‘chirilmagan yoki o‘chirilmagan.
- Real DB read-only ping: 2 urinishda MongooseServerSelectionError / ReplicaSetNoPrimary; uch serverda ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR. Tuzatishdan keyin baza nomi va JWT mavjudligi tekshirildi. TLS yoki tarmoq kirish muammosining aniq tashqi sababi aniqlanmagan; xavfsizlik tekshiruvlari o‘chirilmagan.
- Jonli UI tekshiruvi bajarilmadi: Computer Use Chrome helper ishga tushmadi (os error 3). Real DB ulanishi va brauzer orqali yakuniy ikki akkaunt sinovi qolgan.
- Testni qaytarish: backendda npm test. Ushbu sessiyada oldindan mavjud lokal MongoDB binary MONGOMS_SYSTEM_BINARY bilan ko‘rsatildi (instagram-clone-backend-chat/node_modules/.cache/mongodb-memory-server/mongod-x64-win32-8.2.6.exe), MONGOMS_VERSION=8.2.6. Bu env bo‘lmasa test paketi binaryni o‘zi yuklashi mumkin.
- Keyingi qadam: MongoDB Atlas/tarmoq TLS kirish holatini tekshirish, so‘ng real DB ping va brauzerda ikki akkaunt bilan chat/notifications sinovi. Atlas sozlamalari bu sessiyada o‘zgartirilmagan. Commit/push qilinmagan.
