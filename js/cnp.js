/*
 * Backend-ul cnpgenerator.ro, reprodus in JavaScript.
 *
 * Site-ul original (ASP.NET Core, in spatele Cloudflare) are 4 endpoint-uri POST care primesc JSON.
 * Comportamentul de mai jos a fost determinat testand serverul original (black-box):
 * aceleasi reguli, aceleasi mesaje, aceleasi coduri HTTP, inclusiv ciudateniile lui.
 * Vezi BACKEND.md pentru explicatii.
 *
 * Acelasi fisier e folosit:
 *   - in browser: cnpFetch() imita fetch(), deci paginile statice merg fara server;
 *   - in Node:    server.js il incarca si expune API-ul HTTP real.
 */
(function (global) {
    "use strict";

    // Ponderile pentru cifra de control.
    var CONSTANTA = "279146358279";

    var JUDETE = {
        "01": "Alba", "02": "Arad", "03": "Arges", "04": "Bacău", "05": "Bihor",
        "06": "Bistriţa-Năsăud", "07": "Botoşani", "08": "Braşov", "09": "Brăila", "10": "Buzău",
        "11": "Caraş-Severin", "12": "Cluj", "13": "Constanţa", "14": "Covasna", "15": "Dâmboviţa",
        "16": "Dolj", "17": "Galaţi", "18": "Gorj", "19": "Harghita", "20": "Hunedoara",
        "21": "Ialomiţa", "22": "Iaşi", "23": "Ilfov", "24": "Maramureş", "25": "Mehedinţi",
        "26": "Mureş", "27": "Neamţ", "28": "Olt", "29": "Prahova", "30": "Satu Mare",
        "31": "Sălaj", "32": "Sibiu", "33": "Suceava", "34": "Teleorman", "35": "Timiş",
        "36": "Tulcea", "37": "Vaslui", "38": "Vâlcea", "39": "Vrancea",
        "40": "Bucureşti", "41": "Bucureşti - Sector 1", "42": "Bucureşti - Sector 2",
        "43": "Bucureşti - Sector 3", "44": "Bucureşti - Sector 4", "45": "Bucureşti - Sector 5",
        "46": "Bucureşti - Sector 6", "47": "Bucureşti - Sector 7", "48": "Bucureşti - Sector 8",
        "51": "Călăraşi", "52": "Giurgiu", "70": "Universal"
    };

    // Coduri folosite la generarea aleatoare (sectoarele 7 si 8, desfiintate, nu apar).
    var JUDETE_GENERARE = Object.keys(JUDETE).filter(function (k) { return k !== "47" && k !== "48"; });

    // Pentru cifra 7/8 (rezidenti straini) secolul nu e codificat: serverul original
    // considera anii 00-12 ca 20xx si 13-99 ca 19xx.
    var PRAG_SECOL_REZIDENTI = 12;

    // ---------- utilitare ----------

    function pad(n, len) {
        var s = String(n);
        while (s.length < len) s = "0" + s;
        return s;
    }

    function randInt(min, max) { // inclusiv
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    // Suma (cifra_i * pondere_i) pentru primele 12 cifre, modulo 11; restul 10 devine 1.
    // Arunca exceptie daca nu sunt 12 cifre (ca serverul original, care raspunde atunci cu 500).
    function cifraControl(sir) {
        var suma = 0;
        for (var i = 0; i < 12; i++) {
            var c = sir.charAt(i);
            if (!/^\d$/.test(c)) throw new Error("caracter invalid la pozitia " + i);
            suma += parseInt(c, 10) * parseInt(CONSTANTA[i], 10);
        }
        var rest = suma % 11;
        return rest === 10 ? 1 : rest;
    }

    function esteBisect(an) {
        return (an % 4 === 0 && an % 100 !== 0) || an % 400 === 0;
    }

    // Prima cifra: sexul + secolul (sau "rezident strain").
    function cifraSex(masculin, an, roman) {
        if (!roman) return masculin ? 7 : 8;
        if (an < 1900) return masculin ? 3 : 4;
        if (an < 2000) return masculin ? 1 : 2;
        return masculin ? 5 : 6;
    }

    // S + AA + LL + ZZ + JJ + NNN, apoi cifra de control.
    function construiesteCnp(s, an, luna, zi, judet, cod) {
        var baza = String(s) + pad(an % 100, 2) + pad(luna, 2) + pad(zi, 2) + judet + cod;
        return baza + cifraControl(baza);
    }

    function dataAleatoareAdult() {
        // Datele aleatoare sunt intre 1970-01-01 si 1999-12-31 (persoane majore).
        var start = Date.UTC(1970, 0, 1);
        var end = Date.UTC(1999, 11, 31);
        var d = new Date(start + Math.floor(Math.random() * ((end - start) / 864e5 + 1)) * 864e5);
        return { an: d.getUTCFullYear(), luna: d.getUTCMonth() + 1, zi: d.getUTCDate() };
    }

    function codAleator() {
        return pad(randInt(1, 999), 3);
    }

    // ---------- raspunsuri HTTP ----------

    var JSON_T = "application/json; charset=utf-8";
    var TEXT_T = "text/plain; charset=utf-8";
    var HTML_T = "text/html; charset=utf-8";

    // Ca System.Text.Json din .NET: caracterele non-ASCII si cele "sensibile" in HTML sunt scrise ca \uXXXX
    // (de ex. "Bucureşti" -> "Bucure\u015Fti", "+" -> "\u002B"). Dupa JSON.parse rezultatul e identic.
    function json(obj) {
        var body = JSON.stringify(obj).replace(/[\u007f-\uffff<>&'+`]/g, function (c) {
            return "\\u" + ("000" + c.charCodeAt(0).toString(16).toUpperCase()).slice(-4);
        });
        return { status: 200, type: JSON_T, body: body };
    }
    function bad(msg) { return { status: 400, type: TEXT_T, body: msg }; }
    function eroareServer() {
        return { status: 500, type: HTML_T, body: "<!DOCTYPE html><html lang=\"ro\"><body><h1 class=\"text-danger\">Error.</h1>" +
            "<h2 class=\"text-danger\">An error occurred while processing your request.</h2></body></html>" };
    }

    // ---------- endpoint-uri ----------

    // POST /   {Sex, DataNasterii, Roman, Judet, Cod}  ->  "CNP"
    function genereaza(model) {
        model = model || {};
        // Model binding: data trebuie sa fie o data valida, Roman un boolean JSON, Cod prezent.
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(typeof model.DataNasterii === "string" ? model.DataNasterii : "");
        if (!m || (model.Roman !== undefined && typeof model.Roman !== "boolean") ||
            model.Cod === undefined || model.Cod === null) {
            return bad("Invalid model");
        }
        var an = parseInt(m[1], 10), luna = parseInt(m[2], 10), zi = parseInt(m[3], 10);
        var d = new Date(Date.UTC(an, luna - 1, zi));
        if (d.getUTCMonth() !== luna - 1 || d.getUTCDate() !== zi) return bad("Invalid model");

        // Orice altceva decat 1 inseamna feminin. Judetul si codul NU sunt validate:
        // sunt lipite ca text in CNP (de ex. Cod "0411" da un "CNP" de 14 cifre).
        var s = cifraSex(String(model.Sex) === "1", an, model.Roman === true);
        var baza = String(s) + pad(an % 100, 2) + pad(luna, 2) + pad(zi, 2) + String(model.Judet == null ? "" : model.Judet) + String(model.Cod);
        try {
            return json(baza + cifraControl(baza));
        } catch (e) {
            return eroareServer(); // Cod scurt sau nenumeric -> exceptie pe server -> 500
        }
    }

    // POST /bulk-cnp-generator   {Quantity}  ->  ["CNP", ...]
    function genereazaBulk(model) {
        model = model || {};
        var q = model.Quantity === undefined || model.Quantity === null ? 0 : model.Quantity;
        if (!/^\s*-?\d+\s*$/.test(String(q))) return bad("Numarul de CNP-uri este invalid!");
        q = parseInt(q, 10);
        var rezultat = [];
        for (var i = 0; i < q; i++) { // negativ -> lista goala; serverul nu impune maxim (doar pagina: 1000)
            var d = dataAleatoareAdult();
            var masculin = Math.random() < 0.5;
            var roman = Math.random() < 0.8; // ~20% rezidenti straini (7/8)
            var judet = JUDETE_GENERARE[randInt(0, JUDETE_GENERARE.length - 1)];
            rezultat.push(construiesteCnp(cifraSex(masculin, d.an, roman), d.an, d.luna, d.zi, judet, codAleator()));
        }
        return json(rezultat);
    }

    function invalid(mesaj) {
        return {
            year: 0, month: 0, day: 0, judet: null, codControl: 0, codPersonal: null,
            sex: 0, isValid: false, message: mesaj
        };
    }

    // Validarea unui CNP; verificarile sunt in ordinea in care le face serverul original.
    function valideaza(cnp) {
        // Serverul original sterge orice caracter care nu e litera sau cifra (char.IsLetterOrDigit din .NET):
        // spatii, "-", "+", ".", ",", "/", "_" etc. Literele (si cifrele non-ASCII) raman si pica la verificari.
        cnp = String(cnp).replace(/[^\p{L}\p{Nd}]/gu, "");
        if (cnp.length !== 13) return invalid("CNP-ul trebuie sa contina 13 cifre!");
        if (!/^\d{13}$/.test(cnp)) return invalid("CNP-ul trebuie sa contina doar cifre!");

        var s = parseInt(cnp[0], 10);
        if (s < 1 || s > 9) return invalid("CNP-ul nu este valid! Prima cifra trebuie sa fie intre 1 si 9!");

        var aa = parseInt(cnp.substr(1, 2), 10);
        var luna = parseInt(cnp.substr(3, 2), 10);
        var zi = parseInt(cnp.substr(5, 2), 10);
        var judet = cnp.substr(7, 2);
        var cod = cnp.substr(9, 3);
        var control = parseInt(cnp[12], 10);

        var secol;
        if (s === 1 || s === 2 || s === 9) secol = 1900;
        else if (s === 3 || s === 4) secol = 1800;
        else if (s === 5 || s === 6) secol = 2000;
        else secol = aa <= PRAG_SECOL_REZIDENTI ? 2000 : 1900; // 7, 8
        var an = secol + aa;

        if (luna < 1 || luna > 12) return invalid("CNP-ul nu este valid! Luna nu este valida!");
        if (zi < 1 || zi > 31) return invalid("CNP-ul nu este valid! Ziua nu este valida!");
        if (luna === 2) {
            if (zi > 29) return invalid("CNP-ul nu este valid! Februarie nu are mai mult de 29 de zile!");
            if (zi === 29 && !esteBisect(an)) return invalid("CNP-ul nu este valid! Anul nu este bisect!");
        }
        if ((luna === 4 || luna === 6 || luna === 9 || luna === 11) && zi === 31) {
            return invalid("CNP-ul nu este valid! Luna nu are mai mult de 30 de zile!");
        }
        if (!JUDETE.hasOwnProperty(judet)) return invalid("CNP-ul nu este valid! Codul judetului nu este valid!");
        if (cifraControl(cnp) !== control) return invalid("CNP-ul nu este valid! Cifra de control nu este corecta!");

        return {
            year: an, month: luna, day: zi, judet: JUDETE[judet], codControl: control,
            codPersonal: cod, sex: s % 2 === 1 ? 1 : 0, isValid: true, message: "CNP-ul este valid!"
        };
    }

    function gol(x) { return x === undefined || x === null || String(x).trim() === ""; }

    // POST /verificare-cnp   {Cnp}  ->  {year, month, day, judet, codControl, codPersonal, sex, isValid, message}
    function verifica(model) {
        model = model || {};
        if (gol(model.Cnp)) return bad("Dimensiune invalida a CNP-ului!");
        return json(valideaza(model.Cnp));
    }

    // POST /verificare-bulk-cnp   {Cnp}  ->  [{cnp, valid}, ...]   (separate prin linie noua sau virgula)
    function verificaBulk(model) {
        model = model || {};
        if (gol(model.Cnp)) return bad("Dimensiune invalida a CNP-ului!");
        var lista = String(model.Cnp).split(/[\n,]/)
            .map(function (x) { return x.trim(); })
            .filter(function (x) { return x.length > 0; });
        return json(lista.map(function (c) { return { cnp: c, valid: valideaza(c).isValid }; }));
    }

    var RUTE = {
        "/": genereaza,
        "/bulk-cnp-generator": genereazaBulk,
        "/verificare-cnp": verifica,
        "/verificare-bulk-cnp": verificaBulk
    };

    // Trateaza o cerere POST: (ruta, corp text) -> {status, type, body}.
    function trateaza(ruta, corp) {
        var handler = RUTE[ruta];
        if (!handler) return { status: 404, type: TEXT_T, body: "Not Found" };
        var model;
        try { model = JSON.parse(corp); } catch (e) { return bad("Invalid model"); }
        if (model === null || typeof model !== "object" || Array.isArray(model)) return bad("Invalid model");
        return handler(model);
    }

    // Inlocuitor pentru fetch() folosit de pagini.
    // Daca site-ul e servit de server.js, cererea merge la backend-ul real (se vede in DevTools > Network).
    // Pe hosting static (GitHub Pages, file://, python -m http.server) nu exista backend,
    // asa ca raspunsul e calculat local, cu exact aceeasi logica.
    // Daca nu exista backend, tinem minte (pe durata sesiunii) ca sa nu mai incercam la fiecare cerere.
    function faraServer(seteaza) {
        try {
            if (seteaza) sessionStorage.setItem("cnpFaraServer", "1");
            return sessionStorage.getItem("cnpFaraServer") === "1";
        } catch (e) { return !!seteaza; }
    }

    function raspunsLocal(ruta, optiuni) {
        var r = trateaza(ruta, optiuni.body);
        return {
            ok: r.status >= 200 && r.status < 300,
            status: r.status,
            text: function () { return Promise.resolve(r.body); },
            json: function () { return new Promise(function (ok) { ok(JSON.parse(r.body)); }); }
        };
    }

    function cnpFetch(ruta, optiuni) {
        var local = function () { faraServer(true); return raspunsLocal(ruta, optiuni); };
        if (!faraServer() && typeof fetch === "function" && typeof location !== "undefined" && /^https?:$/.test(location.protocol)) {
            // URL relativ, ca sa mearga si cand site-ul sta intr-un subfolder (ex. GitHub Pages: /t3st1.0/)
            var url = ruta === "/" ? "./" : ruta.slice(1);
            return fetch(url, optiuni).then(function (r) {
                return r.headers.get("X-Cnp-Backend") ? r : local();
            }, local);
        }
        return Promise.resolve(local());
    }

    // Valorile aleatoare din formularul primei pagini (pe original le pune serverul in HTML).
    function valoriInitiale() {
        var d = dataAleatoareAdult();
        var judet = JUDETE_GENERARE[randInt(0, JUDETE_GENERARE.length - 1)];
        var cod = codAleator();
        return {
            data: d.an + "-" + pad(d.luna, 2) + "-" + pad(d.zi, 2),
            judet: judet,
            cod: cod,
            cnp: construiesteCnp(cifraSex(true, d.an, true), d.an, d.luna, d.zi, judet, cod)
        };
    }

    var CnpLib = {
        trateaza: trateaza,
        valideaza: valideaza,
        cifraControl: cifraControl,
        valoriInitiale: valoriInitiale,
        JUDETE: JUDETE
    };

    global.cnpFetch = cnpFetch;
    global.CnpLib = CnpLib;
    if (typeof module !== "undefined" && module.exports) module.exports = CnpLib;
})(typeof window !== "undefined" ? window : globalThis);
