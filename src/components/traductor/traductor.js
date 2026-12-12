/* UI del traductor: vista Traducir (MyMemory) + vista Frases (offline) + overlay Mostrar. */
import { translate, MAX_CHARS, byteLength } from "./translate.js";
import { PHRASE_CATEGORIES } from "./phrases.js";

const root = document.querySelector("[data-traductor]");

if (root) {
    const $ = (sel) => root.querySelector(sel);

    const ERRORS = {
        EMPTY: "Escribí algo para traducir",
        TOO_LONG: "Texto muy largo, probá con una parte",
        OFFLINE: "Sin conexión. Probá con las frases guardadas",
        QUOTA: "Límite diario del traductor alcanzado, usá las frases",
        BAD_RESPONSE: "El traductor no respondió bien, probá de nuevo",
    };

    /* ---------- Vistas ---------- */
    const views = root.querySelectorAll("[data-view]");
    function showView(name) {
        views.forEach((v) => (v.hidden = v.dataset.view !== name));
    }
    root.querySelectorAll("[data-tr-to]").forEach((b) =>
        b.addEventListener("click", () => showView(b.dataset.trTo)),
    );

    /* ---------- Voz ---------- */
    const canSpeak = "speechSynthesis" in window;
    function speak(text, lang) {
        if (!canSpeak || !text) return;
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = lang === "ja" ? "ja-JP" : "es-ES";
        const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
        if (voice) u.voice = voice;
        speechSynthesis.speak(u);
    }

    /* ---------- Mostrar ---------- */
    const show = $("[data-show]");
    const showMain = $("[data-show-main]");
    const showSub = $("[data-show-sub]");
    function openShow(text, lang, sub = "") {
        showMain.textContent = text;
        showMain.lang = lang;
        showSub.textContent = sub;
        show.hidden = false;
    }
    const closeShow = () => (show.hidden = true);
    show.addEventListener("click", closeShow);
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !show.hidden) closeShow();
    });

    /* ---------- Traducir ---------- */
    const input = $("[data-tr-input]");
    const counter = $("[data-tr-counter]");
    const result = $("[data-tr-result]");
    const error = $("[data-tr-error]");
    const go = $("[data-tr-go]");
    const dirBtn = $("[data-tr-dir]");
    const actions = $("[data-tr-actions]");
    const speakBtn = $("[data-tr-speak]");
    let from = "es";
    let to = "ja";

    if (!canSpeak) speakBtn.hidden = true;

    function updateCounter() {
        const n = byteLength(input.value.trim());
        counter.textContent = `${n}/${MAX_CHARS}`;
        counter.classList.toggle("is-over", n > MAX_CHARS);
    }

    function clearResult() {
        result.textContent = "";
        error.textContent = "";
        actions.hidden = true;
    }

    input.addEventListener("input", () => {
        updateCounter();
        // El resultado ya no corresponde al texto: se borra (y no se pisa lo escrito al invertir).
        if (result.textContent) clearResult();
    });

    dirBtn.addEventListener("click", () => {
        [from, to] = [to, from];
        dirBtn.textContent = `${from.toUpperCase()} → ${to.toUpperCase()}`;
        input.lang = from;
        // Lo traducido pasa a ser el texto de entrada, para ir y volver rápido.
        if (result.textContent) input.value = result.textContent;
        updateCounter();
        clearResult();
    });

    go.addEventListener("click", async () => {
        clearResult();
        go.disabled = true;
        go.textContent = "Traduciendo…";
        try {
            const text = await translate(input.value, from, to);
            result.textContent = text;
            result.lang = to;
            actions.hidden = false;
        } catch (e) {
            error.textContent = ERRORS[e.message] ?? ERRORS.BAD_RESPONSE;
        } finally {
            go.disabled = false;
            go.textContent = "Traducir";
        }
    });

    speakBtn.addEventListener("click", () => speak(result.textContent, to));
    $("[data-tr-show]").addEventListener("click", () => openShow(result.textContent, to));

    /* ---------- Frases ---------- */
    const catBox = $("[data-ph-categories]");
    const list = $("[data-ph-list]");

    function renderPhrases(id) {
        const cat = PHRASE_CATEGORIES.find((c) => c.id === id) ?? PHRASE_CATEGORIES[0];
        catBox.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === cat.id)));
        list.replaceChildren(
            ...cat.phrases.map((p) => {
                const li = document.createElement("li");
                li.className = "traductor__phrase";

                const main = document.createElement("button");
                main.type = "button";
                main.className = "traductor__phrase-main";
                main.setAttribute("aria-label", `Mostrar: ${p.es}`);
                // Cómo se escribe → cómo se lee → qué significa y para qué sirve.
                const ja = document.createElement("span");
                ja.className = "traductor__phrase-ja";
                ja.lang = "ja";
                ja.textContent = p.ja;
                const ro = document.createElement("span");
                ro.className = "traductor__phrase-romaji";
                ro.textContent = p.romaji;
                const es = document.createElement("span");
                es.className = "traductor__phrase-es";
                const meaning = document.createElement("strong");
                meaning.textContent = p.es;
                es.append(meaning, `: ${p.note}`);
                main.append(ja, ro, es);
                main.addEventListener("click", () => openShow(p.ja, "ja", `${p.romaji} · ${p.es}`));
                li.append(main);

                if (canSpeak) {
                    const sp = document.createElement("button");
                    sp.type = "button";
                    sp.className = "link";
                    sp.textContent = "Escuchar";
                    sp.addEventListener("click", () => speak(p.ja, "ja"));
                    li.append(sp);
                }
                return li;
            }),
        );
        list.scrollTop = 0;
    }

    catBox.replaceChildren(
        ...PHRASE_CATEGORIES.map((c) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "link";
            b.dataset.cat = c.id;
            b.textContent = c.label;
            b.addEventListener("click", () => renderPhrases(c.id));
            return b;
        }),
    );
    renderPhrases(PHRASE_CATEGORIES[0].id);

    // Sin señal, arrancar directo en las frases.
    showView(navigator.onLine === false ? "phrases" : "translate");
}
