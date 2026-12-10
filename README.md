# Indra Pure — website

Website for **Indra Pure**, the premium packaged drinking water brand of Indra Beverages Pvt. Ltd. Built with Angular 19.

## Run it on your computer
1. Install Node.js 20 or 22.
2. In this folder run `npm install`, then `npm start`.
3. Open http://localhost:4200

## Put it live on GitHub Pages
The production build has been tested (`npm run build:gh` → about 75 KB to download).

**Option A — upload in the browser (no git needed)**
1. Create a new repository on GitHub (for example `indra-pure`). Tick "Add a README" so the repo is not empty.
2. Click **Add file → Upload files** and drag in **everything inside this folder**, including the hidden `.github` folder (it contains the automatic build). Commit to `main`.
3. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab: "Deploy to GitHub Pages" builds and publishes the site in about 2 minutes.
5. Your site is at `https://<your-username>.github.io/<repo-name>/`

**Option B — with git**
```bash
git init
git add .
git commit -m "Indra Pure website"
git branch -M main
git remote add origin https://github.com/<your-username>/indra-pure.git
git push -u origin main
```
Then do steps 3–5 above.

Every later push to `main` updates the site automatically.

**Own domain (e.g. indrapure.com):** in Settings → Pages add the domain under "Custom domain", then add the DNS records GitHub shows you at your domain provider.

Page addresses use `#/` (for example `…/#/products`), so every page opens directly and refreshing never gives a 404, whatever the repository name is.

## Where things are
| What | File |
|---|---|
| Header, home, impact, media, login, register, privacy, disclaimer, footer | `src/app/app.component.html` |
| Shared styles | `src/app/app.component.css` |
| Page logic, sizes list, WhatsApp number | `src/app/app.component.ts` |
| About / Products / Careers / Contact pages | `src/app/<page>/` |
| Logo files | `src/assets/brand/` |
| Cold jar booking page | `src/app/cold-jars/` |
| IndraPure AI chat assistant | `src/app/indra-bot.ts` |
| Bottle photos | `src/assets/images/` |
| Cold jar drawing | `src/assets/bottles/` |

## English / Hindi
The **EN | हिं** toggle in the header switches the whole website, including IndraPure AI, between English and Hindi. The visitor's choice is remembered on their device.
- All Hindi text is in `src/app/i18n.ts` (the `HI` list: English on the left, Hindi on the right).
- To change a Hindi line, edit the right-hand side. If you change English text in a page, update its left-hand side to match, or that line will stay in English.
- Brand names (Indra Pure, IndraPure AI, Indra Beverages) stay in English by design.

## IndraPure AI (chat assistant)
The chat button at the bottom right of every page opens **IndraPure AI** (`src/app/indra-bot.ts`). It:
- takes cold jar bookings by chat (for a function or daily supply), then sends them on WhatsApp or fills the booking form
- estimates jars from the number of guests
- answers common questions (price, delivery and pick-up, bottles, contact) and opens pages
- understands common English and Hinglish phrases ("jar chahiye", "kal", "kitna", "roz")

It runs entirely in the visitor's browser, with no server or API key, so it works on GitHub Pages. To change its answers, edit the text in `answerQuestion()`. Connecting it to a real AI model (such as Claude) needs a small server to keep the API key secret, for example a Cloudflare Worker; that cannot be done safely on GitHub Pages alone.

## Current status
Only **20 L cold jars** are available now (booking page: `#/cold-jars`). Bottles (500 ml to 2 L), co-branded bottles, accounts, media and open roles are marked **Coming soon**. When a product launches, edit `src/app/products/products.component.html` (change its tag to `<span class="tag now">Available now</span>`).

## Logo and artwork
Logo files in `src/assets/brand/` use the same "Indra Pure" lettering as the bottle label:
- `logo.svg` / `logo-white.svg` — header and footer logo
- `logo-full.svg` / `logo-full-white.svg` — logo with "Premium packaged water" line
- `favicon.svg`, `icon-512.png`, `icon-192.png`, `apple-touch-icon.png` — browser and phone icons
- `og-image.jpg` — preview image when the link is shared on WhatsApp/Facebook

Bottle photos are in `src/assets/images/`. The 5 L, 10 L and 20 L refill jar photos are kept in `unused-assets/` for later. The 20 L cold jar is a drawing (`src/assets/bottles/cold-jar-20l.svg`); to use a real photo, save it as a PNG in `src/assets/images/` and change the cold jar `<img src=...>` lines in `app.component.html`, `products.component.html` and `cold-jars.component.html`.

## Still to fill in
- WhatsApp number (cold jar bookings and the contact form are sent here): `whatsapp` in `src/app/app.component.ts` (format `919876543210`). Until then the forms show the message instead of opening WhatsApp.
- Phone number (footer and Contact page)
- X, LinkedIn, Instagram and YouTube links in the footer (Facebook is connected)
- Login and register are demo forms; they need a server before they can save accounts.
- Have the Privacy Policy and Disclaimer text checked before launch.

`unused-assets/` holds images the site does not use; it is not published.
