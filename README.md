# TranslatePic — Image Translator

Rasmlar ichidagi matnlarni haqiqiy OCR (Tesseract.js) orqali aniqlab, tanlangan tilga tarjima qiluvchi va tarjimani rasm ustiga asl joylashuvini saqlagan holda joylashtiruvchi veb-platforma.

## Imkoniyatlar
- **Formatlar:** JPG, PNG, WebP rasmlarni yuklash (Drag & Drop, fayl tanlash, `Ctrl+V` buferdan qo'yish va demo rasm).
- **Haqiqiy OCR:** Tesseract.js v5 orqali rasmdagi matn bloklari va aniq koordinatalarini (`bbox`) aniqlash.
- **Ko'p tillilik:** O'zbek (lotin va kirill), Ingliz, Rus, Turk, Nemis, Fransuz, Ispan, Arab, Koreys, Yapon, Xitoy va boshqa tillar.
- **Avtomatik til aniqlash:** Manba tilini avtomatik aniqlash (`auto`).
- **Xavfsiz Backend:** API kalitlar (Google Cloud Translate, DeepL, LibreTranslate) `.env` faylida saqlanadi va brauzerga uzatilmaydi.
- **Aqlli Canvas Editor:** Fon rangini avtomatik olish, matn o'lchamini moslashtirish, matn va fon ranglarini tahrirlash, joylashuvni sudrab o'zgartirish.
- **Ikki tomonlama taqqoslash:** Slayder (Split) va yonma-yon (Side-by-Side) taqqoslash rejimlari.
- **Yuklab olish:** Tayyor rasmni PNG, JPG yoki WebP formatida saqlash.

## Ishga tushirish

```bash
npm install
cp .env.example .env
npm start
```

So'ng brauzerda `http://localhost:3000` manzilini oching.

### API kalitlarini sozlash (ixtiyoriy)
`.env` faylida o'zingiz xohlagan tarjima provayderi kalitini kiriting:
- `GOOGLE_TRANSLATE_API_KEY=...`
- `DEEPL_API_KEY=...`
- `LIBRETRANSLATE_URL=...`

Agar hech qanday kalit kiritilmasa ham, backend real tarjima proksisi orqali darhol ishlaydi.
