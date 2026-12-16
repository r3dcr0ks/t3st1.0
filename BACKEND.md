# How the cnpgenerator.ro backend works

cnpgenerator.ro does not publish its server code. Everything below was worked out **black-box**:
by sending the server ~150 requests (normal, edge-case and malformed) and recording what came back.
The replica in this repo (`js/cnp.js` + `server.js`) reproduces that behaviour, and
`test/raspunsuri-original.json` holds 124 real responses from the original. The replica matches all of
them byte for byte (`npm test`).

Facts are marked **observed** (seen directly in responses) or **inferred** (the most likely explanation
for what was observed).

---

## 1. Stack

| What | Evidence |
| --- | --- |
| **ASP.NET Core**, most likely **Razor Pages** | The error page says *"…setting the ASPNETCORE_ENVIRONMENT environment variable…"*; the contact form has fields named `Input.Email`, `Input.Name` (the Razor Pages `[BindProperty] Input` pattern), a `__RequestVerificationToken`, and jQuery unobtrusive validation with .NET's default English messages ("The Email field is required."). |
| JSON via **System.Text.Json** | Non-ASCII and HTML-sensitive characters come back escaped: `"Bucureşti"` → `"Bucureşti"`, `+` → `+`, `<` → `<`. That's .NET's default `JavaScriptEncoder`. |
| Behind **Cloudflare** | `server: cloudflare`, `cf-ray`, `cf-cache-status: DYNAMIC` headers. |
| No database, no session | No cookies are set, and every response depends only on the request (plus randomness). The site is a stateless calculator. |

## 2. Request flow

```
Browser                                   cnpgenerator.ro (ASP.NET Core)
───────                                   ─────────────────────────────
GET /verificare-cnp  ───────────────────▶ OnGet: render the Razor page (HTML)
                     ◀─────────────────── full HTML page

user clicks "Valideaza CNP"
fetch("", {method: "POST",                OnPost([FromBody] model):
  headers: {Content-Type:                   1. model binding (JSON → C# object)
            application/json},                 fails → 400 "Invalid model" (text/plain)
  body: '{"Cnp":"2990219469000"}'})         2. business logic (generate / validate)
                     ───────────────────▶   3. return JSON (200)
                     ◀───────────────────   unhandled exception → 500 HTML error page
JS writes the result into the page
```

Each page **POSTs JSON to its own URL**, so the URL is both the page and its API endpoint.
Only `application/json` is accepted: a form-encoded POST gets `400 Invalid model` (**observed**), which
fits a `[FromBody]` parameter. The JSON POSTs work without an anti-forgery token, so antiforgery is off
for these handlers (**observed**).

## 3. The API

| Endpoint | Request body | Success (200) | Errors |
| --- | --- | --- | --- |
| `POST /` | `{"Sex":"1","DataNasterii":"1987-04-29","Roman":true,"Judet":"42","Cod":"041"}` | `"1870429420417"` (a JSON string) | `400 Invalid model` · `500` HTML page |
| `POST /bulk-cnp-generator` | `{"Quantity":"10"}` | `["2740325230278", …]` | `400 Numarul de CNP-uri este invalid!` |
| `POST /verificare-cnp` | `{"Cnp":"2990219469000"}` | `{"year":1999,"month":2,"day":19,"judet":"Bucureşti - Sector 6","codControl":0,"codPersonal":"900","sex":0,"isValid":true,"message":"CNP-ul este valid!"}` | `400 Dimensiune invalida a CNP-ului!` |
| `POST /verificare-bulk-cnp` | `{"Cnp":"cnp1\ncnp2,cnp3"}` | `[{"cnp":"cnp1","valid":true}, …]` | `400 Dimensiune invalida a CNP-ului!` |
| `POST /contact` | classic form post + reCAPTCHA | — | (not reproduced: needs mail + their reCAPTCHA key) |

An invalid CNP is **still a 200**, with `isValid:false`, all other fields zeroed/null, and the reason in `message`.

You can try them against this repo's backend:

```bash
node server.js     # http://localhost:3000
curl -X POST localhost:3000/verificare-cnp -H 'Content-Type: application/json' -d '{"Cnp":"2990219469000"}'
```

## 4. What a CNP is: `S AA LL ZZ JJ NNN C`

