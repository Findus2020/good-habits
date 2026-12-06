# Good Habits – Plan

Tägliches Abhaken guter Gewohnheiten, auf Laptop (Browser) und iPhone (Home-Bildschirm-Web-App), mit gemeinsamer Datenbasis.

## Entscheidungen

| Thema | Entscheidung |
|---|---|
| Plattform | Web-App (PWA), auf dem iPhone über „Zum Home-Bildschirm“ |
| Sync | Supabase (kostenlose Cloud-Datenbank), Login mit E-Mail + Passwort |
| Hosting | GitHub Pages (Account Findus2020) |
| Nutzer | nur eine Person |
| Sprache | Deutsch |
| Code | kein Build-Schritt, reines HTML/CSS/JavaScript – keine Installation von Node nötig |

## Funktionen

- **Heute-Ansicht**: alle Gewohnheiten des Tages, Antippen = erledigt. Mit ‹ › zu früheren Tagen, dort nachträglich änderbar.
- **Gewohnheiten verwalten**: anlegen, umbenennen, Startdatum ändern, sortieren, archivieren, löschen.
- **Statistik**: Kalender-Heatmap, aktueller/längster Streak, Quote 7/30 Tage pro Gewohnheit.
- **Erfolge**: Level, XP, Abzeichen.
- **Export/Import** als JSON, Export als CSV.
- **Offline**: Haken werden lokal gespeichert und bei Netz synchronisiert.

## Gamification

- Haken: **+10 XP** (ab 7 Tagen Streak ×1,5, ab 30 Tagen ×2)
- Nicht abgehakt, wenn der Tag vorbei ist (Mitternacht): **−5 XP** pro Gewohnheit – auch wenn gar nicht getrackt wurde
- Perfekter Tag (alles erledigt): **+20 XP**
- XP fallen nie unter 0; Level ergibt sich aus den XP (kann also auch sinken)
- Level 2 ab 150 XP, Level 3 ab 450, Level 4 ab 900 … (Schwelle = 75 · k · (k+1))
- Abzeichen: Erster Schritt, Perfekter Tag, Perfekte Woche/Monat, 7/30/100-Tage-Streak, 100/1000 Haken, Comeback, Level 5/10
- Alles wird aus der Historie berechnet → nachträgliches Abhaken nimmt Strafen automatisch zurück
- Konfetti bei perfektem Tag und Level-Aufstieg

## Gewohnheit gilt ab ihrem Startdatum

Eine Gewohnheit zählt (und bestraft) erst ab ihrem Startdatum (Standard: Tag der Erstellung) und nicht mehr ab dem Tag, an dem sie archiviert wurde.
