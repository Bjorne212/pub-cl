# pubcl

Barrunda med gåtor och centiliter. Statisk app och ett tillfälligt spelrum på Cloudflare (Worker + Durable Object). Inga konton och ingen databas att koppla in. Varje spel lever i sitt rum och raderas automatiskt 48 timmar efter att det skapades.

## Publicera

1. Installera Node.js 20 eller senare.
2. I den här mappen:
   ```
   npm install
   npx wrangler login
   npx wrangler deploy
   ```
3. Adressen som visas (t.ex. https://bbc.<ditt-namn>.workers.dev) är appen. Eget domännamn kopplas i Cloudflare under Workers > bbc > Settings > Domains.

Allt ryms i Cloudflares gratisnivå.

## Testa lokalt

```
npx wrangler dev
```
Öppna http://localhost:8787 i mobilens webbläsare via datorns IP, eller i datorns webbläsare med mobilvy.

## Filer

- `public/index.html` – sidan och utseendet
- `public/app.js` – appen (värd och lag)
- `public/qrcode.min.js` – ritar QR-koden (qrcodejs 1.0.0 av davidshimjs, MIT-licens)
- `public/_headers` – säkerhetsregler för webbläsaren
- `src/worker.js` – spelrummet: lag, gåtor, beställningar och slag
- `src/riddles.js` – barerna, gåtorna (20 per bar) och dryckesvolymerna
- `src/schedule.js` – vilket lag som är på vilken bar i vilken runda
- `wrangler.jsonc` – Cloudflare-inställningar