| Position | Meaning |
| --- | --- |
| `S` (1) | sex + century: **1/2** = male/female 1900–1999 · **3/4** = 1800–1899 · **5/6** = 2000–2099 · **7/8** = male/female foreign resident · **9** = foreigner |
| `AA LL ZZ` (2–7) | year (last 2 digits), month, day of birth |
| `JJ` (8–9) | county code: 01–46, 51 (Călăraşi), 52 (Giurgiu), 47/48 (former Bucharest sectors 7 and 8), 70 ("Universal", assigned centrally) |
| `NNN` (10–12) | serial number, 001–999 (the server accepts 000 too) |
| `C` (13) | check digit |

### Check digit

Multiply the first 12 digits by the weights **2 7 9 1 4 6 3 5 8 2 7 9**, sum the products, take the
remainder mod 11. Remainder 10 → check digit **1**; otherwise the remainder **is** the check digit.

Worked example, `2990219469000`:

```
CNP     2  9  9  0  2  1  9  4  6  9  0  0
weight  2  7  9  1  4  6  3  5  8  2  7  9
prod    4 63 81  0  8  6 27 20 48 18  0  0   sum = 275
275 mod 11 = 0  → check digit 0  ✓ (the 13th digit is 0)
```

In code: `cifraControl()` in `js/cnp.js`.

## 5. Generator: `POST /`

1. **Model binding** (→ `400 Invalid model` on failure):
   - `DataNasterii` must be a real date (`""`, `"1987-02-30"` → 400);
   - `Roman` must be a JSON boolean (`"true"` as a string → 400);
   - `Cod` must be present.
2. **First digit**: `Roman:false` → `7` if male, else `8`. Otherwise by year: <1900 → 3/4,
   1900–1999 → 1/2, ≥2000 → 5/6. "Male" means `Sex == 1`. Anything else (`0`, `5`, missing) counts as female.
3. **Concatenate** `S + yy + mm + dd + Judet + Cod` as **plain text**, then append the check digit
   computed from the first 12 characters.

What the generator does **not** check (**observed**; these are bugs on the original):

| Input | Result |
| --- | --- |
| `Judet:"99"` (no such county) | `"1870429990410"`: an "invalid" CNP generated without complaint |
| `Cod:"0411"` (4 digits) | `"18704294204117"`: a **14-digit** CNP |
| `Cod:"41"` or `Cod:"abc"` | **500** error page: an unhandled exception, most likely the check-digit loop hitting a missing or non-digit character (**inferred**) |

The page itself avoids these through the HTML form (dropdown, `pattern=\d{3}`). The server trusts the client.

**Random values on the home page** (date, county, serial and the CNP shown on load) are rendered into
the HTML by the server on each GET (**observed**: they change on every reload). The replica sets them
with JavaScript at load time (`valoriInitiale()`).

## 6. Bulk generator: `POST /bulk-cnp-generator`

- `Quantity` is parsed as an integer: `"abc"` → `400 Numarul de CNP-uri este invalid!`; missing → `[]`;
  negative → `[]`.
- **No server-side maximum** (**observed**: `1001` returns 1001 CNPs). The 1000 limit exists only in the
  HTML `<input max=1000>`, so anyone can ask the server for a huge number.
- Each CNP is random (**inferred** from statistics on 1000 samples):
  - birth date uniform over **1970-01-01 … 1999-12-31** (adults, as the page promises);
  - ~80% Romanian (first digit 1/2), ~20% foreign resident (7/8), 50/50 male/female;
  - county uniform over all codes except 47/48 (so 70 "Universal" is included);
  - serial 001–999.

## 7. Validator: `POST /verificare-cnp`

The checks run **in this order**, and the first failure is the answer:

