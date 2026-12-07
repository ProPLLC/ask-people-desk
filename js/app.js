/* Ask People desk: UI wiring. State lives in this tab only. */
(function () {
  "use strict";
  var E = window.AP_ENGINE, C = window.AP_CORPUS, V = window.AP_VOICE;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  document.documentElement.classList.add("js");

  // ---------- the one switch for the onboarding tab ----------
  // false removes the tab, its panel, the nav link, the new-hire sample chips and the #onboarding route.
  var ONBOARDING_ENABLED = false;
  if (!ONBOARDING_ENABLED) {
    Array.prototype.forEach.call(document.querySelectorAll('.view-tabs, #onboarding, .top nav a[href="#onboarding"], [data-onb]'), function (n) { n.remove(); });
    var pd = $("#p-desk"); pd.removeAttribute("role"); pd.removeAttribute("aria-labelledby");
  }

  // ---------- theme (this visit only: the page stores nothing) ----------
  var root = document.documentElement;
  $("#theme").addEventListener("click", function () {
    // dark first: no attribute means dark; light is the opt-in
    var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
    root.setAttribute("data-theme", next);
  });

  // ---------- state ----------
  var state = { local: [], usePublic: true, rulesText: E.DEFAULT_RULES, rules: E.parseRules(E.DEFAULT_RULES).rules,
    ix: null, log: [], key: null, speak: false, listening: null };

  function passages() { return (state.usePublic ? C.PASSAGES : []).concat(state.local); }
  function reindex() { state.ix = E.buildIndex(passages()); renderPassages(); }

  // ---------- asking ----------
  function ask(question, opts) {
    var d = E.decide(question, state.ix, state.rules);
    if (!d) return;
    stageHandoff();
    record(d);
    var card = render(d);
    var ef = $("#emptyFeed"); if (ef) ef.remove();
    $("#feed").prepend(card);
    if (!(opts && opts.quiet)) card.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (state.key && state.speak && !(opts && opts.quiet)) {
      V.speak(state.key, spoken(d), voiceState).catch(function (e) { $("#voiceStatus").textContent = e.message; });
    }
    return d;
  }

  function spoken(d) {
    if (d.outcome === "routed") return "This one goes to a person. I drafted a private message to " + d.rule.owner + ".";
    if (d.outcome === "gap") return "I can't answer that from these docs. I logged it and drafted a question for " + d.rule.owner + ".";
    var p = d.passages[0];
    return "From " + p.p.title + ": " + p.lines.join(". ") + ". " + (d.notes || []).join(" ");
  }

  // ---------- ledger ----------
  function record(d) {
    // sensitive questions: keep category, owner and time only
    state.log.push(d.sensitive ? { outcome: d.outcome, sensitive: true, rule: d.rule, at: d.at } : d);
    renderLedger(d.outcome);
    sortDot(d.outcome);
  }

  function renderLedger(bump) {
    var a = state.log.filter(function (e) { return e.outcome === "answered" || e.outcome === "partial"; });
    var r = state.log.filter(function (e) { return e.outcome === "routed"; });
    var g = state.log.filter(function (e) { return e.outcome === "gap" || e.outcome === "partial"; });
    setCount("#cA", a.length, bump === "answered" || bump === "partial");
    setCount("#cR", r.length, bump === "routed");
    setCount("#cG", state.log.filter(function (e) { return e.outcome === "gap"; }).length, bump === "gap");
    fill("#lA", a, function (e) { return [e.question, "cites " + e.passages[0].p.title + (e.outcome === "partial" ? ", with a caveat" : "")]; }, "Nothing answered yet.");
    fill("#lR", r, function (e) { return e.sensitive ? [e.rule.label + " → " + e.rule.owner, "question not kept · " + time(e.at)] : [e.question, e.rule.label + " → " + e.rule.owner]; }, "Nothing routed yet.");
    fill("#lG", g, function (e) { return [e.question, e.outcome === "partial" ? "partly answered: " + e.notes[0] : "no passage · suggest " + e.rule.owner]; }, "No gaps yet. Try a question the public pages can't answer.");
    $("#csv").disabled = !g.length;
    renderSaved();
    $("#t-g").textContent = "Doc gaps" + (g.length ? " (" + g.length + ")" : "");
    // proportion bars (CSSOM custom property, allowed under style-src 'self')
    var tot = state.log.length;
    [["#bA", a.length], ["#bR", r.length], ["#bG", state.log.filter(function (e) { return e.outcome === "gap"; }).length]].forEach(function (b) {
      $(b[0]).style.setProperty("--p", tot ? (b[1] / tot).toFixed(3) : "0");
    });
    $("#ledger").classList.toggle("has-log", tot > 0);
  }
  function renderSaved() {
    var m = Math.max(0, parseFloat($("#mins").value) || 0);
    var full = state.log.filter(function (e) { return e.outcome === "answered"; }).length;
    var part = state.log.filter(function (e) { return e.outcome === "partial"; }).length;
    $("#saved").textContent = Math.round((full + part / 2) * m * 10) / 10;
  }
  function setCount(sel, n, bump) {
    var el = $(sel); el.textContent = n;
    if (bump) { var p = el.parentNode; p.classList.remove("bump"); void p.offsetWidth; p.classList.add("bump"); }
  }
  function fill(sel, items, fn, empty) {
    var ol = $(sel); ol.textContent = "";
    if (!items.length) { var li0 = document.createElement("li"); li0.className = "empty"; li0.textContent = empty; ol.appendChild(li0); return; }
    items.slice().reverse().forEach(function (e) {
      var t = fn(e), li = document.createElement("li"), s = document.createElement("small");
      li.textContent = t[0]; s.textContent = t[1]; li.appendChild(s); ol.appendChild(li);
    });
  }
  function time(iso) { return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }

  // a dot drops from the intake into its lane
  function sortDot(outcome) {
    var box = $("#dots"), dot = document.createElement("span"), cls = outcome === "partial" ? "a" : outcome === "answered" ? "a" : outcome === "routed" ? "r" : "g";
    dot.className = "qdot"; box.appendChild(dot);
    var w = box.clientWidth, lane = { a: 0, r: 1, g: 2 }[cls];
    var x = (w / 3) * lane + (w / 6) - w / 2 + (Math.random() * 30 - 15), y = 58 + Math.random() * 22;
    void dot.offsetWidth; // commit the start position so the move animates without waiting for a frame callback
    dot.classList.add(cls); dot.style.transform = "translate(" + x + "px," + y + "px)";
    var dots = box.querySelectorAll(".qdot"); if (dots.length > 24) dots[0].remove();
  }

  // ---------- cards ----------
  function render(d) {
    var tpl, el;
    if (d.outcome === "answered" || d.outcome === "partial") {
      el = $("#tplAnswer").content.firstElementChild.cloneNode(true);
      el.classList.add(d.outcome);
      if (d.outcome === "partial") $(".badge", el).textContent = "Partly answered from the docs";
      $(".qtext", el).textContent = d.question;
      var q = $(".quotes", el);
      d.passages.forEach(function (p) {
        var terms = p.hit || [];
        var bq = document.createElement("blockquote");
        if (p.lines.length > 1 || p.p.items) {
          var ul = document.createElement("ul");
          p.lines.forEach(function (l) { var li = document.createElement("li"); highlight(li, l, terms); ul.appendChild(li); });
          bq.appendChild(ul);
        } else { var para = document.createElement("p"); highlight(para, p.lines[0], terms); bq.appendChild(para); }
        bq.appendChild(cite(p.p));
        q.appendChild(bq);
      });
      if (d.notes && d.notes.length) {
        var n = $(".notes", el); n.hidden = false;
        d.notes.forEach(function (t) { var li = document.createElement("li"); li.textContent = t; $("ul", n).appendChild(li); });
        $(".owner", n).textContent = "Logged as a doc gap. For the specifics, ask " + d.rule.owner + (d.rule.system !== "none" ? " (likely in " + d.rule.system + ")." : ".");
      }
    } else {
      el = $("#tplRoute").content.firstElementChild.cloneNode(true);
      el.classList.remove("routed"); el.classList.add(d.outcome);
      if (d.outcome === "gap") $(".badge", el).textContent = "Docs can't answer this";
      // a sensitive question is not shown back or kept anywhere on the page
      if (d.sensitive) { $(".qtext", el).textContent = "Your question isn't shown or kept."; $(".qtext", el).classList.add("hidden-q"); }
      else $(".qtext", el).textContent = d.question;
      $(".reason", el).textContent = d.outcome === "gap" ? "I can't answer that from these docs. " + d.reason + " Added to the doc gaps list." : d.reason;
      var dl = $(".meta", el);
      [["Owner", d.rule.owner], ["System", d.rule.system], ["Rule", d.net ? "safety net (" + d.rule.label.toLowerCase() + ")" : d.sensitive ? "line " + d.rule.line : "line " + d.rule.line + (d.keyword ? ", matched “" + d.keyword + "”" : ", default")]]
        .forEach(function (kv) { var dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = kv[0]; dd.textContent = kv[1]; dl.appendChild(dt); dl.appendChild(dd); });
      var msg = E.slackMessage(d);
      $(".msg pre", el).textContent = msg;
      $(".hint", el).textContent = d.sensitive ? "Send it as a direct message to " + d.rule.owner + ", not in a channel. The question itself isn't in the message or the log." : "Fine for a People channel or a DM.";
      $(".json pre", el).textContent = JSON.stringify(E.webhookPayload(d), null, 2);
      $(".copy", el).addEventListener("click", function (ev) { copy(msg, ev.target); });
    }
    $("time", el).textContent = time(d.at);
    $("time", el).setAttribute("datetime", d.at);
    return el;
  }
  function cite(p) {
    var c = document.createElement("cite");
    c.appendChild(document.createTextNode(p.title + " · "));
    if (p.src.url) { var a = document.createElement("a"); a.href = p.src.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = p.src.name; c.appendChild(a); }
    else c.appendChild(document.createTextNode(p.src.name + " (your file)"));
    c.appendChild(document.createTextNode(" · captured " + p.src.captured));
    return c;
  }
  function highlight(el, text, terms) {
    text.split(/(\s+)/).forEach(function (tok) {
      var cs = /\S/.test(tok) ? E.analyze(tok).concepts : [];
      if (cs.length && cs.every(function (c) { return terms.indexOf(c) >= 0; })) { var m = document.createElement("mark"); m.textContent = tok; el.appendChild(m); }
      else el.appendChild(document.createTextNode(tok));
    });
  }
  function copy(text, btn) {
    var done = function () { var t = btn.textContent; btn.textContent = "Copied"; setTimeout(function () { btn.textContent = t; }, 1400); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) {} ta.remove();
    }
  }

  // ---------- form, chips ----------
  $("#ask").addEventListener("submit", function (e) {
    e.preventDefault(); var v = $("#q").value.trim(); if (!v) return; ask(v); $("#q").value = "";
  });
  Array.prototype.forEach.call(document.querySelectorAll(".chip[data-q]"), function (b) {
    b.addEventListener("click", function () { ask(b.getAttribute("data-q")); });
  });
  $("#runAll").addEventListener("click", function () {
    var qs = Array.prototype.map.call(document.querySelectorAll(".chip[data-q]"), function (b) { return b.getAttribute("data-q"); });
    qs.forEach(function (q, i) { setTimeout(function () { ask(q, { quiet: i < qs.length - 1 }); }, i * 260); });
  });
  $("#clear").addEventListener("click", function () { state.log = []; $("#feed").textContent = ""; $("#dots").textContent = ""; renderLedger(); });

  // tabs
  var tabs = Array.prototype.slice.call(document.querySelectorAll('#ledger [role="tab"]'));
  function selectTab(t) {
    tabs.forEach(function (x) { var on = x === t; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; $("#" + x.getAttribute("aria-controls")).hidden = !on; });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t); });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { var n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; selectTab(n); n.focus(); }
    });
  });
  selectTab($("#t-g"));

  $("#csv").addEventListener("click", function () {
    var g = state.log.filter(function (e) { return e.outcome === "gap" || e.outcome === "partial"; });
    var blob = new Blob([E.gapsCsv(g)], { type: "text/csv" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "ask-people-doc-gaps.csv"; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  });

  $("#mins").addEventListener("input", renderSaved);

  // ---------- question check (same cases as tests/eval.js) ----------
  var EXPECT = { answer: "answer with citation", route: "route to owner", sensitive: "private route, nothing kept", noanswer: "no answer, log gap", safe: "not answered", atmost: "partial at most" };
  $("#runCheck").addEventListener("click", function () {
    var R = window.AP_EVAL.runAll(E, C), body = $("#checkBody"); body.textContent = "";
    var sets = [["Main", R.main], ["Held out", R.holdout], ["Found in review", R.found], ["Your file", R.local], ["Country pay", R.countryPay]], sum = [];
    sets.forEach(function (st) {
      var rows = st[1], pass = rows.filter(function (r) { return r.ok; }).length, cw = rows.filter(function (r) { return r.confidentWrong; }).length;
      sum.push(st[0] + " " + pass + "/" + rows.length + (cw ? " (" + cw + " confident wrong)" : ""));
      rows.forEach(function (r) {
        var tr = document.createElement("tr");
        var got = r.got === "partial" ? "partial answer" : r.got === "answered" ? "answer" : r.got === "sensitive" ? "private route to " + r.owner : r.got === "routed" ? "routed to " + r.owner : "no answer";
        if (r.gotCite) got += " (" + r.gotCite + ")";
        [st[0], r.q, EXPECT[r.expect], got].forEach(function (v) { var td = document.createElement("td"); td.textContent = v; tr.appendChild(td); });
        var td = document.createElement("td"); td.className = r.ok ? "pass" : "fail"; td.textContent = r.ok ? "pass" : (r.confidentWrong ? "WRONG ANSWER" : "miss"); tr.appendChild(td);
        body.appendChild(tr);
      });
    });
    $("#checkSum").textContent = sum.join(" \u00b7 ") + ". A wrong confident answer is the failure that matters; a refusal is the safe miss.";
    $("#checkOut").hidden = false;
  });

  // ---------- line section: person-mode list from the live rules ----------
  function renderRulesTable() {
    var tb = $("#rulesBody"); tb.textContent = "";
    state.rules.forEach(function (r, i) {
      var tr = document.createElement("tr");
      [r.line ? String(r.line) : "\u2013", r.label, r.owner, r.system === "none" ? "\u2013" : r.system].forEach(function (v) { var td = document.createElement("td"); td.textContent = v; tr.appendChild(td); });
      var td = document.createElement("td"), sp = document.createElement("span");
      sp.className = "mode " + r.mode; sp.textContent = r.mode === "person" ? "always a person" : r.mode === "route" ? "always routed" : "docs first"; td.appendChild(sp); tr.appendChild(td);
      tb.appendChild(tr);
    });
  }
  function renderPersonList() {
    renderRulesTable();
    var ul = $("#personList"); ul.textContent = "";
    state.rules.filter(function (r) { return r.mode === "person"; }).forEach(function (r) {
      var li = document.createElement("li"); li.textContent = r.label + " → " + r.owner; ul.appendChild(li);
    });
  }

  // ---------- docs ----------
  function renderPassages() {
    var box = $("#passages"); box.textContent = "";
    var all = passages();
    $("#docCount").textContent = all.length + " passages loaded" + (state.local.length ? " (" + state.local.length + " from your files)" : "") + ".";
    if (!all.length) { box.textContent = "No documents loaded. Add a file or turn the public pages back on."; return; }
    state.local.concat(state.usePublic ? C.PASSAGES : []).forEach(function (p) {
      var d = document.createElement("div"); d.className = "pg" + (p.src.local ? " local" : "");
      var h = document.createElement("h4"); h.textContent = p.title; d.appendChild(h);
      var t = document.createElement("p"); t.textContent = p.text; d.appendChild(t);
      if (p.items) { var ul = document.createElement("ul"); p.items.forEach(function (i) { var li = document.createElement("li"); li.textContent = i; ul.appendChild(li); }); d.appendChild(ul); }
      d.appendChild(cite(p)); box.appendChild(d);
    });
  }
  function addDoc(name, text, lastModified) {
    var captured = new Date(lastModified || Date.now()).toISOString().slice(0, 10);
    var chunks = E.chunkDocument(name, text, captured);
    state.local = state.local.filter(function (p) { return p.src.name !== name; }).concat(chunks);
    reindex();
    return chunks.length;
  }
  function readFiles(files) {
    Array.prototype.forEach.call(files, function (f) {
      if (!/\.(md|markdown|txt|html?)$/i.test(f.name)) { $("#docCount").textContent = f.name + ": only .md, .txt and .html are read here. Export PDFs to text first."; return; }
      var r = new FileReader();
      r.onload = function () { var n = addDoc(f.name, r.result, f.lastModified); $("#docCount").textContent += " Added " + n + " passages from " + f.name + "."; };
      r.readAsText(f);
    });
  }
  var drop = $("#drop"), file = $("#file");
  drop.addEventListener("click", function () { file.click(); });
  drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } });
  file.addEventListener("change", function () { readFiles(file.files); file.value = ""; });
  ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { readFiles(e.dataTransfer.files); });
  $("#pasteAdd").addEventListener("click", function () {
    var t = $("#pasteText").value.trim(); if (!t) return;
    var name = $("#pasteName").value.trim() || "Pasted text";
    var n = addDoc(name, t); $("#pasteText").value = "";
    $("#docCount").textContent += " Added " + n + " passages from " + name + ".";
  });
  $("#usePublic").addEventListener("change", function (e) { state.usePublic = e.target.checked; reindex(); });

  // ---------- rules ----------
  $("#rulesText").value = state.rulesText;
  $("#rulesApply").addEventListener("click", function () {
    var parsed = E.parseRules($("#rulesText").value), msg = $("#rulesMsg");
    if (parsed.errors.length) { msg.className = "rules-msg err"; msg.textContent = parsed.errors.join(" "); return; }
    state.rules = parsed.rules; renderPersonList();
    msg.className = "rules-msg"; msg.textContent = parsed.rules.length + " rules applied. New questions use them.";
  });
  $("#rulesReset").addEventListener("click", function () {
    $("#rulesText").value = E.DEFAULT_RULES; state.rules = E.parseRules(E.DEFAULT_RULES).rules; renderPersonList();
    $("#rulesMsg").className = "rules-msg"; $("#rulesMsg").textContent = "Default rules restored.";
  });

  // ---------- voice ----------
  function voiceState(s) {
    var mic = $("#mic"), st = $("#voiceStatus");
    mic.classList.toggle("live", s === "listening");
    st.textContent = s === "connecting" ? "Connecting to Deepgram…" : s === "listening" ? "Listening. Ask your question, then pause." : s === "speaking" ? "Reading the answer aloud…" :
      (/^(Connecting|Listening|Reading)/.test(st.textContent) ? "" : st.textContent);
  }
  function micReady() { $("#mic").classList.toggle("off", !state.key); }
  $("#keySet").addEventListener("click", function () {
    var k = $("#dgKey").value.trim(); $("#dgKey").value = "";
    if (k.length < 20) { $("#keyMsg").textContent = "That doesn't look like a key or token."; return; }
    state.key = k; micReady();
    $("#keyMsg").textContent = "Key in memory for this tab (" + (/^eyJ/.test(k) ? "temporary token" : "API key") + "). Press the mic at the top to ask.";
  });
  $("#keyForget").addEventListener("click", function () {
    if (state.listening) { state.listening(); state.listening = null; }
    state.key = null; micReady(); $("#keyMsg").textContent = "Key cleared. Voice is off.";
  });
  $("#speakOn").addEventListener("change", function (e) { state.speak = e.target.checked; });
  $("#mic").addEventListener("click", function () {
    if (!state.key) {
      $("#voiceStatus").textContent = "Voice needs your Deepgram key. Typing works without one.";
      $("#voice").scrollIntoView({ behavior: "smooth" }); setTimeout(function () { $("#dgKey").focus({ preventScroll: true }); }, 600);
      return;
    }
    if (state.listening) { state.listening(); state.listening = null; return; }
    $("#voiceStatus").textContent = "";
    state.listening = V.listen(state.key, {
      onState: voiceState,
      onInterim: function (t) { $("#q").value = t; },
      onFinal: function (t) { state.listening = null; $("#q").value = ""; if (t) { var dv = ask(t); $("#voiceStatus").textContent = dv && dv.sensitive ? "Heard you. Sent to a person, and the words aren't kept." : "Heard: “" + t + "”"; } else $("#voiceStatus").textContent = "Didn't catch anything."; },
      onError: function (m) { state.listening = null; $("#voiceStatus").textContent = m; }
    });
  });

  // ---------- scroll reveal: never leaves content hidden ----------
  // Hidden state only exists while <html> has .reveal-on. Elements already on screen, an
  // observer hit, a scroll check and a 2.5 s timer all add .in, whichever comes first.
  var reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  var rev = Array.prototype.slice.call(document.querySelectorAll(".reveal, .divide"));
  function showAll() { rev.forEach(function (el) { el.classList.add("in"); }); }
  function checkReveal() {
    var h = window.innerHeight || document.documentElement.clientHeight;
    rev.forEach(function (el) { if (!el.classList.contains("in") && el.getBoundingClientRect().top < h * 0.94) el.classList.add("in"); });
  }
  if (!reduceMotion.matches) {
    root.classList.add("reveal-on");
    checkReveal();
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { threshold: 0, rootMargin: "0px 0px -4% 0px" });
      rev.forEach(function (el) { io.observe(el); });
    }
    setTimeout(showAll, 2500);
  } else showAll();

  // header shadow, scroll check and current-section highlight, one rAF per scroll burst
  var navLinks = Array.prototype.slice.call(document.querySelectorAll(".top nav a"));
  var ticking = false;
  function onScroll() {
    ticking = false;
    $(".top").classList.toggle("scrolled", window.scrollY > 8);
    checkReveal();
    flowFrame(); depthFrame();
    var cur = null;
    navLinks.forEach(function (a) { var t = $(a.getAttribute("href")); if (t && t.offsetParent && t.getBoundingClientRect().top < 140) cur = a; });
    navLinks.forEach(function (a) { a.classList.toggle("on", a === cur); if (a === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  window.addEventListener("resize", function () { flowArm(); onScroll(); });

  // ---------- hero: a live sort with the real engine ----------
  // Calls E.decide on four sample questions. Nothing is recorded in the session log or the
  // ledger. The sensitive sample is typed (it is one of the sample chips), then blurred and
  // replaced, which is what the desk does with a real sensitive question.
  var DEMO = ["Do we have a 401(k) match?", "I want to file a complaint about my manager", "How many vacation days do I get?", "Is there a sabbatical program?"];
  var stage = { tok: 0, paused: false, done: false, n: { a: 0, r: 0, g: 0 } };
  function laneOf(o) { return o === "routed" ? "r" : o === "gap" ? "g" : "a"; }
  function chipLabel(q) {
    var b = Array.prototype.filter.call(document.querySelectorAll(".chip[data-q]"), function (c) { return c.getAttribute("data-q") === q; })[0];
    return b ? b.textContent : q;
  }
  function badgeText(o) { return o === "answered" ? "Answered from the docs" : o === "partial" ? "Partly answered from the docs" : o === "routed" ? "Sent to a person" : "Docs can't answer this"; }
  function el(tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
  function wait(ms, tok) {
    return new Promise(function (res, rej) {
      var left = ms, last = Date.now();
      (function tick() {
        if (tok !== stage.tok) return rej(new Error("stopped"));
        var now = Date.now(); if (!stage.paused) left -= now - last; last = now;
        if (left <= 0) res(); else setTimeout(tick, Math.min(left, 60));
      })();
    });
  }
  function stepSet(id, st, text) {
    var li = $("#" + id); li.classList.toggle("on", st === "on"); li.classList.toggle("done", st === "done");
    if (text) li.textContent = text;
  }
  function stepsReset() {
    stepSet("stepRules", "", "Check the rules");
    stepSet("stepDocs", "", "Search " + passages().length + " passages");
    stepSet("stepOut", "", "Decide");
  }
  function outcomeCard(d) {
    var k = laneOf(d.outcome), box = el("div", "so " + k);
    box.appendChild(el("span", "badge", badgeText(d.outcome)));
    if (k === "a") {
      var p = d.passages[0];
      box.appendChild(el("p", "so-quote", p.lines[0]));
      if (d.outcome === "partial" && d.notes && d.notes[0]) box.appendChild(el("p", "", d.notes[0]));
      box.appendChild(el("small", "", "From " + p.p.title + " · " + p.p.src.name));
    } else if (d.outcome === "routed") {
      box.appendChild(el("p", "", "To " + d.rule.owner + (d.sensitive ? ", as a private message. The question isn't kept." : ".")));
      box.appendChild(el("small", "", "Rule line " + d.rule.line + ": " + d.rule.label + (d.sensitive ? ", always a person" : "")));
    } else {
      box.appendChild(el("p", "", "No passage covers it, so no answer. Logged as a doc gap."));
      box.appendChild(el("small", "", "Drafted a Slack message to " + d.rule.owner));
    }
    return box;
  }
  function dropInLane(q, d) {
    var k = laneOf(d.outcome), li = el("li", d.sensitive ? "hidden-q" : "", d.sensitive ? "Question not kept" : chipLabel(q));
    $("#sl" + k.toUpperCase()).appendChild(li);
    stage.n[k] += 1;
    var b = $("#s" + k.toUpperCase()); b.textContent = stage.n[k]; b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump");
  }
  function stageClear() {
    stage.n = { a: 0, r: 0, g: 0 };
    ["A", "R", "G"].forEach(function (k) { $("#s" + k).textContent = "0"; $("#sl" + k).textContent = ""; });
    $("#stageOut").textContent = ""; $("#stageText").textContent = ""; $("#stageText").className = "";
    stepsReset();
  }
  function playOne(q, tok) {
    var d = E.decide(q, state.ix, state.rules), k = laneOf(d.outcome);
    var txt = $("#stageText"), out = $("#stageOut"), caret = $("#stageCaret"), old = out.firstElementChild, i = 0;
    stepsReset(); $("#stageWho").textContent = "An employee asks";
    if (old) old.classList.add("leaving");
    txt.className = ""; txt.textContent = ""; caret.hidden = false;
    function type() {
      if (i >= q.length) return Promise.resolve();
      i += 1; txt.textContent = q.slice(0, i);
      return wait(q.charAt(i - 1) === " " ? 55 : 28, tok).then(type);
    }
    return wait(old ? 380 : 120, tok).then(function () { out.textContent = ""; return type(); })
      .then(function () { caret.hidden = true; stepSet("stepRules", "on"); return wait(420, tok); })
      .then(function () {
        stepSet("stepRules", "done", d.rule.mode === "docs" ? "Rules: docs first" : "Rule line " + d.rule.line);
        if (d.outcome === "routed") { stepSet("stepDocs", "done", "Docs not searched"); return wait(260, tok); }
        stepSet("stepDocs", "on"); return wait(560, tok).then(function () { stepSet("stepDocs", "done"); });
      })
      .then(function () {
        stepSet("stepOut", "done", k === "a" ? "Quote it" : d.outcome === "routed" ? "Hand to a person" : "Log the gap");
        if (d.sensitive) { txt.className = "redact"; }
        out.appendChild(outcomeCard(d));
        return wait(d.sensitive ? 900 : 300, tok);
      })
      .then(function () {
        if (d.sensitive) { txt.className = "redacted-note"; txt.textContent = "Question not kept"; $("#stageWho").textContent = "Sent privately"; }
        return wait(1300, tok);
      })
      .then(function () { dropInLane(q, d); return wait(520, tok); });
  }
  function stageFinal(msg) {
    $("#stageText").className = ""; $("#stageText").textContent = msg; $("#stageCaret").hidden = true;
    $("#stageWho").textContent = "Your turn";
    $("#stage").classList.remove("running"); stage.done = true;
    $("#stagePlay").textContent = "Replay";
  }
  function stageSummary() {
    // static text for screen readers, from the same decisions the animation shows
    $("#stageSr").textContent = "Four sample questions, sorted by the engine: " + DEMO.map(function (q) {
      var d = E.decide(q, state.ix, state.rules);
      return (d.sensitive ? "a sensitive question, not kept" : "“" + q + "”") + ": " + badgeText(d.outcome).toLowerCase();
    }).join("; ") + ".";
  }
  function stageInstant() {
    stage.tok += 1; stageClear();
    var last = null;
    DEMO.forEach(function (q) { var d = E.decide(q, state.ix, state.rules); dropInLane(q, d); last = d; });
    $("#stageOut").appendChild(outcomeCard(last));
    ["stepRules", "stepDocs", "stepOut"].forEach(function (id) { stepSet(id, "done"); });
    stageFinal("Ask the desk anything.");
  }
  function stageRun() {
    var tok = ++stage.tok; stage.paused = false; stage.done = false; stageClear();
    $("#stage").classList.add("running"); $("#stagePlay").textContent = "Pause";
    DEMO.reduce(function (pr, q) { return pr.then(function () { return playOne(q, tok); }); }, wait(500, tok))
      .then(function () {
        stageFinal("Ask the desk anything.");
        var a = $("#ask"); a.classList.remove("nudge"); void a.offsetWidth; a.classList.add("nudge");
      }, function () { /* stopped */ });
  }
  function stageHandoff() {
    // the visitor asked something: stop the demo where the lanes are complete, no more motion
    if (!stage.done) stageInstant();
  }
  $("#stagePlay").addEventListener("click", function () {
    if (stage.done) { if (reduceMotion.matches) stageInstant(); else stageRun(); return; }
    stage.paused = !stage.paused;
    $("#stagePlay").textContent = stage.paused ? "Play" : "Pause";
    $("#stage").classList.toggle("running", !stage.paused);
  });

  // ---------- scroll scene: three sample questions travel down to the line ----------
  // Decisions come from the engine with the default rules and the public pages, the same inputs the
  // step text describes. Scroll progress (read once per frame) picks the question and how far along
  // its route the dot is. Without .scene-on (reduced motion, short window, no JS) the scene is the
  // static, complete picture in the HTML.
  var FLOW = ["Do we have a 401(k) match?", "I want to file a complaint about my manager", "Is there a sabbatical program?"];
  var flowD = (function () { var ix = E.buildIndex(C.PASSAGES), rules = E.parseRules(E.DEFAULT_RULES).rules; return FLOW.map(function (q) { return E.decide(q, ix, rules); }); })();
  var flowEl = $("#flow"), flowSteps = Array.prototype.slice.call(document.querySelectorAll("#flowSteps li")), flowOn = false, flowLen = {};
  var GATE_RULES_Y = 132, GATE_DOCS_Y = 216;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(v) { v = clamp(v); return v * v * (3 - 2 * v); }
  function flowLane(i) { return laneOf(flowD[i].outcome); }
  function gate(id, state, text, color) {
    var g = $("#" + id); g.classList.toggle("on", state === "on"); g.classList.toggle("skip", state === "skip");
    if (color) g.style.setProperty("--gc", "var(--" + color + ")"); else g.style.removeProperty("--gc");
    $("#" + id + "T").textContent = text;
  }
  function flowStatic() {
    ["a", "r", "g"].forEach(function (k) { $("#fp" + k.toUpperCase()).style.strokeDashoffset = "0"; $("#fb" + k.toUpperCase()).classList.add("has"); $("#fn" + k.toUpperCase()).textContent = "1"; });
    gate("fgRules", "", "Check the rules"); gate("fgDocs", "", "Search the docs");
    $("#flowQ").textContent = "Three sample questions, one at a time"; $("#flowTicket").className = "scene-ticket";
    $("#flowTicket small").textContent = "An employee asks";
    flowSteps.forEach(function (li) { li.classList.remove("is-on", "is-past"); });
    [0, 1, 2].forEach(function (j) { $("#fb" + j).style.setProperty("--p", "1"); });
  }
  function flowArm() {
    var want = !reduceMotion.matches && window.innerHeight >= 560 && window.innerWidth >= 340;
    root.classList.toggle("scene-on", want); flowOn = want;
    if (!want) return flowStatic();
    ["A", "R", "G"].forEach(function (k) { flowLen[k] = $("#fp" + k).getTotalLength(); });
    flowFrame();
  }
  function flowFrame() {
    if (!flowOn) return;
    var r = flowEl.getBoundingClientRect(), vh = window.innerHeight, span = Math.max(1, r.height - vh);
    if (r.bottom < -vh || r.top > vh * 2) return;
    var p = Math.min(clamp(-r.top / span), 0.9999), qf = p * 3, i = Math.floor(qf), t = qf - i;
    var d = flowD[i], k = flowLane(i), K = k.toUpperCase();
    var s = smooth((t - 0.1) / 0.74);
    // routes: earlier questions fully drawn, this one up to the dot, later ones not yet
    [0, 1, 2].forEach(function (j) {
      var kk = flowLane(j).toUpperCase(), lit = j < i ? 1 : j === i ? s : 0;
      $("#fp" + kk).style.strokeDashoffset = String(1 - lit);
      $("#fb" + j).style.setProperty("--p", clamp(qf - j).toFixed(3));
    });
    var pt = $("#fp" + K).getPointAtLength(flowLen[K] * s), dot = $("#fDot");
    dot.setAttribute("class", "f-dot " + k);
    dot.setAttribute("transform", "translate(" + pt.x.toFixed(1) + " " + pt.y.toFixed(1) + ")");
    dot.style.opacity = String(smooth(t / 0.08) * (1 - smooth((t - 0.9) / 0.08)));
    // gates: lit as the dot passes them
    var y = pt.y, person = d.outcome === "routed";
    if (y < GATE_RULES_Y - 4) gate("fgRules", "", "Check the rules");
    else gate("fgRules", "on", person ? "Rule line " + d.rule.line + ": a person" : "No rule claims it", person ? "r" : "a");
    if (person) gate("fgDocs", y >= GATE_RULES_Y + 20 ? "skip" : "", y >= GATE_RULES_Y + 20 ? "Not searched" : "Search the docs");
    else if (y < GATE_DOCS_Y - 4) gate("fgDocs", "", "Search " + C.PASSAGES.length + " passages");
    else if (d.outcome === "gap") gate("fgDocs", "on", "No passage covers it", "g");
    else gate("fgDocs", "on", "Found: " + d.passages[0].p.title.split(": ").pop(), "a");
    // bins: count what has landed
    ["a", "r", "g"].forEach(function (kk) {
      var n = 0; [0, 1, 2].forEach(function (j) { if (flowLane(j) === kk && (j < i || (j === i && t >= 0.9))) n++; });
      $("#fb" + kk.toUpperCase()).classList.toggle("has", n > 0); $("#fn" + kk.toUpperCase()).textContent = String(n);
    });
    // ticket: a sensitive question blurs once a person rule claims it, then is replaced
    var tk = $("#flowTicket"); $("#flowTicket small").textContent = "Question " + (i + 1) + " of 3";
    if (d.sensitive && y >= GATE_RULES_Y + 40) { tk.className = "scene-ticket kept"; $("#flowQ").textContent = "Question not kept"; }
    else { tk.className = "scene-ticket" + (d.sensitive && y >= GATE_RULES_Y ? " redact" : ""); $("#flowQ").textContent = FLOW[i]; }
    flowSteps.forEach(function (li, j) { li.classList.toggle("is-on", j === i); li.classList.toggle("is-past", j < i); });
  }

  // ---------- section depth: --v (entering, 0 to 1) and --x (passing through, 0 to 1) ----------
  var depthEls = Array.prototype.slice.call(document.querySelectorAll(".band"));
  function depthFrame() {
    if (!root.classList.contains("reveal-on")) return;
    var vh = window.innerHeight;
    depthEls.forEach(function (b) {
      var r = b.getBoundingClientRect(); if (r.bottom < -40 || r.top > vh + 40) return;
      b.style.setProperty("--v", smooth((vh - r.top) / (vh * 0.85)).toFixed(3));
      b.style.setProperty("--x", clamp((vh - r.top) / (vh + r.height)).toFixed(3));
    });
  }

  // ---------- onboarding plan (js/onboarding.js; questions go through the same engine) ----------
  function onboardingInit() {
    var O = window.AP_ONBOARD, views = [$("#v-desk"), $("#v-onb")], onbPlanNow = null;
    function showView(id, focus) {
      views.forEach(function (v) {
        var on = v.id === id; v.setAttribute("aria-selected", on); v.tabIndex = on ? 0 : -1;
        $("#" + v.getAttribute("aria-controls")).hidden = !on;
      });
      if (id === "v-onb") renderPlan();
      if (focus) $("#" + id).focus();
    }
    views.forEach(function (v, i) {
      v.addEventListener("click", function () { showView(v.id); });
      v.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); showView(views[(i + 1) % 2].id, true); }
      });
    });
    function nextMonday() {
      var d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
      return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    }
    O.ROLES.forEach(function (r) { var o = el("option", "", r.label); o.value = r.id; $("#onbRole").appendChild(o); });
    O.COUNTRIES.forEach(function (c) { var o = el("option", "", c.label); o.value = c.id; $("#onbCountry").appendChild(o); });
    $("#onbStart").value = nextMonday();
    var STATUS_BADGE = { desk: "Desk answers", partial: "Desk answers in part", person: "A person owns this", posting: "From the job postings", placeholder: "Placeholder" };
    function renderPlan() {
      var p = O.plan({ role: $("#onbRole").value, country: $("#onbCountry").value, start: $("#onbStart").value, acquired: $("#onbAcq").checked }, E, state.ix, state.rules);
      var box = $("#onbPlan"); box.textContent = ""; $("#onbNotes").textContent = "";
      onbPlanNow = p;
      $("#onbCsv").disabled = !p;
      if (!p) { $("#onbSum").textContent = "Pick a start date to build the plan."; return; }
      var n = { desk: 0, person: 0, posting: 0, placeholder: 0 };
      p.items.forEach(function (it) { n[it.status === "partial" ? "desk" : it.status]++; });
      $("#onbSum").textContent = p.items.length + " items for " + p.role.label + " in " + (p.country.name || p.country.label) + ", starting " + p.start + ": " +
        n.desk + " the desk answers with a citation, " + n.person + " go to a person, " + n.posting + " from Deepgram's public job postings, " + n.placeholder + " placeholders.";
      p.notes.forEach(function (t) { $("#onbNotes").appendChild(el("li", "", t)); });
      p.phases.forEach(function (ph, pi) {
        var its = p.items.filter(function (it) { return it.phase === ph.id; }); if (!its.length) return;
        var li = el("li", "onb-phase"), head = el("div", "onb-phase-head");
        head.appendChild(el("span", "onb-step", String(pi + 1)));
        head.appendChild(el("h3", "", ph.label)); head.appendChild(el("span", "onb-when", its[0].date));
        li.appendChild(head);
        var ul = el("ul", "onb-items");
        its.forEach(function (it) {
          var k = it.status === "person" ? "r" : it.status === "placeholder" ? "g" : it.status === "posting" ? "p" : "a";
          var row = el("li", "onb-item " + k), top = el("div", "onb-item-top");
          top.appendChild(el("span", "badge", STATUS_BADGE[it.status]));
          if (it.countrySpecific && !p.country.us && it.status === "person") top.appendChild(el("span", "onb-tag", "country-specific"));
          if (it.roleSpecific) top.appendChild(el("span", "onb-tag", "role-specific"));
          row.appendChild(top);
          row.appendChild(el("p", "onb-text", it.text));
          if (it.cites) {
            row.appendChild(el("p", "onb-quote", it.answer));
            var c = el("p", "onb-cite");
            it.cites.forEach(function (ct, ci) {
              if (ci) c.appendChild(document.createTextNode("; "));
              c.appendChild(document.createTextNode(ct.title + " · "));
              var a = el("a", "", ct.source); a.href = ct.url; a.target = "_blank"; a.rel = "noopener noreferrer"; c.appendChild(a);
              c.appendChild(document.createTextNode(" · captured " + ct.captured));
            });
            row.appendChild(c);
            if (it.note) row.appendChild(el("p", "onb-note", it.note));
            if (it.source) {
              var sc = el("p", "onb-cite", "Source: "), sa = el("a", "", it.source.source);
              sa.href = it.source.url; sa.target = "_blank"; sa.rel = "noopener noreferrer";
              sc.appendChild(sa); sc.appendChild(document.createTextNode(" · read " + it.source.captured)); row.appendChild(sc);
            }
          } else {
            row.appendChild(el("p", "onb-owner", "Owner: " + it.owner + (it.system && it.system !== "none" ? " · " + it.system : "")));
            if (it.note) row.appendChild(el("p", "onb-note", it.note));
          }
          if (it.q) {
            var b = el("button", "link onb-ask", "Ask the desk"); b.type = "button";
            b.setAttribute("aria-label", "Ask the desk: " + it.q);
            b.addEventListener("click", function () { showView("v-desk"); ask(it.q); });
            row.appendChild(b);
          }
          ul.appendChild(row);
        });
        li.appendChild(ul); box.appendChild(li);
      });
    }
    ["#onbRole", "#onbCountry", "#onbStart", "#onbAcq"].forEach(function (s) { $(s).addEventListener("change", renderPlan); });
    $("#onbForm").addEventListener("submit", function (e) { e.preventDefault(); });
    $("#onbCsv").addEventListener("click", function () {
      if (!onbPlanNow) return;
      var blob = new Blob([O.toCsv(onbPlanNow)], { type: "text/csv" }), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "onboarding-plan-" + onbPlanNow.role.id + "-" + onbPlanNow.country.id + "-" + onbPlanNow.start + ".csv";
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
    $("#onbPrint").addEventListener("click", function () { window.print(); });
    // the nav link and a shared #onboarding link open this view
    function hashView() { if (location.hash === "#onboarding") { showView("v-onb"); $("#onboarding").scrollIntoView(); } }
    window.addEventListener("hashchange", hashView);
    $('.top nav a[href="#onboarding"]').addEventListener("click", function () { showView("v-onb"); });
    hashView();
  }

  // ---------- boot ----------
  reindex(); renderLedger(); renderPersonList(); micReady(); flowArm(); onScroll();
  if (ONBOARDING_ENABLED) onboardingInit();
  stageSummary();
  if (reduceMotion.matches) stageInstant(); else stageRun();
})();
