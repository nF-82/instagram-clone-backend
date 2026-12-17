# Reels sinovi

Ikkala loyiha papkasida `npm install` bajaring. Backend `.env` faylida umumiy `nf82-instagram` MongoDB bazasi va `JWT_SECRET` ni sozlang. Backend va frontendni alohida terminallarda `npm run dev` bilan ishga tushiring.

Akkauntga kiring va `/reels` sahifasini oching. «Video qo‘shish» orqali internetda ochiladigan to‘g‘ridan-to‘g‘ri HTTP yoki HTTPS MP4 havolasini kiriting. Videolarni almashtiring, like va izoh qoldiring; o‘z reelingizni o‘chirishingiz mumkin.

`POST /reels` token va `Content-Type: application/json` talab qiladi:

```json
{ "video": "https://example.com/video.mp4", "caption": "Video izohi" }
```

Fayl yuklanmaydi. Oldin mahalliy `/uploads/` yoki `/demo-reels/` yo‘li bilan saqlangan reellarni ishlaydigan ommaviy MP4 havola bilan qayta joylash kerak.

Backend tekshiruvi: `node --test tests/reels.test.js`.
