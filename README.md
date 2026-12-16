# t3st1.0 — copie statică a cnpgenerator.ro

Recreare a site-ului [cnpgenerator.ro](https://cnpgenerator.ro) (generator și validator de CNP), ca site static:
același HTML, CSS, JS, aceleași imagini și texte, iar pe desktop paginile arată identic cu originalul.

## Pagini

| Fișier | Original |
| --- | --- |
| `index.html` | `/` – Generator CNP |
| `bulk-cnp-generator.html` | `/bulk-cnp-generator` – Generare CNP Bulk (max. 1000) |
| `verificare-cnp.html` | `/verificare-cnp` – Validare CNP |
| `verificare-bulk-cnp.html` | `/verificare-bulk-cnp` – Validare CNP Bulk |
| `contact.html` | `/contact` – Contact |

## Diferențe față de original

- Originalul generează și validează CNP-urile pe server (ASP.NET Core). Aici logica e în `js/cnp.js`, servită de
  `server.js` cu același API (aceleași rute, coduri HTTP și răspunsuri, byte cu byte). Scripturile paginilor sunt
  cele originale, doar `fetch(...)` a fost înlocuit cu `cnpFetch(...)`.
- Feather Icons și jQuery sunt incluse local (`js/`, `lib/`), nu de pe CDN.
- Formularul de contact păstrează validarea, dar nu trimite mesaje (nu există server); reCAPTCHA a fost scos.
- Linkurile sunt relative (`*.html`), deci site-ul merge și deschis direct din disc, și pe GitHub Pages.

## Backend

Cum funcționează serverul original (API, algoritm, ordinea verificărilor, bug-uri): vezi **[BACKEND.md](BACKEND.md)**.

```bash
npm start   # site + backend pe http://localhost:3000 (server.js, fără dependințe)
npm test    # compară backend-ul cu 124 de răspunsuri reale ale serverului original
```

Fără server (de ex. GitHub Pages sau `python3 -m http.server`), paginile rulează aceeași logică direct în browser.

Conținutul, logo-ul și designul aparțin autorilor cnpgenerator.ro (CalculeazaOnline.ro).
