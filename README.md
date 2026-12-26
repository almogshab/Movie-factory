# מפעל הסרטונים (Movie Factory)

אפליקציית Next.js ליצירת סרטוני MP4. שני מנועים, **Remotion** ו-**Hyperframes**, מרנדרים את אותה הגדרה (`VideoProjectConfig`) מאחורי ממשק אחיד: `RenderEngine`.

## דרישות הרצה

- **Node.js 22.19 ומעלה** (דרישה של `@hyperframes/producer`)
- **FFmpeg ו-FFprobe** ב-PATH, כולל `libx264`. בלעדיהם בקשת רינדור מחזירה 503 עם הסבר.
- **Chromium (headless)**:
  - Remotion מוריד `chrome-headless-shell` בעצמו ברינדור הראשון.
  - Hyperframes משתמש בדפדפן ש-`puppeteer` מוריד בזמן `npm install`. אם ההורדה נחסמה: `npx puppeteer browsers install chrome-headless-shell`.
  - לשימוש בדפדפן מקומי בשני המנועים: `CHROME_PATH=/path/to/chrome`. עדיף `chrome-headless-shell`.
- ב-Linux ייתכן שיידרשו ספריות מערכת של Chromium (`libnss3`, `libgbm1` ועוד).

## התקנה והרצה

```bash
npm install
cp .env.example .env.local
npm run dev            # פיתוח
npm run build && npm start   # הרצה רגילה
```

יש להריץ מתיקיית השורש של הפרויקט. הקוד קורא מ-`src/engines/` ומ-`node_modules/` בזמן ריצה.

## עבודה עם שני המנועים

1. פותחים פרויקט ובוחרים **מנוע רינדור** בעורך.
2. לוחצים **צור סרטון (MP4)**. שינויים פתוחים נשמרים אוטומטית.
3. הסטטוס מתעדכן כל 2 שניות: טיוטה ← ממתין בתור ← מרנדר ← מוכן / שגיאה.
4. כשהסרטון מוכן אפשר לצפות בו ולהוריד אותו מהעורך או מדף הבית. הקובץ נשמר ב-`data/outputs/<projectId>.mp4`.

| | Remotion | Hyperframes |
|---|---|---|
| טכנולוגיה | קומפוזיציית React | HTML/CSS + GSAP, ‏`@hyperframes/producer` הרשמי |
| רישוי | [רישיון Remotion](https://remotion.dev/license): חינם ליחידים ולחברות קטנות, אחרת בתשלום | Apache-2.0 (GSAP ברישיון חינמי משלו) |

### התנהגות משותפת

לפני הרינדור מוכנה תיקייה זמנית זהה לשני המנועים (`src/engines/prepare.ts`):

- סרטון בסצנה מושתק, וחוזר בלולאה עד סוף הסצנה.
- מוזיקת הרקע חוזרת בלולאה, והקריינות מתנגנת פעם אחת. שתיהן נחתכות לאורך הסרטון.
- GIF מוצג כתמונה קבועה (הפריים הראשון).
- הפונטים Heebo, ‏Rubik ו-Assistant מוטמעים מקומית (`@fontsource`). Arial ו-Georgia תלויים בפונטים של המערכת, עם נפילה ל-Heebo.
- מעברים: ‏0.6 שניות (או משך הסצנה, אם היא קצרה יותר).

## תור הרינדור

תור בתוך התהליך, עבודה אחת בכל פעם, בלי Redis. המצב נשמר בקובץ הפרויקט. אם השרת נעצר באמצע רינדור, הפרויקט יסומן "שגיאה" בטעינה הבאה ואפשר להפעיל שוב. התור מתאים לתהליך שרת **יחיד** בלבד.

הסרטון המוגמר משקף את ההגדרה ברגע שנלחץ הכפתור. אחרי עריכה צריך לרנדר שוב.

## API

| Method | Path | תיאור |
|---|---|---|
| GET | `/api/projects` | רשימת פרויקטים |
| POST | `/api/projects` | יצירת פרויקט (201, ‏400, ‏409) |
| GET | `/api/projects/<id>` | טעינת פרויקט, כולל `status`, ‏`outputPath`, ‏`renderError` |
| PUT | `/api/projects/<id>` | עדכון. שדות הרינדור נקבעים רק על ידי השרת |
| DELETE | `/api/projects/<id>` | מחיקת הפרויקט והסרטון שלו (204) |
| POST | `/api/projects/<id>/duplicate` | שכפול כטיוטה (201) |
| POST | `/api/projects/<id>/render` | הכנסה לתור (202). ‏404 לא קיים, ‏422 נכס חסר או לא חוקי, ‏503 אין FFmpeg |
| POST | `/api/assets` | העלאת תמונה / וידאו / אודיו (`multipart`, שדה `file`) |
| GET | `/api/assets/<uuid>.<ext>` | הגשת נכס, תומך ב-Range |
| GET | `/api/outputs/<id>.mp4` | הגשת הסרטון ב-stream, תומך ב-Range |

## אבטחה

ה-API ללא אימות ומיועד **להרצה מקומית בלבד**, ולכן אין לחשוף את השרת לרשת.

נכסים מרוחקים (`http/https`) יורדים לקובץ זמני דרך `src/engines/safe-download.ts`, ו-FFmpeg מקבל רק קבצים מקומיים (`protocol_whitelist=file`):

- כתובות מקומיות ופרטיות (IPv4 ו-IPv6) חסומות. הבדיקה נעשית על ה-IP בזמן החיבור, ושוב בכל הפניה (עד 5).
- יש הגבלת גודל (תמונה 10MB, אודיו 30MB, וידאו 100MB) והגבלת זמן (דקה, ולוידאו 5 דקות).
- סוג הקובץ נבדק לפי התוכן. פלייליסטים (`m3u8`, ‏`pls`) נדחים.
- למשיכה מכוונת משירות פנימי: `ALLOW_PRIVATE_ASSET_URLS=true`.

`DATABASE_URL` ו-`STORAGE_DIR` שמורים לשלבים הבאים.

## בדיקות

```bash
npm test
npm run typecheck
```

## מבנה התיקיות

```
src/app/                  עמודים ו-API
src/components/           רכיבי UI
src/lib/schema/           סכמת Zod, ברירות מחדל ודוגמה
src/lib/project-store.ts  שמירה וטעינה של הגדרות
src/engines/              asset-resolver, ‏prepare, ‏shared, ‏remotion/, ‏hyperframes/
src/worker/               תור הרינדור
data/                     דאטה מקומית (לא נכנסת ל-git)
```
