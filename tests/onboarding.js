/* Checks for the onboarding plan generator. Run: node tests/onboarding.js [-v]
   Every role x country x (acquired or not) must give a plan; every item needs a citation or an owner;
   citations must point at a passage that is actually in the corpus; outside the US every
   country-specific item must go to a person. */
"use strict";
var C = require("../js/corpus.js"), E = require("../js/engine.js"), O = require("../js/onboarding.js");
var ix = E.buildIndex(C.PASSAGES), rules = E.parseRules(E.DEFAULT_RULES).rules;
var ids = {}; C.PASSAGES.forEach(function (p) { ids[p.id] = p; });
var verbose = process.argv.indexOf("-v") >= 0;

var fails = [], plans = 0, items = 0, tally = { desk: 0, partial: 0, person: 0, posting: 0, placeholder: 0 };
function fail(where, msg) { fails.push(where + ": " + msg); }

O.ROLES.forEach(function (r) {
  O.COUNTRIES.forEach(function (c) {
    [false, true].forEach(function (acq) {
      var where = r.id + "/" + c.id + (acq ? "/acquired" : "");
      var p = O.plan({ role: r.id, country: c.id, start: "2027-01-11", acquired: acq }, E, ix, rules);
      if (!p || !p.items.length) return fail(where, "no plan");
      plans++;
      O.PHASES.forEach(function (ph) { if (!p.items.some(function (it) { return it.phase === ph.id; })) fail(where, "empty phase " + ph.id); });
      p.items.forEach(function (it) {
        items++; tally[it.status]++;
        if (!O.STATUS[it.status]) fail(where, "bad status " + it.status + " on " + it.text);
        if (it.status === "desk" || it.status === "partial") {
          if (!it.cites || !it.cites.length) fail(where, "answered without a citation: " + it.text);
          else it.cites.forEach(function (ct) {
            if (!ids[ct.id]) fail(where, "cites a passage not in the corpus: " + ct.id);
            else if (ids[ct.id].title !== ct.title || ids[ct.id].src.url !== ct.url) fail(where, "citation mismatch: " + ct.id);
          });
        } else if (!it.owner) fail(where, "no owner: " + it.text);
        if (it.status === "placeholder" && !/Your process goes here/.test(it.note || "")) fail(where, "placeholder without the fill-in note: " + it.text);
        if (!c.us && it.countrySpecific && it.status !== "person") fail(where, "country item not routed to a person: " + it.text + " (" + it.status + ")");
        if (c.us && /\b(UK|Singapore|India|Switzerland|Europe|outside the US)\b/.test(it.text)) fail(where, "US plan mentions another country: " + it.text);
      });
      if (acq !== p.items.some(function (it) { return /carry over/.test(it.text); })) fail(where, "acquired-team item present: " + !acq);
      var csv = O.toCsv(p), lines = csv.trim().split("\n");
      // rows may contain quoted newlines only if a field has one; none do, so rows = items + header
      if (lines.length !== p.items.length + 1) fail(where, "CSV has " + lines.length + " lines for " + p.items.length + " items");
      if (verbose && r.id === "engineering" && !acq) {
        console.log("\n" + where);
        p.items.forEach(function (it) { console.log("  " + it.phase.padEnd(6) + " " + it.status.padEnd(11) + " " + (it.cite ? it.cite.id : it.owner).padEnd(26) + " " + it.text); });
      }
    });
  });
});
// role picker: one role-specific tools item per plan, listing exactly the tools in ROLE_TOOLS; no tools = placeholder
var fs = require("fs"), path = require("path"), byRole = {}, roleChecks = 0;
var derived = JSON.parse(fs.readFileSync(path.join(__dirname, "../qc/role_tools_2026-12-07.json"), "utf8"));
O.ROLES.forEach(function (r) {
  var rt = O.ROLE_TOOLS[r.id], p = O.plan({ role: r.id, country: "us", start: "2027-01-11" }, E, ix, rules);
  var rs = p.items.filter(function (it) { return it.roleSpecific; });
  roleChecks++;
  if (!rt) return fail("role/" + r.id, "no ROLE_TOOLS entry");
  if (rs.length !== 1) return fail("role/" + r.id, rs.length + " role-specific items");
  var it = rs[0];
  if (rt.tools.length) {
    if (it.status !== "posting") fail("role/" + r.id, "tools item status " + it.status);
    rt.tools.forEach(function (t) { if (it.text.indexOf(t[0]) < 0) fail("role/" + r.id, "missing tool " + t[0]); if (t[1] > rt.postings || t[1] < 1) fail("role/" + r.id, "bad count for " + t[0]); });
  } else if (it.status !== "placeholder") fail("role/" + r.id, "no public tools but not a placeholder");
  if (!it.source || it.source.url !== O.BOARD.url) fail("role/" + r.id, "no job-board source");
  // the counts must match the derivation file
  var d = derived[r.id];
  if (!d || d.postings !== rt.postings) fail("role/" + r.id, "postings differ from qc/role_tools_2026-12-07.json");
  else rt.tools.forEach(function (t) { if (d.tools[t[0]] !== t[1]) fail("role/" + r.id, t[0] + " count differs from the derivation file"); });
  byRole[r.id] = p.items.map(function (x) { return x.text + "|" + (x.note || ""); }).join("\n");
});
O.ROLES.forEach(function (a, i) { O.ROLES.slice(i + 1).forEach(function (b) { if (byRole[a.id] === byRole[b.id]) fail("role", a.id + " and " + b.id + " give the same plan"); }); });

