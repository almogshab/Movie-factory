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

תור בתוך התהליך, בלי Redis. נעילת קבצים ב-`data/renders/` מבטיחה רינדור אחד בכל פעם גם כששרת ה-web ושרת ה-MCP רצים יחד, על אותו מחשב. אם התהליך שמרנדר נעצר באמצע, הפרויקט יסומן "שגיאה" בטעינה הבאה ואפשר להפעיל שוב.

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

## שרת MCP (עבודה עם AI חיצוני)

אין במערכת צ'אט או חיבור ל-LLM. לקוח AI חיצוני (Claude Desktop, ‏Cursor, ‏Gemini CLI) מתחבר בפרוטוקול MCP ועובד מול אותם `data/projects/` ו-`data/outputs/` ושני המנועים. שרת ה-web לא חייב לרוץ.

כלים: `get_project_schema`, ‏`list_projects`, ‏`get_project`, ‏`create_project`, ‏`update_project`, ‏`duplicate_project`, ‏`delete_project`, ‏`render_project`, ‏`get_render_status`.

### חיבור ב-stdio

מוסיפים לקובץ ההגדרות של הלקוח (נתיב מלא לתיקיית הפרויקט):

```json
{
  "mcpServers": {
    "movie-factory": {
      "command": "npm",
      "args": ["--prefix", "/absolute/path/to/Movie-factory", "run", "--silent", "mcp"]
    }
  }
}
```

| לקוח | קובץ |
|---|---|
| Claude Desktop | `claude_desktop_config.json` (‏Settings ← Developer ← Edit Config) |
| Cursor | `~/.cursor/mcp.json` |
| Gemini CLI | `~/.gemini/settings.json` |

- `--silent` חובה: בלעדיו `npm` כותב ל-stdout ומשבש את הפרוטוקול.
- ב-Windows: ‏`"command": "cmd"`, ‏`"args": ["/c", "npm", "--prefix", ...]`.
- השרת טוען את `.env.local` ו-`.env`, כך ש-`CHROME_PATH` ושאר המשתנים חלים גם עליו.

### HTTP (כבוי כברירת מחדל)

```bash
MCP_AUTH_TOKEN=$(openssl rand -hex 32)   # שמרו אותו, למשל ב-.env.local
MCP_AUTH_TOKEN=$MCP_AUTH_TOKEN npm run mcp -- --http
```

הכתובת היא `http://127.0.0.1:3333/mcp` (Streamable HTTP), ובכל בקשה נדרשת הכותרת `Authorization: Bearer <token>`, אחרת 401. בלי טוקן השרת לא עולה. ב-Gemini CLI:

```json
{ "mcpServers": { "movie-factory": { "httpUrl": "http://127.0.0.1:3333/mcp", "headers": { "Authorization": "Bearer <token>" } } } }
```

ההאזנה מקומית בלבד. לשינוי: `MCP_HTTP_HOST`, ‏`MCP_HTTP_PORT`. אין TLS, ולכן לגישה מרחוק השתמשו במנהרה מאובטחת (SSH או VPN) ולא בחשיפה ישירה.

### כדאי לדעת

- אחרי עריכה דרך MCP לוחצים **רענן מהדיסק** בעורך או בספרייה. שמירה מעורך שלא רוענן תדרוס את שינויי ה-AI.
- נכסים: כתובת `http(s)`, או `/api/assets/<uuid>.<ext>` של קובץ שכבר הועלה דרך הממשק. אין כלי להעלאת קבצים, ונתיבים מקומיים נדחים.
- רינדור רץ בתהליך שקיבל את הבקשה, ועדיין רק אחד בכל פעם (נעילה ב-`data/renders/`). סגירת לקוח ה-AI עלולה לעצור רינדור שהוא התחיל, והפרויקט יסומן "שגיאה".
- קישור ה-MP4 ב-`get_render_status` עובד כששרת ה-web רץ (`APP_URL`, ברירת מחדל `http://localhost:3000`). מוחזר גם נתיב הקובץ.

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
src/mcp/                  שרת MCP (stdio ו-HTTP)
src/lib/project-tools.ts  פעולות הפרויקטים והרינדור של ה-MCP
data/                     דאטה מקומית (לא נכנסת ל-git)
```
