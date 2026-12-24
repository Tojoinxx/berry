# Berry

Private Finanz-App im Browser. Umsätze werden als Datei importiert oder selbst eingetragen, alles bleibt verschlüsselt auf dem Gerät.

- `src/` Quelltext, `docs/` fertige App (wird über GitHub Pages ausgeliefert), `test/` Tests
- Bauen: `node build.js` (der Name der App steht nur dort)
- Symbol: Vorlage `src/symbol.svg`, daraus `docs/symbol-180.png` und `docs/symbol-512.png`. Bei Änderungen neue Dateinamen vergeben, sonst liefert der Gerätespeicher das alte Symbol.
- Testen: `node --test test/core.test.js` und `node test/app.e2e.js <Pfad zu playwright>`

## Privatsphäre

- Keine Server-Komponente, kein Benutzerkonto, keine fremden Bibliotheken, keine Statistik.
- Die Content-Security-Policy sperrt jeden Abruf aus der App (`connect-src 'none'`) und lässt nur genau das eingebaute Skript laufen.
- Gespeichert wird mit AES-GCM 256, der Schlüssel entsteht per PBKDF2 (600.000 Runden) aus dem Passwort. Ohne Passwort sind Daten und Sicherungen nicht lesbar.
- Der Webspace liefert nur die App-Dateien. Er sieht wie bei jeder Webseite die IP-Adresse beim Laden und bei der Suche nach Updates, aber keine Finanzdaten.

Niemals echte Kontoauszüge oder Sicherungen in dieses Repository legen.
