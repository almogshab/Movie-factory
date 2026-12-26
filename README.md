# מפעל הסרטונים (Movie Factory)

אפליקציית Next.js ליצירת סרטונים. שני המנועים, **remotion** ו-**hyperframes**, נתמכים מאחורי ממשק אחיד: `VideoProjectConfig`. בשלב זה מנועי הרינדור הם placeholder בלבד.

## דרישות מערכת

- Node.js 20.9 ומעלה
- FFmpeg (יידרש לרינדור)

## הרצה מקומית

```bash
npm install
cp .env.example .env.local
npm run dev
```

## מבנה התיקיות

```
src/app/                 עמודים ו-API
src/components/          רכיבי UI
src/lib/schema/          סכמת Zod, ברירות מחדל ודוגמה
src/lib/project-store.ts שמירה וטעינה של הגדרות
src/engines/             remotion, hyperframes והממשק המשותף
src/worker/              placeholder לתור עבודות
data/                    דאטה מקומית (לא נכנסת ל-git, נוצרת בזמן ריצה)
```

## שמירה וטעינה

- `POST /api/projects` מאמת ושומר הגדרות ל-`data/projects/<id>.json`
- `GET /api/projects/<id>` טוען אותן מחדש

ה-API ללא אימות ומיועד להרצה מקומית בלבד. `DATABASE_URL` ו-`STORAGE_DIR` שמורים לשלבים הבאים.