| # | Check | Message |
| --- | --- | --- |
| 0 | `Cnp` missing / empty / whitespace | **400** `Dimensiune invalida a CNP-ului!` (text, not JSON) |
| 1 | **Strip every character that is not a letter or digit** (`char.IsLetterOrDigit`): spaces, `- + . , / _ * # € ²`… | — |
| 2 | length ≠ 13 | `CNP-ul trebuie sa contina 13 cifre!` |
| 3 | contains anything other than 0–9 (letters, `ă`, a fullwidth `８`) | `CNP-ul trebuie sa contina doar cifre!` |
| 4 | first digit is 0 | `CNP-ul nu este valid! Prima cifra trebuie sa fie intre 1 si 9!` |
| 5 | month not 1–12 | `… Luna nu este valida!` |
| 6 | day not 1–31 | `… Ziua nu este valida!` |
| 7 | February, day > 29 | `… Februarie nu are mai mult de 29 de zile!` |
| 8 | 29 February in a non-leap year (Gregorian rules: 1900 no, 2000 yes) | `… Anul nu este bisect!` |
| 9 | 31st in April / June / Sept / Nov | `… Luna nu are mai mult de 30 de zile!` |
| 10 | county not in the list in §4 | `… Codul judetului nu este valid!` |
| 11 | check digit wrong | `… Cifra de control nu este corecta!` |

Step 1 is why `"1870-429-420417"`, `"18704_29420417"` and `"+1870429420417"` are all **valid**, while
`"+870429420417"` (12 digits once `+` is dropped) fails with *"13 cifre"*.

On success:

- **Century**: 1/2/9 → 19xx, 3/4 → 18xx, 5/6 → 20xx. For **7/8**, the CNP doesn't encode a century, so the
  server guesses: **00–12 → 20xx, 13–99 → 19xx** (**observed**; the cutoff looks hard-coded and does not
  follow the current year).
- **sex**: 1 if the first digit is odd (1, 3, 5, 7, 9), otherwise 0. So `9` reads as male.
- `judet`: county name; `codPersonal`: the 3-digit serial **as a string** (`"001"`); `codControl`: number.

## 8. Bulk validator: `POST /verificare-bulk-cnp`

Splits the text on **newline** and **comma** only (`;` and spaces don't split), trims each piece, drops
empty pieces, and runs §7 on each one. The response echoes the original piece (unstripped) with
`valid: true/false`. Empty input → 400. Input of only separators (`"\n,\n"`) → `[]`.

## 9. In this repo

| File | Role |
| --- | --- |
| `js/cnp.js` | All the logic: `genereaza`, `genereazaBulk`, `verifica`, `verificaBulk`, `trateaza(route, body)` → `{status, type, body}`. Runs in Node **and** in the browser. |
| `server.js` | Node HTTP server, no dependencies. Serves the pages (with the original clean URLs) and the 4 POST endpoints. Adds an `X-Cnp-Backend` header. |
| `*.html` + `js/app.js` | The pages (own design, not the original's). They call `cnpFetch(route, …)`: a real HTTP call when served by `server.js` (visible in DevTools → Network). On static hosting (GitHub Pages, `file://`) there is no backend, so `cnpFetch` runs `js/cnp.js` in the browser instead. |
| `test/raspunsuri-original.json` | 124 real request/response pairs captured from cnpgenerator.ro |
| `test/backend.test.js` | `npm test`: replays them against the replica (status + body must be byte-identical), plus checks on the random endpoints |

```bash
npm start     # backend + site on http://localhost:3000
npm test      # 127 passing
```

## 10. Likely shape of the original C# (reconstruction)

This is **inferred** from the behaviour above, not their actual source. It shows how the pieces fit in Razor Pages:

```csharp
public class VerificareCnpModel : PageModel
{
    public void OnGet() { }

    public IActionResult OnPost([FromBody] CnpRequest req)
    {
        if (string.IsNullOrWhiteSpace(req?.Cnp))
            return BadRequest("Dimensiune invalida a CNP-ului!");
        return new JsonResult(CnpValidator.Validate(req.Cnp));
    }
}

static class CnpValidator
{
    const string Weights = "279146358279";

    public static CnpResult Validate(string input)
    {
        var cnp = new string(input.Where(char.IsLetterOrDigit).ToArray());
        if (cnp.Length != 13) return Fail("CNP-ul trebuie sa contina 13 cifre!");
        if (!cnp.All(c => c >= '0' && c <= '9')) return Fail("CNP-ul trebuie sa contina doar cifre!");
        // ... first digit, month, day, February, leap year, 30-day months, county ...
        int sum = 0;
        for (int i = 0; i < 12; i++) sum += (cnp[i] - '0') * (Weights[i] - '0');
        int control = sum % 11 == 10 ? 1 : sum % 11;
        if (control != cnp[12] - '0') return Fail("CNP-ul nu este valid! Cifra de control nu este corecta!");
        // ... build the result
    }
}
```
