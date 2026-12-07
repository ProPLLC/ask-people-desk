/* Onboarding plan generator. Pure functions, no network, no storage.
   Every plan item that is a question goes through the same engine as the desk (decide), so an item is
   "the desk can answer this" only when a loaded passage proves it, and the citation is that passage.
   Items Deepgram has not published are placeholders: "your process goes here", for a People lead to fill.
   Sources for the lists below (public, see RESEARCH.md and DOSSIER.md):
   - role families: departments with open roles on Deepgram's public Ashby board, read 2026-12-02
   - countries: locations on that board and the careers page (APAC HQ Singapore, London, India,
     Switzerland, EU remote), read 2026-12-02
   - systems: tools named in the People AI Operations Specialist posting. Owners are guesses, like the
     routing rules. */
(function (root) {
  "use strict";

  var ROLES = [
    { id: "engineering", label: "Engineering" },
    { id: "research", label: "Research" },
    { id: "product", label: "Product" },
    { id: "sales", label: "Sales and business development" },
    { id: "gtm", label: "Customer success and GTM operations" },
    { id: "marketing", label: "Marketing" },
    { id: "ga", label: "Finance, legal or people" }
  ];

  // "place" is how the country is said inside a question, so the desk's country rule catches it
  var COUNTRIES = [
    { id: "us", label: "United States", us: true },
    { id: "uk", label: "United Kingdom (London)", place: "the UK" },
    { id: "sg", label: "Singapore", place: "Singapore" },
    { id: "in", label: "India", place: "India" },
    { id: "ch", label: "Switzerland", place: "Switzerland" },
    { id: "eu", label: "Elsewhere in Europe (remote)", place: "Europe" },
    { id: "other", label: "Another country", name: "a country outside the US", place: "my country outside the US" }
  ];

  var PHASES = [
    { id: "before", label: "Before day 1" },
    { id: "day1", label: "Day 1" },
    { id: "week1", label: "Week 1" },
    { id: "day30", label: "By day 30" }
  ];

  // Tools and languages named in each family's open postings on Deepgram's public job board, read 2026-12-07
  // (counts per posting; derivation and posting titles in qc/role_tools_2026-12-07.json). Two hits were
  // dropped as not internal tools: "a customer's Slack channel" (Engineering) and Deepgram's own MCP server (Product).
  var BOARD = { title: "Deepgram open roles", source: "jobs.ashbyhq.com/Deepgram", url: "https://jobs.ashbyhq.com/Deepgram", captured: "2026-12-07" };
  var ROLE_TOOLS = {
    engineering: { depts: "Engineering, Applied Engineering and Data", postings: 8,
      tools: [["Python", 7], ["TypeScript", 4], ["Kotlin", 3], ["Rust", 3], ["Kubernetes", 2], ["Docker", 2]],
      ramp: "Two of these postings (Forward-Deployed Engineer and Senior Pre-Sales Solutions Engineer) describe their own first-90-days ramp. Use it where it applies." },
    research: { depts: "Research", postings: 9, tools: [["Python", 6], ["PyTorch", 6], ["Kubernetes", 1], ["Docker", 1]] },
    product: { depts: "Product", postings: 3, tools: [] },
    sales: { depts: "Sales and Business Development", postings: 8, tools: [["Salesforce", 1], ["Slack", 1], ["AWS Partner Central", 1]],
      gap: "The six account executive postings name no tools; these come from the two partner postings." },
    gtm: { depts: "Customer Success", postings: 3, tools: [["Salesforce", 2], ["n8n", 2], ["Workato", 2], ["Retool", 2], ["Claude", 2], ["Cursor", 2], ["Python", 1], ["TypeScript", 1]] },
    marketing: { depts: "Marketing", postings: 4, tools: [["Salesforce", 2], ["HubSpot", 1], ["n8n", 1], ["Claude", 1], ["MCP", 1], ["dbt", 1], ["Python", 1]] },
    ga: { depts: "Legal, Finance and People", postings: 3,
      tools: [["Salesforce", 1], ["Ashby", 1], ["BambooHR", 1], ["Lattice", 1], ["Pave", 1], ["Carta", 1], ["Metaview", 1], ["Ethena", 1], ["Slack", 1], ["Glean", 1], ["Notion", 1], ["Okta", 1], ["n8n", 1], ["Workato", 1], ["Zapier", 1], ["MCP", 1]],
      gap: "Salesforce is from the Deal Desk posting; the rest are from the People posting. The legal posting names none." }
  };

  // Fixed-date national public holidays only. Moving holidays (Thanksgiving, Easter Monday, Lunar New Year,
  // Diwali, Hari Raya) and regional or local ones are not checked, and the note says so.
  var HOLIDAYS = {
    all: [["01-01", "New Year's Day"], ["12-25", "Christmas Day"]],
    us: [["06-19", "Juneteenth"], ["07-04", "Independence Day"], ["11-11", "Veterans Day"]],
    uk: [["12-26", "Boxing Day"]],
    sg: [["05-01", "Labour Day"], ["08-09", "National Day"]],
    in: [["01-26", "Republic Day"], ["08-15", "Independence Day"], ["10-02", "Gandhi Jayanti"]],
    ch: [["08-01", "Swiss National Day"]],
    eu: [["05-01", "Labour Day, a public holiday in most EU countries"]]
  };
  function holidayOn(country, md) {
    var list = HOLIDAYS.all.concat(HOLIDAYS[country.id] || []);
    for (var i = 0; i < list.length; i++) if (list[i][0] === md) return list[i][1];
    return null;
  }

  var PH = "Your process goes here";
  // q: same question for everyone. qUS / qIntl: country-specific (benefits, payroll, holidays, equipment).
  // task: something a person does, with a guessed owner; always a placeholder until a People lead fills it.
  var ITEMS = [
    { phase: "before", task: "Finish the offer and new-hire paperwork.", owner: "Talent, then People Ops", system: "Ashby, BambooHR",
      fill: "which forms, where they are signed, by when" },
    { phase: "before", q: "How do I know an email from a Deepgram recruiter is real?" },
    { phase: "before", country: true, qUS: "When do I get my laptop?", qIntl: "When will my laptop ship to {place}?" },
    { phase: "before", country: true, qUS: "Is there a new-hire office upgrade stipend?", qIntl: "Does the new-hire office stipend apply in {place}?" },
    { phase: "before", acquired: true, task: "Which of your current accounts, tools and benefits carry over, and the date each one switches.",
      owner: "People Ops and IT", system: "BambooHR, Okta", fill: "a per-acquisition checklist and the switch dates" },
    { phase: "day1", task: "First-day agenda: welcome call, who you meet, what you set up first.", owner: "Manager and People Ops", system: "Slack, Google Workspace",
      fill: "the day-1 agenda and who runs each part" },
    { phase: "day1", q: "How do I set up Okta?" },
    { phase: "day1", q: "Who is my onboarding buddy?" },
    { phase: "day1", q: "What are the company values?" },
    { phase: "day1", q: "What are the Operating Principles?" },
    { phase: "week1", country: true, qUS: "How do I enroll in medical, dental and vision coverage?", qIntl: "How do benefits work in {place}?" },
    { phase: "week1", country: true, qUS: "When do I get paid?", qIntl: "When is payday in {place}?" },
    { phase: "week1", country: true, qUS: "Do we have a 401(k) match?", qIntl: "What retirement plan do employees in {place} get?" },
    { phase: "week1", country: true, qUS: "Do we get paid company holidays?", qIntl: "Which public holidays apply in {place}?" },
    { phase: "week1", q: "Is there compliance training I need to complete?" },
    { phase: "week1", q: "Do we get AI tools and enablement?" },
    { phase: "week1", roleTools: true },
    { phase: "week1", role: true, task: "{role} ramp: first tasks, the systems you need access to, who reviews your first work.", owner: "Hiring manager", system: "none",
      fill: "the {role} ramp plan" },
    { phase: "day30", q: "How does performance feedback work?" },
    { phase: "day30", task: "30-day check-in with your manager.", owner: "Manager", system: "Lattice", fill: "the format, the questions and where the notes live" },
    { phase: "day30", q: "Is there a learning stipend?" },
    { phase: "day30", q: "Are there Employee Resource Groups?" },
    { phase: "day30", q: "Is there a quarterly productivity stipend?" }
  ];

  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setUTCDate(x.getUTCDate() + n); return x; }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function parseDay(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; }
  var DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  // opts: { role, country, start: "YYYY-MM-DD", acquired: bool }. E: the engine; ix, rules: the desk's index and rules.
  function plan(opts, E, ix, rules) {
    var role = byId(ROLES, opts.role), country = byId(COUNTRIES, opts.country), start = parseDay(opts.start);
    if (!role || !country || !start) return null;
    var notes = [];
    var dow = start.getUTCDay();
    if (dow === 0 || dow === 6) notes.push("The start date is a " + DOW[dow] + ". Check it with People Ops.");
    var hol = holidayOn(country, iso(start).slice(5));
    if (hol) notes.push(iso(start) + " is " + hol + ", a fixed-date public holiday " + (country.id === "other" ? "in many countries" : "in " + (country.name || country.place || "the US")) +
      ". Pick another start day or check with People Ops. Only fixed-date national holidays are checked here; moving holidays, weekend substitute days and local or regional ones are not.");
    if (!country.us) notes.push("Benefits, payroll, public holidays and equipment shipping in " + (country.name || country.label) + " go to a person: the public pages describe US benefits only.");
    var dates = {
      before: "before " + iso(start),
      day1: iso(start),
      week1: iso(start) + " to " + iso(addDays(start, 6)),
      day30: "by " + iso(addDays(start, 29))
    };
    var items = [];
    ITEMS.forEach(function (it) {
      if (it.acquired && !opts.acquired) return;
      var base = { phase: it.phase, date: dates[it.phase], countrySpecific: !!it.country };
      if (it.roleTools) {
        var rt = ROLE_TOOLS[role.id], names = rt.tools.map(function (t) { return t[0]; });
        var src = "Named in Deepgram's open " + rt.depts + " postings (" + rt.postings + " on " + BOARD.captured + ")";
        if (names.length) {
          items.push(Object.assign(base, { kind: "task", roleSpecific: true, status: "posting", owner: "Hiring manager, then IT", system: "Okta",
            text: "Get access to the tools your team's postings name: " + names.join(", ") + ".",
            note: src + ": " + rt.tools.map(function (t) { return t[0] + " " + t[1]; }).join(", ") + "." + (rt.gap ? " " + rt.gap : "") + (rt.ramp ? " " + rt.ramp : "") + " Which of these your team uses day to day: confirm with your manager.",
            source: BOARD }));
        } else {
          items.push(Object.assign(base, { kind: "task", roleSpecific: true, status: "placeholder", owner: "Hiring manager, then IT", system: "Okta",
            text: "Get access to the tools your team uses.",
            note: PH + ": the tool list for " + role.label.toLowerCase() + ". " + src + ", and they name no internal tools.", source: BOARD }));
        }
        return;
      }
      if (it.task) {
        var t = it.task.replace("{role}", role.label);
        items.push(Object.assign(base, { kind: "task", text: t, status: "placeholder", owner: it.owner, system: it.system,
          note: PH + ": " + it.fill.replace("{role}", role.label.toLowerCase()) + "." }));
        return;
      }
      var q = it.q || (country.us ? it.qUS : it.qIntl.replace("{place}", country.place));
      var d = E.decide(q, ix, rules);
      var item = Object.assign(base, { kind: "question", text: q, q: q, owner: d.rule.owner, system: d.rule.system });
      if (d.outcome === "answered" || d.outcome === "partial") {
        var p = d.passages[0];
        item.status = d.outcome === "partial" ? "partial" : "desk";
        item.answer = p.lines.join("; ");
        item.cites = d.passages.map(function (x) { return { id: x.p.id, title: x.p.title, source: x.p.src.name, url: x.p.src.url || "", captured: x.p.src.captured }; });
        item.cite = item.cites[0];
        if (d.outcome === "partial") item.note = (d.notes && d.notes[0]) || "The docs confirm this exists but not the details.";
      } else if (d.outcome === "routed") {
        item.status = "person";
        item.note = d.sensitive ? "Private: the desk routes it and keeps nothing." : d.reason;
      } else {
        item.status = "placeholder";
        item.note = PH + ": the loaded docs don't cover this yet, so it is on the doc gaps list.";
      }
      items.push(item);
    });
    return { role: role, country: country, start: iso(start), acquired: !!opts.acquired, notes: notes, phases: PHASES, items: items };
  }

  var STATUS = { desk: "desk answers, cited", partial: "desk answers in part, cited", person: "a person owns this", posting: "from Deepgram's public job postings", placeholder: "placeholder, People lead fills in" };
  function csvCell(v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCsv(p) {
    var rows = [["phase", "when", "item", "status", "owner", "system", "citation", "source_url", "note"]];
    p.items.forEach(function (it) {
      var ph = byId(PHASES, it.phase).label;
      rows.push([ph, it.date, it.text, STATUS[it.status], it.status === "desk" || it.status === "partial" ? "" : it.owner, it.system === "none" ? "" : it.system,
        it.cites ? it.cites.map(function (c) { return c.title + " (" + c.source + ", captured " + c.captured + ")"; }).join("; ") : it.source ? it.source.title + " (" + it.source.source + ", read " + it.source.captured + ")" : "",
        it.cite ? it.cite.url : it.source ? it.source.url : "", it.note || ""]);
    });
    return rows.map(function (r) { return r.map(csvCell).join(","); }).join("\n") + "\n";
  }

  var api = { ROLES: ROLES, COUNTRIES: COUNTRIES, PHASES: PHASES, ITEMS: ITEMS, STATUS: STATUS, ROLE_TOOLS: ROLE_TOOLS, HOLIDAYS: HOLIDAYS, BOARD: BOARD, plan: plan, toCsv: toCsv };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AP_ONBOARD = api;
})(this);
