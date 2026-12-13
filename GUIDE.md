# دليل العمل على الموقع محليًا

هذا الدليل يشرح كيف تشغّل نسخة محلية من الموقع، تعدّل ما تريد، ترى النتيجة فورًا،
وتنشر بأمان — دون أن تلمس الموقع الحي حتى تختار أنت.

> **المرجع الكامل:** `دليل-الموقع.pdf` في جذر المشروع (37 صفحة): شرح الطرفية وGit
> والنشر، وسيناريوهان كاملان للصور والكتب، وملاحق وقوالب جاهزة. هذا الملف المختصر
> يكفي للعمل اليومي، والكتاب للدراسة والرجوع.

---

## 1. ما الذي توفّره هذه البيئة

| الأمر | ماذا يفعل |
|---|---|
| `npm run dev` | يبني الموقع، يفتح خادمًا محليًا، **ويعيد البناء تلقائيًا** عند أي تعديل |
| `npm run build` | بناء مرة واحدة إلى `dist/` (نفس ما يفعله GitHub Actions) |
| `npm run news` | يحدّث بيانات شريط «نبض المصادر المفتوحة» من مصادره |

لا يوجد أي اعتماد خارجي (`node_modules` فارغ دائمًا). ما تحتاجه هو Node فقط.

---

## 2. المتطلبات

- **Node.js 22 أو أحدث** — تحقّق:

```bash
node --version
```

- Git (مثبّت لديك أصلًا).

---

## 3. التشغيل

**أولًا انتقل إلى مجلد المشروع.** المسار يحتوي مسافة، لذلك يجب وضع علامات تنصيص:

```bash
cd ~/Documents/"Default Project"/bashar-salman.github.io
npm run dev
```

> إن ظهر الخطأ `npm error ENOENT ... package.json` فأنت في مجلد آخر (غالبًا `~`).
> تحقّق بـ `pwd` ثم انتقل إلى المسار أعلاه.

**اختصار اختياري** (مرة واحدة فقط) لتوفير الكتابة:

```bash
echo 'alias site="cd ~/Documents/\"Default Project\"/bashar-salman.github.io"' >> ~/.bashrc
```

بعد إعادة فتح الطرفية أو `source ~/.bashrc`، يكفي:

```bash
site
npm run dev
```

أو بدون npm:

```bash
node scripts/dev.mjs
```

سيظهر لك:

```
  local  http://127.0.0.1:5180/
  arabic http://127.0.0.1:5180/ar/
  no cache, rebuilds on change. Ctrl+C to stop.
```

افتح الرابط في المتصفح. اتركه مفتوحًا أثناء العمل.

**ميزتان مهمتان:**

1. **بلا كاش** — لن ترى نسخة قديمة بعد أي تعديل. (هذه هي المشكلة التي تظهر على GitHub Pages أحيانًا.)
2. **إعادة بناء تلقائية** — عدّل أي ملف، يُعاد البناء في أقل من ثانية، ثم حدّث الصفحة (`F5`).

للإيقاف: `Ctrl + C`.

---

## 4. أين تعدّل ماذا

| ما تريد تغييره | الملف |
|---|---|
| الاسم، عبارة الشريط العلوي، الوصف، الألوان النصية، أزرار الدعم | `content/site.json` |
| روابط صفحة المراجع | `content/resources.json` |
| مصادر الشريط الإخباري (إنجليزية وعربية) | `scripts/fetch-news.mjs` + `data/news.json` |
| المشاريع (بطاقة لكل مشروع) | `content/projects.json` |
| الكتب | `content/books.json` |
| صور المعرض | `content/gallery.json` + `assets/gallery/` |
| مقال/ملاحظة جديدة | `content/notes/<slug>.en.md` و`<slug>.ar.md` |
| الأقسام داخل الرئيسية | `blocks` في `content/pages/home.json` |
| شكل الصفحات (CSS) | `assets/styles.css` |
| ترتيب كتل الصفحة الرئيسية | `content/pages/home.json` |
| بنية HTML | `template/index.html` |

**لا تعدّل `dist/` أبدًا** — يُمسح ويُعاد إنشاؤه في كل بناء.

### مثال: إضافة مشروع

افتح `content/projects.json` وأضف عنصرًا:

```json
{
  "id": "my-new-project",
  "url": "/my-new-project/",
  "repo": "https://github.com/bashar-salman/my-new-project",
  "status": "active",
  "tags": ["Python", "CLI"],
  "name": { "en": "My Project", "ar": "مشروعي" },
  "tagline": { "en": "One line.", "ar": "سطر واحد." }
}
```

احفظ → يُعاد البناء تلقائيًا → حدّث الصفحة. تظهر البطاقة، وتظهر أزرار الفلترة
تلقائيًا عند وجود مشروعين بوسمين مختلفين.

### مثال: إضافة صور للمعرض

1. ضع الصور في `assets/gallery/` (أسماء إنجليزية صغيرة بلا مسافات).
2. أضف عنصرًا لكل صورة في `content/gallery.json`:

