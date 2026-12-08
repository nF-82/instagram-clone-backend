# Vazifalar: user API

> **2-bosqich (2026-12-08):** sahifa vazifalari (Home, Chat + Notifications, Reels, Search, Profile) `instagram-clone-front` repo'sidagi [TASKS.md](https://github.com/nF-82/instagram-clone-front/blob/main/TASKS.md) da. Backend qismi ham o'sha yerda yozilgan.

Guruh: nf-82. Berilgan sana: 2026-11-17.

Register, login va `GET /users` tayyor (`src/controllers/userController.js`). Register va login javobida endi `token` ham qaytadi. Endi har biringiz bittadan funksiya yozasiz.

## Kim nima qiladi

| O'quvchi | Vazifa | Controller funksiyasi | API |
|---|---|---|---|
| Umarali | Barcha userlarni olish | `getAllUsers` | `GET /users` (mentor yozdi, namuna sifatida o'qing) |
| Abdujamil | Id bo'yicha userni olish | `getUserById` | `GET /users/:id` |
| Javlon | Userni tahrirlash | `updateUser` | `PUT /users/:id` |
| Mirolim | Userni o'chirish | `deleteUser` | `DELETE /users/:id` |
| Siddiq | Hozircha vazifa yo'q | | |

## Hammaga umumiy talablar

1. Funksiya `src/controllers/userController.js` ichida yoziladi.
2. Funksiya fayl oxiridagi `module.exports` ga qo'shiladi.
3. `src/routes/userRoutes.js` da unga route ochiladi.
4. Javobda parol hech qachon qaytmaydi. Namuna: `register` va `login` funksiyalari.
5. User topilmasa status `404` va `message` qaytadi.
6. Noto'g'ri formatdagi id kelsa (masalan `/users/123`), Mongoose `CastError` xatosini tashlaydi. Uni ushlab `400` qaytaring, aks holda `500` chiqadi.
7. Butun kod `try/catch` ichida bo'ladi, `catch` da xato `console.error(e)` bilan chiqariladi.
8. Xabarlar (`message`) o'zbek tilida.

## Har bir vazifa bo'yicha

### Umarali: `GET /users` (tayyor, namuna)

- Bu route token so'raydi: so'rov sarlavhasida `Authorization: Bearer <token>` bo'lishi kerak. Token register yoki login javobidan olinadi.

- Bazadagi barcha userlarni qaytaradi.
- Muvaffaqiyatli javob: `200`, `{ users: [...] }`.
- Userlar bo'lmasa ham `200` va bo'sh massiv qaytadi, bu xato emas.
- Parollar javobga tushmasligi kerak. Maslahat: Mongoose'da `.select()` metodini o'qib chiqing.

### Abdujamil: `GET /users/:id`

- Id `req.params` dan olinadi.
- Muvaffaqiyatli javob: `200`, `{ user: {...} }`.
- Bunday id li user bo'lmasa: `404`.
- Id formati noto'g'ri bo'lsa: `400`.

### Javlon: `PUT /users/:id`

- Id `req.params` dan, yangi ma'lumotlar `req.body` dan olinadi.
- O'zgartirish mumkin bo'lgan maydonlar: `username`, `fullName`, `email`, `password`, `avatar`.
- Muvaffaqiyatli javob: `200`, `{ message, user }`. `user` yangilangan holatda qaytishi kerak.
- Bunday id li user bo'lmasa: `404`.
- Yangi `username` yoki `email` boshqa userda band bo'lsa: `400`.
- Parol o'zgartirilsa, yangi parol ham `bcrypt.hash` dan o'tishi shart. Aks holda bu user keyin login qila olmaydi.

### Mirolim: `DELETE /users/:id`

- Id `req.params` dan olinadi.
- Muvaffaqiyatli javob: `200`, `{ message }`.
- Bunday id li user bo'lmasa: `404`.
- Id formati noto'g'ri bo'lsa: `400`.

## Tekshirish

Serverni ishga tushiring:

```bash
npm run dev
```

Keyin o'z API'ngizni Postman yoki Thunder Client orqali tekshiring. Har bir holatni sinab ko'ring: to'g'ri so'rov, mavjud bo'lmagan id, noto'g'ri formatdagi id.

Sinov uchun userni `POST /users/register` orqali yarating:

```json
{
  "username": "test_user",
  "fullName": "Test User",
  "email": "test@example.com",
  "password": "123456"
}
```

## Git bilan ishlash

Hammangiz bir xil ikki faylni tahrirlaysiz, shuning uchun to'g'ridan-to'g'ri `main` ga yozmang.

1. Ishni boshlashdan oldin `git pull` qiling.
2. O'z branch'ingizni oching: `git checkout -b <ism>-<vazifa>`, masalan `mirolim-delete-user`.
3. Faqat o'z funksiyangiz va o'z route'ingizni qo'shing, boshqalarning kodiga tegmang.
4. Tayyor bo'lgach push qiling va Pull Request oching.

`.env` fayli GitHub'ga chiqmaydi. Uni mentordan oling, namunasi `.env.example` da.
