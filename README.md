# TactiHaifa

- `docs`: האפליקציה שמתקינים מהכתובת במחשב, בטלפון ובאייפד. מתעדכנת לבד בכל שינוי.
- כל השאר: הפרויקט של אפל, להתקנה דרך TestFlight.

לא מעלים לכאן שמות או תמונות של שחקנים.

# TestFlight, לאייפד

אפליקציה של אפל. הלוח ארוז בתוך האפליקציה, והאינטרנט משמש רק לענן של הצוות.
אין צורך במק: GitHub בונה את האפליקציה על מק שלהם.

## חלק א: בדיקה, בלי חשבון של אפל ובלי תשלום
1. נרשמים ב-github.com ויוצרים מאגר חדש: **New repository**, שם `tactical-board`, ולסמן **Private**.
2. בעמוד המאגר: **uploading an existing file**. פותחים את התיקייה הזאת, בוחרים את **כל מה שבפנים** (כולל `.github`) וגוררים.
   אם GitHub דילג על `.github`, יוצרים את שני הקבצים ידנית: **Add file**, **Create new file**, ובשם כותבים `.github/workflows/check.yml` (ואחריו `testflight.yml`).
3. מחכים שכל הקבצים יעלו, ולוחצים **Commit changes**.
4. לשונית **Actions**: הריצה `1 - Check on a simulated iPad` מתחילה לבד. סימן ירוק = נבנה ונפתח. התמונות מחכות למטה תחת **Artifacts**.

## חלק ב: חשבון של אפל
1. נרשמים ב-developer.apple.com/programs ומחכים לאישור.
2. developer.apple.com/account, **Identifiers**, **+**, **App IDs**, **App**. ב-Bundle ID בוחרים **Explicit** וכותבים `com.mhfc.tacticalboard`.
   אם המזהה תפוס, מחליפים אותו גם ב-`TacticalBoard.xcodeproj/project.pbxproj` (מופיע פעמיים).
3. appstoreconnect.apple.com, **Apps**, **+**, **New App**: iOS, שם, עברית, המזהה שיצרנו, ו-SKU חופשי.
4. **Users and Access**, **Integrations**, **App Store Connect API**: יוצרים מפתח בתפקיד **Admin** ומורידים את קובץ ה-`.p8`. אפשר להוריד אותו רק פעם אחת.

## חלק ג: המפתחות ב-GitHub
**Settings**, **Secrets and variables**, **Actions**, **New repository secret**. מכניסים אותם רק שם. לא בצ'אט ולא בקבצים.

| שם | מה מכניסים |
|---|---|
| `APPLE_TEAM_ID` | Team ID, מופיע ב-developer.apple.com/account תחת Membership |
| `APPLE_KEY_ID` | Key ID של המפתח |
| `APPLE_ISSUER_ID` | Issuer ID, מופיע מעל רשימת המפתחות |
| `APPLE_KEY_P8` | כל הטקסט שבתוך קובץ ה-`.p8`, כולל שורות BEGIN ו-END |

## חלק ד: שליחה לצוות
1. **Actions**, `2 - Send to TestFlight`, **Run workflow**.
2. אחרי כמה דקות הגרסה מופיעה ב-App Store Connect, בלשונית **TestFlight**.
3. שם יוצרים קבוצה ומוסיפים את הצוות לפי אימייל. כל אחד מתקין את **TestFlight** מהחנות ומאשר את ההזמנה.

גרסה ב-TestFlight תקפה 90 יום, ולכן הבנייה רצה לבד גם פעם בחודשיים.
