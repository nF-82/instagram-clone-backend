# Reels sinovi

Ikkala loyiha papkasida ham `npm ci` bilan paketlarni o'rnating. Backend papkasida `.env.example` dan `.env` nusxasini yarating. `JWT_SECRET` uchun quyidagi buyruq bilan alohida kalit yarating va natijasini `.env` ga yozing.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`MONGO_URI=mongodb://127.0.0.1:27017/nf82-instagram` manzilida lokal MongoDB ishlab turganida backendni ishga tushiring.

```sh
npm run dev
```

Backend lokal `nf82-instagram` bazasiga ikkita demo reelni avtomatik qo'shadi (qayta ishga tushganda dublikat yaratmaydi). MP4 fayllar `public/demo-reels` ichida; yuklangan videolar `uploads` papkasiga yoziladi.

Demo ma'lumotni qayta tekshirish uchun:

```sh
npm run seed:reels
```

Frontend papkasida alohida terminal ochib, `npm run dev` buyrug'ini bajaring. Backend uchun standart manzil `http://localhost:8000`. Boshqa port yoki host ishlatsangiz, frontendning `.env` faylida `VITE_API_URL` ni belgilang va Vite'ni qayta ishga tushiring.

Vite ko'rsatgan manzilda ro'yxatdan o'ting yoki akkauntingizga kiring, so'ng `/reels` sahifasini oching. Videolarni almashtiring, like va izoh qoldiring. «Video qo‘shish» orqali MP4 havolasi yoki fayl bilan reel yarating. O'zingiz joylagan reelni savat tugmasi orqali o'chirishingiz mumkin.
