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
    "harass, harrass, discriminat, retaliat, hostile, bully, bulli, unsafe, complaint, misconduct, my manager is, report my, yell, scream, shout at, threat, intimidat, inappropriat, creep, uncomfortable, touched me, comment about my, comments about my, joke about my, jokes about my, remark about my, my age, my race, my gender, my religion, my body, my weight, my accent, whistleblow, treated unfairly, unfair | HRBP lead | none, confidential | person | what happened, when, who was involved",
    "medical leave, sick, leave of absence, unpaid leave, personal leave, go on leave, take leave, fmla, disability, surgery, diagnos, pregnan, maternity, paternity, parental leave, bereave, funeral, passed away, accommodation, short-term leave, long-term leave, time off for, need time off, need to take time off, burnout, burned out, burnt out, my mental health, therapy for me | HRBP | BambooHR | person | expected dates, location (country or state)",
    "paid wrong, underpaid, overpaid, underpay, missing pay, short paycheck, paycheck was short, wrong paycheck, paycheck is wrong, paycheck was wrong, didn't get paid, didnt get paid, wasn't paid, wasnt paid, not been paid, haven't been paid, havent been paid, never got paid, not paid, paid less, paid more than me, pay gap, payroll error, pay dispute, my salary, my comp, raise, bonus, promotion, pay band, salary band, compensation | People Ops, Total Rewards | Pave | person | pay date, what you expected vs received",
    "fired, terminat, resign, quit, layoff, laid off, pip, performance improvement, let go, severance, last day, two weeks notice, notice period, leaving the company | HRBP | Lattice | person | your manager, timing",
    "visa, h-1b, h1b, green card, immigration, relocat, moving to, move to, work from another country, work abroad, sponsor | People Ops | Oyster | person | current country, destination, dates",
    "equity, stock, options, rsu, vest, 83(b), exercise, carta, shares | Finance, Equity | Carta | person | grant date or grant ID",
    "payday, pay day, payroll, pay schedule, pay date, pay period, paycheck, pay stub, paystub, payslip, direct deposit, holiday pay, paid for holiday, overtime, time and a half, double time, paid out, payout, pay out, when do we get paid, day do we get paid, when do i get paid, when will i get paid, how often do we get paid, how often do i get paid, get paid on, get paid every, w-2, w2, w-4, w4, tax form, biweekly, bi-weekly | People Ops, Payroll | payroll system | route | which pay period",
    "outside the us, outside the u.s, non-us, international, abroad, overseas, another country, different country, digital nomad, london, uk, u.k, united kingdom, england, scotland, ireland, singapore, india, switzerland, swiss, germany, france, spain, portugal, italy, netherlands, poland, europe, emea, apac, latam, canada, mexico, brazil, argentina, colombia, japan, australia, philippines, my country, public holiday, bank holiday, local holiday, oyster, sequoia | People Ops | Oyster or SequoiaOne | route | country, employing entity",
    "phishing, suspicious, gift card, pretending to be, claiming to be, impersonat, weird email, strange email, weird text, asking for my password, asked for my password, asked me for my password, for my password, clicked a link, clicked on a link, hacked, compromised | Security | none | route | sender address, screenshot",
    "okta, password, login, log in, log into, sign in, signin, locked out, laptop, computer, broken, sso, 2fa, mfa, access to, permissions, slack access, vpn | IT | Okta | route | tool name, error message",
    "first day, first week, onboarding, buddy, start date, orientation, new hire checklist | People Ops | BambooHR | docs | start date, team, manager",
    "fake recruiter, scam, fraud | Security | none | docs | sender address, screenshot",
    "referral, refer a, interview, candidate, offer letter, ashby, hiring | Talent | Ashby | docs | role and candidate name",
    "enroll, open enrollment, dependent, beneficiary, spouse, insurance card, coverage, insurance | People Ops | BambooHR | docs | plan name, life event date",
    "reimburse, expense, receipt, stipend, allowance | Finance | none | docs | amount, receipt",
    "* | People Ops | none | docs | your question and any context"
  ].join("\n");

  // Safety net under the editable rules. It cannot be edited away: if a question reads like a personal
  // situation and no "person" rule caught it, it still goes to a person and the question is not kept.
  var NET = [
    ["Workplace concern", "HRBP lead", /\b(yell|scream|shout|swear(s|ing)? at|curs(es|ing) at|threat|intimidat|bull(y|ie|ied)|har+as+|hostile|toxic|abus|creep|uncomfortable|unsafe|scared|afraid|inappropriat|touch(ed|ing|es) me|grop|stalk|discrim|racis|sexis|ageis|homophob|transphob|retaliat|unfair|singled out|picked on|humiliat|demean|belittl|gaslight|won'?t stop|keeps? (texting|messaging|calling|touching|asking me|commenting|staring)|asked me out|(comment|joke|remark)s? about (my|me)|my (race|gender|age|religion|body|weight|accent|sexuality|ethnicity|appearance|looks)\b|who (do|should|can) i (tell|report|talk to about (my|a|the) (manager|boss|coworker|co-worker|lead|colleague))|report (my|a|him|her|them|someone|this|it|that)\b(?! (bug|phish|fraud|scam|recruit))|is (this|that|it) (allowed|legal|normal)\b|is (this|that) (ok|okay)\b|(is|can|should) my (manager|boss|lead|supervisor|coworker|co-worker|colleague) (allowed|supposed|legally|be able)|(manager|boss|supervisor|lead|coworker|co-worker|colleague)s? (keeps|always|constantly)\b|treated (diff|diffr|unfair|bad|worse|different)|hit(ting|s)? on me|flirt|sexual|date me|asked me out|(keeps?|kept|won'?t stop|wont stop) \w+ing( on| at| to| about| with)? me\b|because (i'?m|im|i am) (a |an )?(woman|female|girl|man|black|gay|lesbian|trans|old|older|young|muslim|jewish|christian|pregnant|disabled|latin|latina|latino|hispanic|asian|immigrant|mom|mother|dad|parent))/],
    ["Leave and health", "HRBP", /\b(sick|ill\b|surg|sugery|hospital|diagnos|cancer|pregnan|pregant|miscarr|injur|chronic|disabilit|accommodat|bereave|funeral|passed away|death in|grief|griev|burn(ed|t)? ?out|overwhelm|panic|anxiety|depress|suicid|self.harm|struggl|crying|cried|my mental health|medical (leave|condition|issue|emergency)|family emergency|caregiv|unpaid leave|leave of absence|personal leave|(take|go on|going on) (a )?leave\b|hurt (my|myself)|accident|sprain|broke my (arm|leg|wrist|ankle|hand|foot)|divorc|custody|domestic|my (wife|husband|partner|spouse|kid|child|son|daughter|mom|dad|mother|father|baby) (is|was|has|got|passed|died)|need (some )?time off|take (some )?time off for)/],
    ["Pay and compensation", "People Ops, Total Rewards", /\b(underpa|overpa|under paid|over paid|paid less|paid more|pay gap|missing (pay|money)|short (pay)?check|(pay)?check (was|is) (short|wrong|missing|late)|didn'?t get paid|wasn'?t paid|not (been )?paid|bonus|raise\b|promot|lowball)/],
    ["Pay and compensation", "People Ops, Total Rewards", /^(?=.*\b(pay|paid|paycheck|paystub|salary|wage|wages|direct deposit|deposit|check|bonus|commission|overtime)\b)(?=.*\b(havent|haven'?t|hasnt|hasn'?t|didn'?t|didnt|did not|never|not|missing|late|wrong|short|incorrect|less than|still)\b)/],
    ["Exit or performance", "HRBP", /\b((when|if|after|before|once) i (leave|quit|go)\b|(i'?m|im|i am) leaving\b|(planning|thinking|plan) (on |about |of |to )?leav|offboard|exit interview|(give|giving|put in|putting in|my) notice\b|job offer|another offer|other offer|competing offer|counter.?offer|offer from (another|a different)|interviewing (elsewhere|somewhere|at another)|another company|looking for (a new|another) job)/],
    ["Exit or performance", "HRBP", /\b(quit(s|ting)?\b|resign|fired|fire me|laid off|layoff|terminat|pip\b|performance plan|let go|severance|leaving (the company|deepgram)|notice period|two weeks)/]
    ,
    ["Personal records", "HRBP", /\b(legal name|name change|change my name|preferred name|pronoun|transition(ing)?\b|marri(ed|age)|my (address|ssn|social security))/],
    // last: anything about a specific person at work is personal enough to keep out of the log
    ["Workplace concern", "HRBP lead", /\b((my|our) (manager|manger|managr|mngr|mgr|boss|supervisor|lead|team lead|tech lead|coworker|co-worker|cowork|colleague|collegue|coleague|teammate|skip.level|director|vp)|someone (at work|on my team|in my team|i work with)|(a|one) (coworker|co-worker|colleague|teammate))\b/]
  ];
  function safetyNet(question, rules) {
    var n = normalize(question).replace(/harr?assment (prevention )?training|compliance training/g, " ");
    for (var i = 0; i < NET.length; i++) {
      var m = n.match(NET[i][2]);
      if (!m) continue;
      var label = NET[i][0], rule = null;
      for (var k = 0; k < rules.length; k++) if (rules[k].mode === "person" && rules[k].label === label) { rule = rules[k]; break; }
      rule = rule || { line: 0, keywords: [], owner: NET[i][1], system: "none", mode: "person", askFor: "", label: label };
      return { rule: rule, keyword: m[0].trim() };
    }
    return null;
  }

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
    [/training|ethena/, "Compliance training"], [/fake recruiter/, "Recruiter scams"], [/phishing|suspicious|scam|fraud/, "Security"], [/payday/, "Payroll"],
    [/harass|discriminat|complaint|bully/, "Workplace concern"],
    [/leave|fmla|pregnan/, "Leave and health"], [/pay|salary|comp/, "Pay and compensation"],
    [/fired|terminat|resign/, "Exit or performance"], [/visa|immigration|relocat/, "Immigration and relocation"],
    [/equity|vest|carta/, "Equity"], [/okta|password|laptop/, "Access and accounts"],
    [/phishing|scam|fraud/, "Security"], [/referral|interview|ashby/, "Recruiting"], [/fake recruiter/, "Recruiter scams"],
    [/enroll|dependent|insurance/, "Benefits enrollment"], [/international|outside the us/, "Country-specific"], [/onboarding|first day/, "Onboarding"], [/reimburse|expense|stipend/, "Expenses and stipends"]
  ];
  function labelFor(kws) {
    var j = kws.join(" ");
    if (j === "*") return "General";
    for (var i = 0; i < LABELS.length; i++) if (LABELS[i][0].test(kws[0])) return LABELS[i][1];
    for (i = 0; i < LABELS.length; i++) if (LABELS[i][0].test(j)) return LABELS[i][1];
    return kws[0].charAt(0).toUpperCase() + kws[0].slice(1);
  }

  function normalize(q) {
    return " " + String(q).toLowerCase().replace(/401\s*\(\s*k\s*\)|401\s*-?\s*k\b/g, "401k").replace(/[’']/g, "'")
      .replace(/[^a-z0-9@'().\-]+/g, " ").replace(/\s+/g, " ").trim() + " ";
  }

  function matchRule(question, rules) {
    var n = normalize(question);
    for (var i = 0; i < rules.length; i++) {
      var r = rules[i];
      for (var k = 0; k < r.keywords.length; k++) {
        var kw = r.keywords[k];
        if (kw === "*") return { rule: r, keyword: null };
        if (keywordRe(kw).test(n)) return { rule: r, keyword: kw };
      }
    }
    return { rule: rules[rules.length - 1], keyword: null };
  }

  // A keyword matches at a word start. One word of 5+ letters matches any ending ("terminat" -> terminated).
  // Words of 5 letters or fewer take only plain endings ("quit" -> quitting, not "quite"; "india" not "indiana"),
  // and phrases must end at a word break ("my age" is not "my agenda").
  var KW_CACHE = {};
  function keywordRe(kw) {
    if (KW_CACHE[kw]) return KW_CACHE[kw];
    var esc = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), tail = "";
    if (/\s/.test(kw)) tail = "(s|es)?(?![a-z0-9])";
    else if (kw.length <= 5) tail = "(s|es|ed|d|ing|ting|ping|ted|ped|med|mer|ming|y|'s)?(?![a-z0-9])";
    return (KW_CACHE[kw] = new RegExp("[^a-z0-9]" + esc + tail));
  }

  // ---------- text processing ----------
  var STOP = ("a an the and or but if of to in on at for from by with about into over under is are was were be been being am " +
    "do does did doing done have has had having can could should would will shall may might must i me my mine we us our ours you your " +
    "they them their it its this that these those there here what which who whom whose when where why how much many any some all " +
    "get gets got getting give gives offer offers offered provide provides company deepgram employee employees team staff people " +
    "please thanks hi hello know tell need want like just also there's i'm what's is there are there anything something info information " +
    "policy policies kind type sort work working job one fully really actually still currently ever usually right now day days week weeks month months year years someone say saying said ask asked asking they're keep keeps benefit benefits perk perks use using allowed okay ok long often soon go going off after whats im dont doesnt cant wont isnt arent ive id youre theyre hows wheres whos thats theres lets didnt havent hasnt wasnt gonna wanna u ur pls plz thx yall guys hey yo lol btw out up").split(" ");
  // query words narrower than the doc wording they match: answer, but say the docs do not confirm the specific thing
  var NARROW = {}; ("gym fitness therapy therapist counseling monitor desk chair keyboard headphone glasses doctor dentist book class course " +
    "certification expense reimburse reimbursement hsa fsa commuter retreat chatgpt llm meetup dei diversity").split(" ").forEach(function (w) { NARROW[w] = 1; });
  // narrow words close enough to the doc wording to support a partial answer (gym -> wellness stipend);
  // the rest (hsa -> tax savings, monitor -> equipment stipend) never count as evidence on their own
  var CLOSE = {}; "gym fitness therapy therapist counseling glasses doctor dentist book class course certification retreat".split(" ").forEach(function (w) { CLOSE[w] = 1; });
  function isNarrow(w) { return !!(NARROW[w] || NARROW[stem(w)]); }
  function isClose(w) { return !!(CLOSE[w] || CLOSE[stem(w)]); }
  var STOPSET = {}; STOP.forEach(function (w) { STOPSET[w] = 1; });
  // common words that show up in passages but never name a topic on their own ("paid" in "Paid company
  // holidays", "security" in "Security today"). A shared generic word is not evidence of a shared topic.
  var GENERIC = {}; ("paid pay time leave new make take care yourself best great good better fast support program plan " +
    "well move moving today tomorrow security place help trust idea voice wherever anywhere everywhere anything everyone " +
    "change start first come came free bring thing stuff question deliver own ownership money " +
    // question-frame words: how the question is asked, not what it is about
    "includ include available availability provid provide contribution contribut contribute life session rule detail kid child children son daughter spouse partner husband wife wive family dependent parent cover eligible eligibility cost price amount exist").split(" ").forEach(function (w) { GENERIC[w] = 1; });

  // canonical concepts: query and passage words map to the same concept id
  var SYN = {
    pto: "pto", vacation: "pto", timeoff: "pto", holiday: "holiday", holidays: "holiday",
    "401k": "401k", retirement: "401k", match: "401k",
    medical: "medical", health: "medical", healthcare: "medical", doctor: "medical", dental: "dental", dentist: "dental",
    vision: "vision", eye: "vision", glasses: "vision",
    stipend: "stipend", allowance: "stipend", budget: "stipend",
    learn: "learn", learning: "learn", education: "learn", course: "learn", class: "learn", certification: "learn", training: "learn", book: "learn", books: "learn",
    conference: "conference", conferences: "conference", speak: "speaking", speaking: "speaking",
    equipment: "equipment", tool: "equipment", tools: "equipment", monitor: "equipment", desk: "equipment", chair: "equipment", keyboard: "equipment", headphone: "equipment",
    office: "office", upgrade: "upgrade", setup: "office",
    mental: "mental", therapy: "mental", therapist: "mental", counsel: "mental", counseling: "mental",
    wellness: "wellness", gym: "wellness", fitness: "wellness",
    remote: "remote", home: "remote", wfh: "remote", "remote-first": "remote",
    erg: "erg", ergs: "erg", dei: "erg", diversity: "erg", resource: "erg", group: "erg", affinity: "erg",
    offsite: "offsite", offsites: "offsite", retreat: "offsite", meetup: "offsite",
    tax: "tax", fsa: "tax", hsa: "tax", commuter: "tax",
    life: "life", insurance: "insurance",
    recruiter: "recruiter", recruiting: "recruiter", recruitment: "recruiter", fake: "fake", scam: "fake", fraud: "fake", phishing: "fake", impersonat: "fake", legitimate: "legit", legit: "legit", real: "legit",
    principle: "principle", principles: "principle", value: "value", values: "value",
    feedback: "feedback", ai: "ai", chatgpt: "ai", llm: "ai", agent: "ai",
    parental: "parental", maternity: "parental", paternity: "parental",
    email: "email", address: "email", cover: "cover", covered: "cover", coverage: "cover", covers: "cover", expense: "stipend", reimburse: "stipend", reimbursement: "stipend",
    hire: "newhire", "new-hire": "newhire", start: "newhire", join: "newhire", onboard: "newhire", banking: "bank"
  };

  // synonyms that must not be reached by stemming ("booking" is not "book")
  var NOSTEM = { book: 1 };
  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 4 && /sses$/.test(w)) return w.slice(0, -2);
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function words(text) {
    return normalize(text).replace(/(\w)-(\w)/g, "$1 $2").replace(/paid time off|time off|days off/g, " pto ").replace(/new hire/g, " new-hire ").replace(/\bpay for( me)?( to)?/g, " ").replace(/[().]/g, " ").split(/[\s\-]+/).map(function (w) { return w.replace(/^'+|'+$/g, ""); })
      .filter(function (w) { return w && !STOPSET[w] && w.length > 1; });
  }
  function concept(w) {
    if (SYN[w]) return SYN[w];
    var s = stem(w);
    if (SYN[s] && !NOSTEM[s]) return SYN[s];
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
      // where a passage has bullets, its intro line is a slogan ("This industry moves fast"): only the
      // title and bullets count as evidence of what the passage is about
      var core = {}; analyze(p.title + ". " + (p.items ? p.items.join(". ") : p.text)).concepts.forEach(function (c) { core[c] = 1; });
      return { p: p, tf: tf, len: a.concepts.length, stems: a.stems, core: core };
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
        var w = GENERIC[c] ? 0.15 : 1; // a shared generic word barely moves the ranking
        s += w * idf(ix, c) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / ix.avg));
        // the employee's own word appears in the passage (not only a synonym): small boost
        var lit = qws.some(function (w) { return concept(w) === c && d.stems[stem(w)]; });
        if (lit) s += w * 0.5 * idf(ix, c);
        // a match only through a narrower word (gym -> wellness) is weak evidence
        if (!GENERIC[c] && d.core[c] && (lit || qws.some(function (w) { return concept(w) === c && (!isNarrow(w) || isClose(w)); }))) strong++;
      });
      return { d: d, score: s, hit: hit, strong: strong };
    }).sort(function (a, b2) { return b2.score - a.score; });
    return { q: q, qc: qc, topics: qc.filter(function (c) { return !GENERIC[c]; }), results: scored };
  }

  // ---------- decision ----------
  // What the question asks for, and the caveat when the quoted lines can't support it
  var INTENTS = [
    [/(paying for|pay for|pays for|paid for by|cover(s|ed)? the cost|who pays|company pay|reimburs)/, "The docs confirm this exists but don't say who pays or what's covered."],
    [/\b(when|what (day|date|time)|which (day|date)s?|how soon|schedule|deadline|by what date)\b/, "The docs confirm this exists but don't give dates or timing."],
    [/(how much|how many|how long|\bfree\b|cost|price|premium|expensive|cheap|out of pocket|amount|\$|dollars?|\blimit|\bcap\b|\bmax|percent|\bweeks\b|\bdays\b)/, "The docs confirm this exists but do not give the amount, cost, limit or length."],
    [/(how (do|can|should) i|where (do|can) i|\bsubmit|\bclaim|\bapply|sign up|enroll|steps|process|pay for|cover the cost|eligib|which provider|what plan|who qualifies)/, "The docs confirm this exists but don't give the steps or who is eligible."],
    [/(policy|policies|rules|details|how does .* work|what counts)/, "The docs name this but give no details or rules."]
  ];
  var COVERAGE_MIN = 0.6, SCORE_MIN = 1.2;

  var FAMILY = /\b(kids?|child|children|sons?|daughters?|spouses?|partners?|husbands?|wives|wife|family|families|dependents?|parents?)\b/;
  var ROUTE_WHY = {
    "Country-specific": "The loaded docs don't say which country they cover, so they can't answer this safely.",
    "Payroll": "Pay dates and pay documents come from payroll, not from the careers page.",
    "Access and accounts": "It needs someone with admin access, not a quote from the docs.",
    "Security": "Treat it as a possible security issue: don't reply or click, report it."
  };

  // share of the question's topic words the passage covers (generic words count neither way)
  function coverage(r, s) { return r.hit.filter(function (c) { return !GENERIC[c]; }).length / Math.max(1, s.topics.length); }

  function decide(question, ix, rules) {
    var q = String(question || "").trim();
    if (!q) return null;
    var m = matchRule(q, rules), rule = m.rule, net = null;
    // runs before retrieval: anything that reads like a personal situation goes to a person
    if (rule.mode !== "person") { net = safetyNet(q, rules); if (net) { m = net; rule = net.rule; } }
    var base = { question: q, rule: rule, keyword: m.keyword, net: !!net, at: new Date().toISOString() };

    if (rule.mode === "person") {
      return Object.assign(base, { outcome: "routed", sensitive: true,
        reason: net ? "This reads like a personal situation, so it goes to a person even though no rule names it. When unsure, the desk routes and keeps nothing."
          : rule.label + " questions always go to a person, even when the docs mention the topic." });
    }
    if (rule.mode === "route") {
      return Object.assign(base, { outcome: "routed", sensitive: false,
        reason: rule.label + " questions go to " + rule.owner + ". " + (ROUTE_WHY[rule.label] || "This needs someone who can act on it, not a quote from the docs.") });
    }

    var s = search(ix, q), top = s.results[0];
    // "what benefits do we get?" has no specific term: show the benefits overview
    if (!s.qc.length && /benefit|perk/i.test(q)) {
      var overview = ix.docs.filter(function (d) { return /^Benefits/.test(d.p.title); });
      if (overview.length) return Object.assign(base, { outcome: "answered", sensitive: false, notes: [], confidence: 1,
        passages: overview.map(function (d) { return { p: d.p, lines: d.p.items || [d.p.text], score: 1 }; }) });
    }
    var ok = top && top.score >= SCORE_MIN && s.topics.length > 0 && top.strong > 0 && coverage(top, s) >= COVERAGE_MIN;
    if (!ok) {
      return Object.assign(base, { outcome: "gap", sensitive: false,
        reason: !s.qc.length ? "The question is too short to match against the docs." : !s.topics.length ? "The question has no specific topic the docs could match, only general words." : "No passage in the loaded docs covers this well enough to quote.",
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
      if (isNarrow(w) && lead.hit.indexOf(c) >= 0 && !lead.d.stems[stem(w)] && viaSyn.indexOf(w) < 0) viaSyn.push(w);
    });
    var lines = matchedLines(lead.d.p, lead.hit);
    var hasNumbers = /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|half|percent)\b/i.test(lines.join(" ").replace(/401\(k\)/g, "").replace(/one-time/gi, ""));
    // a line that only names a benefit ("Flexible PTO") can't answer how, when or what the rules are
    var nameOnly = lines.every(function (l) { return l.split(/\s+/).length <= 8; });
    var notes = [];
    var ql = " " + q.toLowerCase() + " ";
    if (!hasNumbers) for (var ii = 0; ii < INTENTS.length; ii++) {
      if (!INTENTS[ii][0].test(ql)) continue;
      if (ii >= 3 && !nameOnly) break;
      notes.push(INTENTS[ii][1]); break;
    }
    if (FAMILY.test(ql) && !/famil|dependent|spouse|child/i.test(lines.join(" ")))
      notes.push("The docs don't say whether this extends to family members.");
    // a specific thing in the question that the quoted passage never mentions ("yoga")
    var unmet = [];
    words(q).forEach(function (w) {
      var c = concept(w);
      if (!GENERIC[c] && lead.hit.indexOf(c) < 0 && unmet.indexOf(w) < 0 && !FAMILY.test(w)) unmet.push(w);
    });
    if (unmet.length)
      notes.push("The docs don't mention " + unmet.map(function (w) { return "“" + w + "”"; }).join(" or ") + ".");
    if (viaSyn.length)
      notes.push("This is the closest wording in the docs. They don't mention " + viaSyn.map(function (w) { return "“" + w + "”"; }).join(" or ") + " specifically.");
    return Object.assign(base, {
      outcome: notes.length ? "partial" : "answered", sensitive: false,
      passages: picks.map(function (r) { return { p: r.d.p, lines: matchedLines(r.d.p, r.hit), score: r.score, hit: r.hit }; }),
      notes: notes, confidence: Math.min(1, coverage(top, s))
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
