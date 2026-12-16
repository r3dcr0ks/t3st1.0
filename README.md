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

- Originalul generează și validează CNP-urile pe server (cereri POST). Aici aceeași logică rulează în browser,
  în `js/cnp.js`: aceleași reguli, aceleași mesaje de eroare, aceleași formate de răspuns. Scripturile paginilor
  sunt cele originale, doar `fetch(...)` a fost înlocuit cu `cnpFetch(...)`.
- Feather Icons și jQuery sunt incluse local (`js/`, `lib/`), nu de pe CDN.
- Formularul de contact păstrează validarea, dar nu trimite mesaje (nu există server); reCAPTCHA a fost scos.
- Linkurile sunt relative (`*.html`), deci site-ul merge și deschis direct din disc, și pe GitHub Pages.

## Rulare locală

```bash
python3 -m http.server 8000
# apoi deschide http://localhost:8000
```

Conținutul, logo-ul și designul aparțin autorilor cnpgenerator.ro (CalculeazaOnline.ro).
