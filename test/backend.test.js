// Ruleaza: node test/backend.test.js   (sau: npm test)
// Compara backend-ul local cu raspunsurile capturate de la serverul original (test/raspunsuri-original.json)
// si verifica endpoint-urile aleatoare.
"use strict";
const assert = require("assert");
const path = require("path");
const cnp = require("../js/cnp.js");
const fixtures = require("./raspunsuri-original.json");

let ok = 0, fail = 0;
function test(nume, fn) {
    try { fn(); ok++; } catch (e) { fail++; console.log("FAIL", nume, "\n ", e.message.split("\n").join("\n  ")); }
}

// 1. Exact aceleasi raspunsuri ca serverul original (status + corp, byte cu byte)
for (const f of fixtures) {
    test(`${f.route} ${JSON.stringify(f.request)}`, () => {
        const r = cnp.trateaza(f.route, JSON.stringify(f.request));
        assert.strictEqual(r.status, f.status, "status");
        assert.strictEqual(r.body, f.response, "corp");
    });
}

// 2. Cod serial prea scurt / nenumeric -> eroare 500 (ca originalul)
test("cod scurt -> 500", () => {
    assert.strictEqual(cnp.trateaza("/", JSON.stringify({ Sex: "1", DataNasterii: "1987-04-29", Roman: true, Judet: "42", Cod: "41" })).status, 500);
    assert.strictEqual(cnp.trateaza("/", JSON.stringify({ Sex: "1", DataNasterii: "1987-04-29", Roman: true, Judet: "42", Cod: "abc" })).status, 500);
});

// 3. Generare bulk: numarul cerut, toate valide, ani 1970-1999, prima cifra 1/2/7/8
test("bulk 1000", () => {
    const lista = JSON.parse(cnp.trateaza("/bulk-cnp-generator", JSON.stringify({ Quantity: "1000" })).body);
    assert.strictEqual(lista.length, 1000);
    for (const c of lista) {
        const v = cnp.valideaza(c);
        assert.ok(v.isValid, c);
        assert.ok(v.year >= 1970 && v.year <= 1999, c);
        assert.ok("1278".includes(c[0]), c);
    }
});

// 4. Valorile initiale ale primei pagini sunt valide
test("valori initiale", () => {
    for (let i = 0; i < 100; i++) assert.ok(cnp.valideaza(cnp.valoriInitiale().cnp).isValid);
});

console.log(`${ok} trecute, ${fail} picate`);
process.exit(fail ? 1 : 0);
