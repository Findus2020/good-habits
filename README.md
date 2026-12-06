# Good Habits

Web-App zum täglichen Abhaken guter Gewohnheiten – auf Laptop und iPhone, mit Sync über Supabase. Details siehe [PLAN.md](PLAN.md).

## Lokal ausprobieren

```powershell
python -m http.server 5173 --directory good-habits
```

Dann http://localhost:5173 öffnen. Ohne Supabase-Zugangsdaten in `js/config.js` speichert die App nur lokal im Browser.

## Einrichtung (einmalig)

### 1. Supabase (Datenbank + Login)

1. Auf https://supabase.com mit GitHub anmelden → **New project** (Name z. B. `good-habits`, Region **Frankfurt**, Datenbank-Passwort beliebig, merken musst du es nicht).
2. Links **SQL Editor** → Inhalt von [`supabase/schema.sql`](supabase/schema.sql) einfügen → **Run**.
3. **Project Settings → API**: `Project URL` und den `anon public`-Schlüssel kopieren und in [`js/config.js`](js/config.js) eintragen (macht Claude für dich).
4. **Authentication → URL Configuration**: als *Site URL* die Adresse der App eintragen (siehe Schritt 2), damit der Bestätigungslink in der Mail funktioniert.
5. In der App ein Konto anlegen, E-Mail bestätigen, anmelden.
6. Danach unter **Authentication → Sign In / Providers** die Option *Allow new users to sign up* ausschalten – dann kann niemand sonst ein Konto anlegen.

### 2. GitHub Pages (Hosting)

Der Code liegt in einem GitHub-Repository; GitHub Pages stellt ihn unter `https://findus2020.github.io/good-habits/` bereit. Updates: Änderungen pushen → nach ca. 1 Minute online; die App lädt die neue Version beim übernächsten Öffnen.

### 3. iPhone

Adresse in **Safari** öffnen → **Teilen** → **Zum Home-Bildschirm**. Einmal anmelden, fertig.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html`, `styles.css` | Seite und Aussehen |
| `js/app.js` | Oberfläche und Bedienung |
| `js/store.js` | Daten, Offline-Speicher, Sync mit Supabase |
| `js/game.js` | XP, Level, Streaks, Abzeichen |
| `js/dates.js` | Datumsfunktionen |
| `sw.js`, `manifest.webmanifest` | Offline-Fähigkeit und Installation als App |
| `supabase/schema.sql` | Datenbanktabellen und Zugriffsregeln |
