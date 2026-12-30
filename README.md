# Berry

Private Finanz-App im Browser. Umsätze werden als Datei importiert oder selbst eingetragen, alles bleibt verschlüsselt auf dem Gerät.

- `src/` Quelltext, `docs/` fertige App (wird über GitHub Pages ausgeliefert), `test/` Tests
- Bauen: `node build.js` (der Name der App steht nur dort)
- Symbol: Vorlage `src/symbol.svg`, daraus `docs/symbol-180.png` und `docs/symbol-512.png`. Bei Änderungen neue Dateinamen vergeben, sonst liefert der Gerätespeicher das alte Symbol.
- Testen: `node --test test/core.test.js` `node test/app.e2e.js <Pfad zu playwright>`, `node test/funktionen.e2e.js <Pfad zu playwright>` und `node test/robust.e2e.js <Pfad zu playwright> <Ordner mit dem docs einer älteren Fassung>` (prüft, dass vorhandene Daten, PIN und Sicherungen ein Update überstehen)

## Privatsphäre

- Keine Server-Komponente, kein Benutzerkonto, keine fremden Bibliotheken, keine Statistik.
- Die Content-Security-Policy sperrt jeden Abruf aus der App (`connect-src 'none'`) und lässt nur genau das eingebaute Skript laufen.
- Gespeichert wird mit AES-GCM 256, der Schlüssel entsteht per PBKDF2 (600.000 Runden) aus dem Passwort. Ohne Passwort sind Daten und Sicherungen nicht lesbar.
- Die sechsstellige PIN entsperrt nur auf dem Gerät, auf dem sie festgelegt wurde. Nach 5 Fehlversuchen wird sie gelöscht und das Passwort ist nötig. Wer den Gerätespeicher auslesen kann, könnte eine PIN schneller durchprobieren als ein gutes Passwort. Sicherungen schützt deshalb immer das Passwort.
- Der Webspace liefert nur die App-Dateien. Er sieht wie bei jeder Webseite die IP-Adresse beim Laden und bei der Suche nach Updates, aber keine Finanzdaten.
- Andere Seiten unter derselben github.io-Adresse teilen sich im Browser den Speicher mit der App und könnten die PIN ohne Sperre durchprobieren. Unter diesem GitHub-Konto deshalb keine fremden Pages-Seiten veröffentlichen.

Niemals echte Kontoauszüge oder Sicherungen in dieses Repository legen.
