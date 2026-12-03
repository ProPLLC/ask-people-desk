/* Ask People engine: routing rules, retrieval, and the answer / route / gap decision.
   Pure functions, no network, no storage. Runs in the browser and in Node (tests/eval.js). */
(function (root) {
  "use strict";

  // ---------- routing rules ----------
  // One rule per line:  keywords, comma separated | owner | system | mode | ask for
  // mode "person" = never answered automatically, always routed to a human.
  // mode "route"  = never answered from these docs (e.g. they only describe the US), routed but not treated as private.
  // mode "docs"   = answer from the docs when a passage proves it, otherwise route here.
  // First matching line wins, so put narrow rules above broad ones.
  var DEFAULT_RULES = [
    "# keywords | owner | system | mode | ask for",
    "harassment training, compliance training, ethena | People Ops | Ethena | docs | which course, due date",
    "harass, discriminat, retaliat, hostile, bully, unsafe, complaint, misconduct, my manager is, report my manager, whistleblow, treated unfairly | HRBP lead | none, confidential | person | what happened, when, who was involved",
    "medical leave, sick leave, leave of absence, fmla, disability, surgery, diagnos, pregnan, maternity, paternity, parental leave, bereavement, accommodation, short-term leave, long-term leave | HRBP | BambooHR | person | expected dates, location (country or state)",
    "paid wrong, underpaid, overpaid, missing pay, paycheck, payroll error, pay dispute, my salary, my pay, my comp, my raise, promotion, pay band, salary band, compensation | People Ops, Total Rewards | Pave | person | pay date, what you expected vs received",
    "fired, terminat, resign, quit, layoff, laid off, pip, performance improvement, let go, severance, last day | HRBP | Lattice | person | your manager, timing",
    "visa, h-1b, h1b, green card, immigration, relocat, moving to, move to, work from another country, work abroad, sponsor | People Ops | Oyster | person | current country, destination, dates",
    "outside the us, outside the u.s, non-us, international, london, uk, u.k, united kingdom, england, singapore, india, switzerland, swiss, germany, europe, emea, apac, my country, public holiday, bank holiday, local holiday, oyster, sequoia | People Ops | Oyster or SequoiaOne | route | country, employing entity\n" +
    "equity, stock option, options, rsu, vest, 83(b), exercise, carta, shares | Finance, Equity | Carta | person | grant date or grant ID",
    "okta, password, login, log in, locked out, laptop, sso, 2fa, mfa, access to, permissions | IT | Okta | docs | tool name, error message",
    "first day, first week, onboarding, buddy, start date, orientation, new hire checklist | People Ops | BambooHR | docs | start date, team, manager",
    "phishing, suspicious email, fake recruiter, scam, fraud | Security | none | docs | sender address, screenshot",
    "referral, refer a, interview, candidate, offer letter, ashby, hiring | Talent | Ashby | docs | role and candidate name",
    "enroll, open enrollment, dependent, beneficiary, spouse, insurance card, coverage, insurance | People Ops | BambooHR | docs | plan name, life event date",
    "reimburse, expense, receipt, stipend, allowance | Finance | none | docs | amount, receipt",
    "* | People Ops | none | docs | your question and any context"
  ].join("\n");

  function parseRules(text) {
    var rules = [], errors = [];
    String(text || "").split(/\r?\n/).forEach(function (raw, i) {
      var line = raw.trim();
      if (!line || line.charAt(0) === "#") return;
      var f = line.split("|").map(function (s) { return s.trim(); });
      if (f.length < 4) { errors.push("Line " + (i + 1) + ": needs at least keywords | owner | system | mode"); return; }
      var mode = f[3].toLowerCase();
      if (mode !== "person" && mode !== "docs" && mode !== "route") { errors.push("Line " + (i + 1) + ": mode must be person, route or docs"); return; }
      var kws = f[0].split(",").map(function (k) { return k.trim().toLowerCase(); }).filter(Boolean);
      rules.push({ line: i + 1, keywords: kws, owner: f[1] || "People Ops", system: f[2] || "none",
        mode: mode, askFor: f[4] || "", label: labelFor(kws) });
    });
    if (!rules.some(function (r) { return r.keywords.indexOf("*") >= 0; }))
      rules.push({ line: 0, keywords: ["*"], owner: "People Ops", system: "none", mode: "docs", askFor: "", label: "General" });
    return { rules: rules, errors: errors };
  }

  var LABELS = [
    [/harass|discriminat|complaint|bully/, "Workplace concern"], [/training|ethena/, "Compliance training"],
    [/leave|fmla|pregnan/, "Leave and health"], [/pay|salary|comp/, "Pay and compensation"],
    [/fired|terminat|resign/, "Exit or performance"], [/visa|immigration|relocat/, "Immigration and relocation"],
    [/equity|vest|carta/, "Equity"], [/okta|password|laptop/, "Access and accounts"],
    [/phishing|scam|fraud/, "Security"], [/referral|interview|ashby/, "Recruiting"],
    [/enroll|dependent|insurance/, "Benefits enrollment"], [/international|outside the us/, "Country-specific"], [/onboarding|first day/, "Onboarding"], [/reimburse|expense|stipend/, "Expenses and stipends"]
  ];
  function labelFor(kws) {
    var j = kws.join(" ");
    if (j === "*") return "General";
    for (var i = 0; i < LABELS.length; i++) if (LABELS[i][0].test(j)) return LABELS[i][1];
    return kws[0].charAt(0).toUpperCase() + kws[0].slice(1);
  }

  function normalize(q) {
    return " " + String(q).toLowerCase().replace(/401\s*\(\s*k\s*\)/g, "401k").replace(/[’']/g, "'")
      .replace(/[^a-z0-9@'().\-]+/g, " ").replace(/\s+/g, " ").trim() + " ";
  }

  function matchRule(question, rules) {
    var n = normalize(question);
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      for (var k = 0; k < r.keywords.length; k++) {
        var kw = r.keywords[k];
        if (kw === "*") return { rule: r, keyword: null };
        // match at a word start; keywords like "terminat" match any ending
        var esc = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp("[^a-z0-9]" + esc).test(n)) return { rule: r, keyword: kw };
      }
    }
    return { rule: rules[rules.length - 1], keyword: null };
  }

  // ---------- text processing ----------
  var STOP = ("a an the and or but if of to in on at for from by with about into over under is are was were be been being am " +
    "do does did doing done have has had having can could should would will shall may might must i me my mine we us our ours you your " +
    "they them their it its this that these those there here what which who whom whose when where why how much many any some all " +
    "get gets got getting give gives offer offers offered provide provides company deepgram employee employees team staff people " +
    "please thanks hi hello know tell need want like just also there's i'm what's is there are there anything something info information " +
    "policy policies kind type sort work working job one fully really actually still currently ever usually right now day days week weeks month months year years someone say saying said ask asked asking they're keep keeps benefit benefits perk perks use using allowed okay ok long often soon go going").split(" ");
  // query words narrower than the doc wording they match: answer, but say the docs do not confirm the specific thing
  var NARROW = {}; ("gym fitness therapy therapist counseling monitor desk chair keyboard headphone glasses doctor dentist book class course " +
    "certification expense reimburse reimbursement hsa fsa commuter retreat chatgpt llm meetup").split(" ").forEach(function (w) { NARROW[w] = 1; });
  var STOPSET = {}; STOP.forEach(function (w) { STOPSET[w] = 1; });

  // canonical concepts: query and passage words map to the same concept id
  var SYN = {
    pto: "pto", vacation: "pto", timeoff: "pto", holiday: "holiday", holidays: "holiday",
    "401k": "401k", retirement: "401k", pension: "401k", match: "401k",
    medical: "medical", health: "medical", healthcare: "medical", doctor: "medical", dental: "dental", dentist: "dental",
    vision: "vision", eye: "vision", glasses: "vision",
    stipend: "stipend", allowance: "stipend", budget: "stipend",
    learn: "learn", learning: "learn", education: "learn", course: "learn", class: "learn", certification: "learn", training: "learn", book: "learn",
    conference: "conference", conferences: "conference", speak: "speaking", speaking: "speaking",
    equipment: "equipment", tool: "equipment", tools: "equipment", monitor: "equipment", desk: "equipment", chair: "equipment", keyboard: "equipment", headphone: "equipment",
    office: "office", upgrade: "upgrade", setup: "office",
    mental: "mental", therapy: "mental", therapist: "mental", counsel: "mental", counseling: "mental",
    wellness: "wellness", gym: "wellness", fitness: "wellness",
    remote: "remote", home: "remote", wfh: "remote", "remote-first": "remote",
    erg: "erg", ergs: "erg", resource: "erg", group: "erg", affinity: "erg",
    offsite: "offsite", offsites: "offsite", retreat: "offsite", meetup: "offsite", irl: "offsite",
    tax: "tax", fsa: "tax", hsa: "tax", commuter: "tax",
    life: "life", insurance: "insurance",
    recruiter: "recruiter", recruiting: "recruiter", recruitment: "recruiter", fake: "fake", scam: "fake", fraud: "fake", phishing: "fake", impersonat: "fake", legitimate: "legit", legit: "legit", real: "legit",
    principle: "principle", principles: "principle", value: "value", values: "value",
    feedback: "feedback", ai: "ai", chatgpt: "ai", llm: "ai", agent: "ai",
    parental: "parental", maternity: "parental", paternity: "parental",
    email: "email", address: "email", cover: "cover", covered: "cover", coverage: "cover", covers: "cover", expense: "stipend", reimburse: "stipend", reimbursement: "stipend",
    hire: "newhire", "new-hire": "newhire", start: "newhire", join: "newhire", onboard: "newhire", banking: "bank"
  };

  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /sses$/.test(w)) return w.slice(0, -2);
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function words(text) {
    return normalize(text).replace(/paid time off|time off|days off/g, " pto ").replace(/new hire/g, " new-hire ").replace(/\bpay for( me)?( to)?/g, " ").replace(/[().]/g, " ").split(/[\s\-]+/).map(function (w) { return w.replace(/^'+|'+$/g, ""); })
      .filter(function (w) { return w && !STOPSET[w] && w.length > 1; });
  }
  function concept(w) {
    if (SYN[w]) return SYN[w];
    var s = stem(w);
    if (SYN[s]) return SYN[s];
    for (var k in SYN) if (k.length > 6 && w.indexOf(k) === 0) return SYN[k];
    return s;
  }
  // literal stems and concepts for a text
  function analyze(text) {
    var ws = words(text), stems = {}, concepts = [];
    ws.forEach(function (w) { stems[stem(w)] = 1; concepts.push(concept(w)); });
    return { stems: stems, concepts: concepts };
  }

  // ---------- index ----------
  function passageText(p) { return p.title + ". " + p.text + (p.items ? " " + p.items.join(". ") : ""); }

  function buildIndex(passages) {
    var docs = passages.map(function (p) {
      var a = analyze(passageText(p)), tf = {};
      a.concepts.forEach(function (c) { tf[c] = (tf[c] || 0) + 1; });
      return { p: p, tf: tf, len: a.concepts.length, stems: a.stems };
    });
    var df = {}, total = 0;
    docs.forEach(function (d) { total += d.len; Object.keys(d.tf).forEach(function (c) { df[c] = (df[c] || 0) + 1; }); });
    return { docs: docs, df: df, N: docs.length, avg: total / Math.max(1, docs.length) };
  }

  function idf(ix, c) { var n = ix.df[c] || 0; return Math.log(1 + (ix.N - n + 0.5) / (n + 0.5)); }

  function search(ix, question) {
    var q = analyze(question);
    var qc = []; q.concepts.forEach(function (c) { if (qc.indexOf(c) < 0) qc.push(c); });
    var k1 = 1.2, b = 0.75;
    var qws = words(question);
    var scored = ix.docs.map(function (d) {
      var s = 0, hit = [], strong = 0;
      qc.forEach(function (c) {
        var f = d.tf[c]; if (!f) return;
        hit.push(c);
        s += idf(ix, c) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / ix.avg));
        // the employee's own word appears in the passage (not only a synonym): small boost
        var lit = qws.some(function (w) { return concept(w) === c && d.stems[stem(w)]; });
        if (lit) s += 0.5 * idf(ix, c);
        // a match only through a narrower word (gym -> wellness) is weak evidence
        if (lit || qws.some(function (w) { return concept(w) === c && !NARROW[w]; })) strong++;
      });
      return { d: d, score: s, hit: hit, strong: strong };
    }).sort(function (a, b2) { return b2.score - a.score; });
    return { q: q, qc: qc, results: scored };
  }

  // ---------- decision ----------
  var DETAIL = /(how much|how many|amount|\$|dollars?|\blimit|\bcap\b|\bmax|how long|deadline|\bdays\b|eligib|which provider|what plan|\bsubmit|\bclaim|\bapply|sign up|pay for|cover the cost)/;
  var COVERAGE_MIN = 0.6, SCORE_MIN = 1.2;

  function decide(question, ix, rules) {
    var q = String(question || "").trim();
    if (!q) return null;
    var m = matchRule(q, rules), rule = m.rule;
    var base = { question: q, rule: rule, keyword: m.keyword, at: new Date().toISOString() };

    if (rule.mode === "person") {
      return Object.assign(base, { outcome: "routed", sensitive: true,
        reason: rule.label + " questions always go to a person, even when the docs mention the topic." });
    }
    if (rule.mode === "route") {
      return Object.assign(base, { outcome: "routed", sensitive: false,
        reason: rule.label + " questions go to " + rule.owner + ". The loaded docs don't say which country they cover, so they can't answer this safely." });
    }

    var s = search(ix, q), top = s.results[0];
    // "what benefits do we get?" has no specific term: show the benefits overview
    if (!s.qc.length && /benefit|perk/i.test(q)) {
      var overview = ix.docs.filter(function (d) { return /^Benefits/.test(d.p.title); });
      if (overview.length) return Object.assign(base, { outcome: "answered", sensitive: false, notes: [], confidence: 1,
        passages: overview.map(function (d) { return { p: d.p, lines: d.p.items || [d.p.text], score: 1 }; }) });
    }
    var ok = top && top.score >= SCORE_MIN && s.qc.length > 0 && top.strong > 0 && (top.hit.length / s.qc.length) >= COVERAGE_MIN;
    if (!ok) {
      return Object.assign(base, { outcome: "gap", sensitive: false,
        reason: s.qc.length ? "No passage in the loaded docs covers this well enough to quote." : "The question is too short to match against the docs." ,
        missing: s.qc.filter(function (c) { return !top || top.hit.indexOf(c) < 0; }) });
    }
    // keep close runners-up that match the same concepts
    var picks = s.results.filter(function (r, i) {
      return i === 0 || (r.score >= top.score * 0.85 && r.hit.length >= top.hit.length && i < 3);
    });
    var lead = picks[0];
    var qStems = s.q.stems;
    // concepts that matched only through a synonym, not the employee's own word
    var viaSyn = [];
    words(q).forEach(function (w) {
      var c = concept(w);
      if (NARROW[w] && lead.hit.indexOf(c) >= 0 && !lead.d.stems[stem(w)]) viaSyn.push(w);
    });
    var lines = matchedLines(lead.d.p, lead.hit);
    var hasNumbers = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|half|percent)\b/i.test(lines.join(" ").replace(/401\(k\)/g, ""));
    var notes = [];
    if (DETAIL.test(" " + q.toLowerCase() + " ") && !hasNumbers)
      notes.push("The docs confirm this exists but do not give the amount, limit or steps.");
    if (viaSyn.length)
      notes.push("This is the closest wording in the docs. They don't mention " + viaSyn.map(function (w) { return "“" + w + "”"; }).join(" or ") + " specifically.");
    return Object.assign(base, {
      outcome: notes.length ? "partial" : "answered", sensitive: false,
      passages: picks.map(function (r) { return { p: r.d.p, lines: matchedLines(r.d.p, r.hit), score: r.score, hit: r.hit }; }),
      notes: notes, confidence: Math.min(1, top.hit.length / s.qc.length)
    });
  }

  function matchedLines(p, hit) {
    var all = p.items ? p.items.slice() : [p.text];
    var got = all.filter(function (line) {
      var cs = analyze(line).concepts; return hit.some(function (h) { return cs.indexOf(h) >= 0; });
    });
    return got.length ? got : (p.items ? [p.text] : [p.text]);
  }

  // ---------- outputs ----------
  function slackMessage(d) {
    var r = d.rule, lines = [];
    if (d.sensitive) {
      lines.push("Hi " + r.owner + ", I need help with something personal. Could we talk privately?");
      lines.push("Topic: " + r.label);
      if (r.askFor) lines.push("I can share: " + r.askFor);
    } else {
      lines.push("Hi " + r.owner + (d.outcome === "routed" ? ", routing this one to you:" : ", quick question the docs didn't answer:"));
      lines.push("> " + d.question);
      if (r.system && r.system !== "none") lines.push("Probably lives in: " + r.system);
      if (r.askFor) lines.push("Context: " + r.askFor);
    }
    return lines.join("\n");
  }

  function webhookPayload(d) {
    return {
      event: d.outcome === "routed" ? "ask_people.routed" : "ask_people.doc_gap",
      category: d.rule.label,
      owner: d.rule.owner,
      system: d.rule.system,
      sensitive: !!d.sensitive,
      question: d.sensitive ? null : d.question,
      matched_rule_line: d.rule.line,
      created_at: d.at
    };
  }

  function csvEscape(v) { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function gapsCsv(entries) {
    var rows = [["asked_at", "question", "outcome", "what_is_missing", "suggested_owner", "system"]];
    entries.forEach(function (e) {
      rows.push([e.at, e.question, e.outcome, e.outcome === "partial" ? e.notes.join(" ") : "No passage covers this",
        e.rule.owner, e.rule.system]);
    });
    return rows.map(function (r) { return r.map(csvEscape).join(","); }).join("\n");
  }

  // ---------- dropped documents ----------
  function chunkDocument(name, text, captured) {
    var src = { name: name, url: null, captured: captured, local: true };
    var clean = String(text).replace(/\r/g, "");
    if (/<\/?[a-z][\s\S]*>/i.test(clean) && /\.html?$/i.test(name)) {
      clean = clean.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<\/(p|h[1-6]|li|div|tr)>/gi, "\n\n").replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    }
    var out = [], heading = name, buf = [];
    function flush() {
      var body = buf.join(" ").replace(/\s+/g, " ").trim(); buf = [];
      if (body.length < 25) return;
      // split long sections into ~120-word passages
      var ws = body.split(" ");
      for (var i = 0; i < ws.length; i += 120) {
        out.push({ id: "local-" + out.length + "-" + name, src: src, title: heading, text: ws.slice(i, i + 120).join(" ") });
      }
    }
    clean.split(/\n/).forEach(function (line) {
      var h = line.match(/^\s{0,3}#{1,6}\s+(.*)$/);
      if (h) { flush(); heading = h[1].trim(); return; }
      if (!line.trim()) { flush(); return; }
      buf.push(line.replace(/^\s*[-*+]\s+/, "").trim());
    });
    flush();
    return out;
  }

  var api = { DEFAULT_RULES: DEFAULT_RULES, parseRules: parseRules, matchRule: matchRule, buildIndex: buildIndex,
    search: search, decide: decide, slackMessage: slackMessage, webhookPayload: webhookPayload, gapsCsv: gapsCsv,
    chunkDocument: chunkDocument, analyze: analyze };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AP_ENGINE = api;
})(this);
