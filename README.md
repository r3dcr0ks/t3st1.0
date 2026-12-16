# CNP Lab

Generator și validator de CNP (cod numeric personal) pentru testare: generare unică sau în bulk (până la 1000),
validare unică sau în bulk. CNP-urile generate sunt fictive, doar pentru teste și exemple.

## Pagini

| Fișier | Ce face |
| --- | --- |
| `index.html` | Generator CNP (sex, dată, țară, județ, număr de ordine) |
| `bulk-cnp-generator.html` | Generare în bulk, cu copiere și descărcare `.txt` |
| `verificare-cnp.html` | Validare + decodare (sex, dată, județ); explicația cifrei de control |
| `verificare-bulk-cnp.html` | Validare mai multor CNP-uri deodată |

## Cum rulează

- **Ca site static** (GitHub Pages, orice hosting, sau deschis din disc): toată logica rulează în browser.
- **Cu backend**: `npm start` pornește `server.js` (Node, fără dependințe) pe `http://localhost:3000`.
  Paginile trimit atunci cererile la server (se văd în DevTools → Network).

```bash
npm start   # site + backend pe http://localhost:3000
npm test    # testele backend-ului
```

### Publicare pe GitHub Pages

Settings → Pages → Source: „Deploy from a branch” → alege branch-ul și folderul `/ (root)` → Save.
Site-ul apare la `https://<utilizator>.github.io/<repo>/`. Dacă adresa diferă de
`https://r3dcr0ks.github.io/t3st1.0/`, actualizează `og:image` din pagini.

Pe telefon, din meniul browserului, „Adaugă pe ecranul principal” îl instalează ca aplicație (`manifest.webmanifest`).

## Structură

| Fișier | Rol |
| --- | --- |
| `js/cnp.js` | Logica CNP (generare, validare, API). Rulează în Node și în browser. |
| `js/app.js` | Interfața paginilor |
| `server.js` | Backend HTTP opțional |
| `css/site.css` | Stiluri proprii, peste Bootstrap 5 (`css/bootstrap.min.css`, `js/bootstrap.bundle.min.js`, licență MIT) |
| `img/` | Logo, favicon, iconițe pentru telefon, imagine de previzualizare |
| `test/` | Teste pentru backend |
| `BACKEND.md` | Analiza backend-ului cnpgenerator.ro, după care e modelat API-ul |

## Origine

API-ul și regulile de validare reproduc comportamentul serverului cnpgenerator.ro, analizat din exterior
(detalii în [BACKEND.md](BACKEND.md)). Interfața, textele și logo-ul sunt proprii; proiectul nu e afiliat cu cnpgenerator.ro.