```json
{
  "src": "/assets/gallery/desk.webp",
  "alt": { "en": "Two monitors on a wooden desk", "ar": "شاشتان على مكتب خشبي" },
  "caption": { "en": "Desk, 2026", "ar": "المكتب، 2026" }
}
```

الزائر يضغط الصورة فتُفتح بالحجم الكامل، وبجانب الوصف زر «حمّل» ينزّل الملف
الأصلي. `alt` إلزامي (وصف للصورة لقارئات الشاشة) و`caption` اختياري.

### مثال: نشر كتاب

ضع الغلاف والـPDF في `assets/books/`، ثم:

```json
{
  "title": { "en": "Working in the open", "ar": "العمل في العلن" },
  "year": "2026",
  "summary": { "en": "One line.", "ar": "سطر واحد." },
  "cover": "/assets/books/cover.jpg",
  "pdf": "/assets/books/working-in-the-open.pdf",
  "read": "https://example.com/book"
}
```

`read` رابط قراءة خارجي (اختياري)، و`pdf` ملف التحميل (اختياري). حدّ GitHub
ملف واحد 100MB — الكتب الأكبر تُنشر على GitHub Releases ويوضع رابطها في `read`.

---

## 5. تجربة تعديل كبير دون مخاطرة

أنشئ فرعًا تجريبيًا. `main` يبقى سليمًا، والموقع الحي لا يتأثر:

```bash
git switch -c try-new-layout
# عدّل كما تشاء وشاهد النتيجة محليًا
```

- إن أعجبك: `git switch main && git merge try-new-layout`
- إن لم يعجبك: `git switch main && git branch -D try-new-layout`

لا شيء يُنشر إلا عند `git push` على `main`.

---

## 6. النشر

بعد أن تتأكد أن كل شيء يعمل محليًا:

```bash
git add -A
git commit -m "feat: describe the change"
git push
```

GitHub Actions يبني وينشر تلقائيًا. لمتابعة النشر:

```bash
gh run list --limit 1
gh run watch
```

أو من صفحة Actions في المستودع. يستغرق عادة أقل من دقيقة، ثم:

```bash
curl -s https://bashar-salman.github.io/ | grep -o '<title>[^<]*'
```

> ملاحظة: GitHub يخزّن صفحة HTML نحو 10 دقائق. إن رأيت نسخة قديمة، افتح
> `Ctrl + Shift + R` أو أضف `?v=1` إلى الرابط.

---

## 7. الرجوع عند الخطأ

```bash
git log --oneline -5              # آخر التغييرات
git restore content/site.json     # إلغاء تعديل ملف لم تُcommit بعد
git revert <commit>               # عكس commit منشور
```

`git revert` آمن لأنه يضيف commit جديدًا بدل حذف التاريخ — والنشر يتكفّل بالباقي.

---

## 8. استكشاف الأخطاء

| المشكلة | الحل |
|---|---|
| `npm error ENOENT ... package.json` | أنت خارج مجلد المشروع — `cd ~/Documents/"Default Project"/bashar-salman.github.io` |
| `EADDRINUSE` (المنفذ مشغول) | `PORT=5181 npm run dev` |
| البناء فشل | الرسالة تظهر في الطرفية؛ غالبًا فاصلة JSON ناقصة. الموقع المحلي يحتفظ بآخر بناء ناجح |
| الصفحة لا تتحدّث | الخادم يرسل `no-store`؛ تحقّق أنك على المنفذ الصحيح |
| شريط الأخبار فاضي | `npm run news` (حد GitHub المجهول 60 طلبًا/ساعة؛ يمكنك تمرير `GITHUB_TOKEN`) |
| صورة المعرض لا تظهر | المسار يجب أن يبدأ بـ `/assets/gallery/...` |

الخادم المحلي يستمع على `127.0.0.1` فقط — غير مكشوف على الشبكة، وهذا مقصود.

---

## 9. قواعد ذهبية

1. **لا تُعدّل `dist/`** — مخرجات بناء فقط.
2. **لا تضع أسرارًا** (توكنات، كلمات مرور) في أي ملف داخل المستودع.
3. **جرّب محليًا قبل `push`** — كل push إلى `main` يُنشر مباشرة.
4. **المصادر مفتوحة**: أي بيانات جديدة يجب أن يكون لها مصدر قابل للتحقق.
5. عند إضافة ميزة جديدة، حدّث `README.md` إن غيّرت بنية المحتوى.

---

## 10. أوامر مرجعية سريعة

```bash
npm run dev          # تطوير محلي + إعادة بناء تلقائية
npm run build        # بناء للإنتاج في dist/
npm run news         # تحديث شريط الأخبار
git switch -c try-x  # فرع تجريبي
git status           # ماذا تغيّر؟
git diff             # ماذا تغيّر بالتفصيل؟
gh run list          # حالة النشر
```
