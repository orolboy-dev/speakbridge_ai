# SpeakBridge AI

[O‘zbekcha](#uzbek) | [English](#english)

---

<a id="uzbek"></a>
## 🇺🇿 O‘zbekcha

**SpeakBridge AI** — ingliz tilini o‘rganish, mustaqil mashq qilish va bilim darajasini baholash uchun mo‘ljallangan **Frontend** va **Backend** tizimidan iborat veb-ilova. Loyiha IELTS va CEFR formatiga yaqin mashqlar hamda AI yordamida tahlil qilish imkonini beradi.

### Asosiy imkoniyatlar

* **Reading moduli (B2–C1):**
  * 10 ta matn/hikoya ro‘yxati va har birini alohida ochib ishlash imkoniyati.
  * Har bir matn uchun **10 ta test savoli (MCQ)** (avtomatik tekshiriladi) va **5 ta yozma savol** (AI endpoint orqali yoki lokal fallback tahlil bilan baholanadi).
  * Natijalarni o‘sish grafigiga yuborish.
* **Listening, Writing, Speaking va Mock Exam:**
  * **Listening:** Audio yozuvlarni tinglash, eshitish limiti asosida testlarni ishlash va javoblarni tezkor tekshirish.
  * **Writing:** Topshiriq asosida insho yozish, so‘zlar sonini kuzatish va matn bo‘yicha tahlil hamda tavsiyalar olish.
  * **Speaking:** Savollar va mavzu bo‘yicha ovoz yozish, fikr-mulohaza va yakuniy grammatik xulosa olish.
  * **Mock Exam:** Bir nechta bo‘limni birgalikda sinov imtihoni shaklida ishlash va umumiy natija xulosasini ko‘rish.
* **O‘sish grafigi (`GrowthChart`):**
  * **Listening**, **Reading**, **Writing** va **Speaking** ko‘nikmalarini alohida ranglardagi egri chiziqlar orqali ko‘rsatish.
  * 7 kunlik sikl (`1-kun` → `7-kun`) bo‘yicha ball (`0%–100%`) dinamikasini kuzatish.
* **Interfeys va foydalanuvchi qulayliklari:**
  * Kunduzgi (`Light`) va tungi (`Dark`) rejim o‘rtasida almashish.
  * Foydalanuvchi akkaunti va bo‘limlar bo‘yicha navigatsiya.

### Texnologiyalar steki

* **Frontend:** React, Vite, Tailwind CSS, GSAP (animatsiyalar uchun).
* **Backend:** Node.js / API server va AI baholash endpointlari.
* **Ma’lumotlar:** JSON/server ma’lumotlari (masalan, `backend/data/speakbridge-db.json`).
* **Versiya nazorati va joylashtirish:** Git, GitHub va Vercel.

### Loyiha tuzilmasi

```text
AI/
├── backend/              # Server, API va AI baholash endpointlari
│   └── data/             # Loyiha ma’lumotlari (masalan, speakbridge-db.json)
├── frontend/             # React + Vite interfeysi
│   ├── public/           # Statik fayllar (masalan, logo.png)
│   └── src/
│       ├── components/   # Qayta ishlatiladigan UI komponentlar (GrowthChart, ThemeToggle va b.)
│       ├── context/      # Global holat (masalan, AppContext)
│       ├── data/         # Mashqlar, matnlar va test ma’lumotlari
│       ├── pages/        # Asosiy sahifalar (Home, Auth, Reading, Listening, Writing, Speaking, Mock Exam va b.)
│       └── utils/        # Yordamchi funksiyalar
└── Readme.md             # Loyiha hujjati