// fixed-date public holidays: every listed date is flagged for its country, other days are not
var holChecks = 0;
O.COUNTRIES.forEach(function (c) {
  O.HOLIDAYS.all.concat(O.HOLIDAYS[c.id] || []).forEach(function (h) {
    holChecks++;
    var p = O.plan({ role: "engineering", country: c.id, start: "2027-" + h[0] }, E, ix, rules);
    var n = p.notes.filter(function (t) { return /fixed-date public holiday/.test(t); });
    if (n.length !== 1) fail("holiday/" + c.id, "2027-" + h[0] + " not flagged");
    else if (!/local or regional ones are not/.test(n[0])) fail("holiday/" + c.id, "note does not say local holidays are not checked");
  });
  var plain = O.plan({ role: "engineering", country: c.id, start: "2027-01-11" }, E, ix, rules);
  holChecks++;
  if (plain.notes.some(function (t) { return /fixed-date public holiday/.test(t); })) fail("holiday/" + c.id, "ordinary Monday flagged");
});
holChecks++;
if (O.plan({ role: "engineering", country: "uk", start: "2027-11-11" }, E, ix, rules).notes.some(function (t) { return /fixed-date public holiday/.test(t); })) fail("holiday", "US Veterans Day flagged for the UK");
holChecks++;
if (O.plan({ role: "engineering", country: "uk", start: "2026-07-04" }, E, ix, rules).notes.some(function (t) { return /Independence/.test(t); })) fail("holiday", "July 4 flagged for the UK");

// payday outside the US goes to the international owner, in the US to payroll
var payChecks = 0;
O.COUNTRIES.forEach(function (c) {
  var p = O.plan({ role: "sales", country: c.id, start: "2027-01-11" }, E, ix, rules);
  var it = p.items.filter(function (x) { return /payday|get paid/.test(x.text); })[0];
  payChecks++;
  if (!it) return fail("payday/" + c.id, "no payday item");
  if (c.us ? it.system !== "payroll system" : !/Oyster/.test(it.system)) fail("payday/" + c.id, "routed to " + it.owner + " / " + it.system);
});
console.log("role picker: " + roleChecks + " roles checked, every pair of roles gives a different plan; holidays: " + holChecks + " dates checked; payday routing: " + payChecks + " countries checked");

if (O.plan({ role: "engineering", country: "us", start: "not a date" }, E, ix, rules) !== null) fail("input", "bad date accepted");
var wk = O.plan({ role: "sales", country: "us", start: "2027-01-09" }, E, ix, rules);
if (!wk.notes.some(function (n) { return /Saturday/.test(n); })) fail("input", "weekend start not flagged");

console.log("onboarding: " + plans + " plans, " + items + " items (" + tally.desk + " desk-cited, " + tally.partial + " partly cited, " +
  tally.person + " to a person, " + tally.posting + " from public postings, " + tally.placeholder + " placeholders), " + fails.length + " failures");
fails.slice(0, 20).forEach(function (f) { console.log("  FAIL " + f); });
process.exit(fails.length ? 1 : 0);
