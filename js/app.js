// Logica paginilor. Toate cererile trec prin cnpFetch() (js/cnp.js): backend-ul real daca exista, altfel local.
(function () {
    "use strict";

    var $ = function (sel) { return document.querySelector(sel); };

    function post(ruta, date) {
        return cnpFetch(ruta, {
            method: "POST",
            body: JSON.stringify(date),
            headers: { "Content-Type": "application/json" }
        }).then(function (r) {
            return r.text().then(function (t) {
                if (!r.ok) throw new Error(t.indexOf("<") === 0 ? "Eroare de server (" + r.status + ")" : t);
                return JSON.parse(t);
            });
        });
    }

    function copiaza(text, buton) {
        var gata = function () {
            var vechi = buton.textContent;
            buton.textContent = "Copiat!";
            setTimeout(function () { buton.textContent = vechi; }, 1500);
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).then(gata);
        } else { // fallback (ex. http pe IP local, de pe telefon)
            var t = document.createElement("textarea");
            t.value = text; document.body.appendChild(t); t.select();
            document.execCommand("copy"); document.body.removeChild(t); gata();
        }
    }

    function eroare(el, e) {
        el.innerHTML = "";
        var d = document.createElement("div");
        d.className = "alert alert-danger mb-0";
        d.textContent = e.message || String(e);
        el.appendChild(d);
    }

    // ---------- Generator ----------
    function initGenerator() {
        var form = $("#form-generator");
        if (!form) return;
        var v = CnpLib.valoriInitiale();
        $("#data").value = v.data;
        $("#judet").value = v.judet;
        $("#cod").value = v.cod;
        $("#rezultat").textContent = v.cnp;

        form.addEventListener("submit", function (ev) {
            ev.preventDefault();
            post("/", {
                Sex: $("#sex").value,
                DataNasterii: $("#data").value,
                Roman: $("#tara").value === "true",
                Judet: $("#judet").value,
                Cod: $("#cod").value
            }).then(function (cnp) {
                $("#rezultat").textContent = cnp;
                $("#eroare-generator").textContent = "";
                // cod serial nou pentru urmatoarea generare
                $("#cod").value = ("00" + (Math.floor(Math.random() * 999) + 1)).slice(-3);
            }).catch(function (e) {
                $("#eroare-generator").textContent = e.message;
            });
        });
        $("#copiaza").addEventListener("click", function () { copiaza($("#rezultat").textContent, this); });
    }

    // ---------- Generare bulk ----------
    function initBulk() {
        var form = $("#form-bulk");
        if (!form) return;
        var lista = [];
        form.addEventListener("submit", function (ev) {
            ev.preventDefault();
            post("/bulk-cnp-generator", { Quantity: $("#numar").value }).then(function (date) {
                lista = date;
                var ul = $("#lista");
                ul.innerHTML = "";
                date.forEach(function (c) {
                    var li = document.createElement("li");
                    li.className = "list-group-item cnp-mono";
                    li.textContent = c;
                    ul.appendChild(li);
                });
                $("#numar-rezultate").textContent = date.length + " CNP-uri generate";
                $("#rezultate").classList.remove("d-none");
            }).catch(function (e) { eroare($("#lista"), e); });
        });
        $("#copiaza-tot").addEventListener("click", function () { copiaza(lista.join("\n"), this); });
        $("#descarca").addEventListener("click", function () {
            var a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([lista.join("\n") + "\n"], { type: "text/plain" }));
            a.download = "cnp-uri.txt";
            a.click();
            setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        });
    }

    // ---------- Validare ----------
    function initValidare() {
        var form = $("#form-validare");
        if (!form) return;
        form.addEventListener("submit", function (ev) {
            ev.preventDefault();
            post("/verificare-cnp", { Cnp: $("#cnp").value }).then(function (r) {
                var msg = $("#mesaj");
                msg.textContent = r.message;
                msg.className = "fw-bold fs-5 mb-3 " + (r.isValid ? "text-success" : "text-danger");
                $("#detalii").classList.toggle("d-none", !r.isValid);
                if (r.isValid) {
                    $("#r-sex").textContent = r.sex === 1 ? "Masculin" : "Feminin";
                    $("#r-data").textContent = ("0" + r.day).slice(-2) + "." + ("0" + r.month).slice(-2) + "." + r.year;
                    $("#r-judet").textContent = r.judet;
                    $("#r-cod").textContent = r.codPersonal;
                    $("#r-control").textContent = r.codControl;
                    $("#info-70").classList.toggle("d-none", r.judet !== "Universal");
                }
                $("#rezultat-validare").classList.remove("d-none");
            }).catch(function (e) {
                $("#rezultat-validare").classList.remove("d-none");
                $("#detalii").classList.add("d-none");
                var msg = $("#mesaj");
                msg.textContent = e.message;
                msg.className = "fw-bold fs-5 mb-3 text-danger";
            });
        });
    }

    // ---------- Validare bulk ----------
    function initValidareBulk() {
        var form = $("#form-validare-bulk");
        if (!form) return;
        form.addEventListener("submit", function (ev) {
            ev.preventDefault();
            var ul = $("#lista-validare");
            post("/verificare-bulk-cnp", { Cnp: $("#cnp-uri").value }).then(function (date) {
                ul.innerHTML = "";
                var valide = 0;
                date.forEach(function (x) {
                    if (x.valid) valide++;
                    var li = document.createElement("li");
                    li.className = "list-group-item d-flex justify-content-between align-items-center";
                    var span = document.createElement("span");
                    span.className = "cnp-mono";
                    span.textContent = x.cnp;
                    var badge = document.createElement("span");
                    badge.className = "badge rounded-pill " + (x.valid ? "text-bg-success" : "text-bg-danger");
                    badge.textContent = x.valid ? "Valid" : "Invalid";
                    li.appendChild(span); li.appendChild(badge);
                    ul.appendChild(li);
                });
                $("#sumar").textContent = valide + " valide din " + date.length;
            }).catch(function (e) { $("#sumar").textContent = ""; eroare(ul, e); });
        });
    }

    initGenerator();
    initBulk();
    initValidare();
    initValidareBulk();
})();
