/*
 * Logica CNP rulata in browser.
 * Site-ul original trimite cereri POST catre server (ASP.NET) pentru generare si validare.
 * Aici aceeasi logica (aceleasi reguli, aceleasi mesaje si aceleasi formate JSON) ruleaza local,
 * iar cnpFetch() imita fetch() astfel incat scripturile paginilor raman practic neschimbate.
 */
(function (global) {
    "use strict";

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

    // Codurile folosite la generarea aleatoare (aceleasi ca pe site-ul original: fara sectoarele 7 si 8).
    var JUDETE_GENERARE = Object.keys(JUDETE).filter(function (k) { return k !== "47" && k !== "48"; });

    function pad(n, len) {
        var s = String(n);
        while (s.length < len) s = "0" + s;
        return s;
    }

    function randInt(min, max) { // inclusiv
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function cifraControl(primele12) {
        var suma = 0;
        for (var i = 0; i < 12; i++) suma += parseInt(primele12[i], 10) * parseInt(CONSTANTA[i], 10);
        var rest = suma % 11;
        return rest === 10 ? 1 : rest;
    }

    function esteBisect(an) {
        return (an % 4 === 0 && an % 100 !== 0) || an % 400 === 0;
    }

    function construiesteCnp(s, an, luna, zi, judet, cod) {
        var baza = String(s) + pad(an % 100, 2) + pad(luna, 2) + pad(zi, 2) + judet + cod;
        return baza + cifraControl(baza);
    }

    function cifraSex(masculin, an, roman) {
        if (!roman) return masculin ? 7 : 8;
        if (an < 1900) return masculin ? 3 : 4;
        if (an < 2000) return masculin ? 1 : 2;
        return masculin ? 5 : 6;
    }

    function dataAleatoareAdult() {
        // Persoane de peste 18 ani: intre 1970-01-01 si 1999-12-31.
        var start = Date.UTC(1970, 0, 1);
        var end = Date.UTC(1999, 11, 31);
        var d = new Date(start + Math.floor(Math.random() * ((end - start) / 864e5 + 1)) * 864e5);
        return { an: d.getUTCFullYear(), luna: d.getUTCMonth() + 1, zi: d.getUTCDate() };
    }

    function codAleator() {
        return pad(randInt(1, 999), 3);
    }

    // ---------- "Endpoint-uri" ----------

    // POST /  {Sex, DataNasterii, Roman, Judet, Cod} -> "CNP"
    function genereaza(model) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(model.DataNasterii || "");
        if (!m || !/^\d{3}$/.test(String(model.Cod)) || !JUDETE.hasOwnProperty(model.Judet)) {
            return "Invalid model";
        }
        var an = parseInt(m[1], 10), luna = parseInt(m[2], 10), zi = parseInt(m[3], 10);
        var s = cifraSex(String(model.Sex) === "1", an, model.Roman === true);
        return JSON.stringify(construiesteCnp(s, an, luna, zi, model.Judet, String(model.Cod)));
    }

    // POST /bulk-cnp-generator  {Quantity} -> ["CNP", ...]
    function genereazaBulk(model) {
        var q = parseInt(model.Quantity, 10);
        if (isNaN(q)) return "Invalid model";
        var rezultat = [];
        for (var i = 0; i < q; i++) {
            var d = dataAleatoareAdult();
            var masculin = Math.random() < 0.5;
            var roman = Math.random() < 0.8;
            var judet = JUDETE_GENERARE[randInt(0, JUDETE_GENERARE.length - 1)];
            rezultat.push(construiesteCnp(cifraSex(masculin, d.an, roman), d.an, d.luna, d.zi, judet, codAleator()));
        }
        return JSON.stringify(rezultat);
    }

    function invalid(mesaj) {
        return {
            year: 0, month: 0, day: 0, judet: null, codControl: 0, codPersonal: null,
            sex: 0, isValid: false, message: "CNP-ul nu este valid! " + mesaj
        };
    }

    function valideaza(cnp) {
        cnp = String(cnp == null ? "" : cnp).trim();
        if (!/^\d{13}$/.test(cnp)) {
            var r = invalid("");
            r.message = "CNP-ul trebuie sa contina 13 cifre!";
            return r;
        }
        var s = parseInt(cnp[0], 10);
        if (s < 1 || s > 9) return invalid("Prima cifra trebuie sa fie intre 1 si 9!");

        var yy = parseInt(cnp.substr(1, 2), 10);
        var luna = parseInt(cnp.substr(3, 2), 10);
        var zi = parseInt(cnp.substr(5, 2), 10);
        var judet = cnp.substr(7, 2);
        var cod = cnp.substr(9, 3);
        var control = parseInt(cnp[12], 10);

        var secol;
        if (s === 1 || s === 2 || s === 9) secol = 1900;
        else if (s === 3 || s === 4) secol = 1800;
        else if (s === 5 || s === 6) secol = 2000;
        else secol = yy <= new Date().getFullYear() % 100 ? 2000 : 1900; // 7, 8 (rezidenti)
        var an = secol + yy;

        if (luna < 1 || luna > 12) return invalid("Luna nu este valida!");
        if (zi < 1 || zi > 31) return invalid("Ziua nu este valida!");
        if (luna === 2) {
            if (zi > 29) return invalid("Februarie nu are mai mult de 29 de zile!");
            if (zi === 29 && !esteBisect(an)) return invalid("Anul nu este bisect!");
        }
        if ((luna === 4 || luna === 6 || luna === 9 || luna === 11) && zi === 31) {
            return invalid("Luna nu are mai mult de 30 de zile!");
        }
        if (!JUDETE.hasOwnProperty(judet)) return invalid("Codul judetului nu este valid!");
        if (cifraControl(cnp) !== control) return invalid("Cifra de control nu este corecta!");

        return {
            year: an, month: luna, day: zi, judet: JUDETE[judet], codControl: control,
            codPersonal: cod, sex: s % 2 === 1 ? 1 : 0, isValid: true, message: "CNP-ul este valid!"
        };
    }

    // POST /verificare-cnp  {Cnp} -> {...}
    function verifica(model) {
        return JSON.stringify(valideaza(model.Cnp));
    }

    // POST /verificare-bulk-cnp  {Cnp} -> [{cnp, valid}, ...]
    function verificaBulk(model) {
        var lista = String(model.Cnp || "").split(/[\r\n,]+/)
            .map(function (x) { return x.trim(); })
            .filter(function (x) { return x.length > 0; });
        return JSON.stringify(lista.map(function (c) { return { cnp: c, valid: valideaza(c).isValid }; }));
    }

    var RUTE = {
        "generator": genereaza,
        "bulk-cnp-generator": genereazaBulk,
        "verificare-cnp": verifica,
        "verificare-bulk-cnp": verificaBulk
    };

    // Inlocuitor local pentru fetch(): raspunsul are .json() ca un Response real.
    function cnpFetch(ruta, optiuni) {
        return new Promise(function (resolve) {
            var corp = RUTE[ruta](JSON.parse(optiuni.body));
            resolve({
                ok: true,
                status: 200,
                text: function () { return Promise.resolve(corp); },
                json: function () { return new Promise(function (ok) { ok(JSON.parse(corp)); }); }
            });
        });
    }

    // Valori aleatoare pentru formularul de pe prima pagina (pe site-ul original le pune serverul).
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

    global.cnpFetch = cnpFetch;
    global.CnpLib = {
        valideaza: valideaza,
        cifraControl: cifraControl,
        valoriInitiale: valoriInitiale,
        genereaza: genereaza,
        genereazaBulk: genereazaBulk,
        verificaBulk: verificaBulk
    };
})(typeof window !== "undefined" ? window : globalThis);
