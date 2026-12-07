// Runs the shared question checks. Usage: node tests/eval.js [-v]   (exit 1 on any wrong result)
const E = require("../js/engine.js"), C = require("../js/corpus.js"), V = require("../js/evalset.js");
const R = V.runAll(E, C), verbose = process.argv.includes("-v");
function report(name, rows) {
  const n = k => rows.filter(r => r.ok && (Array.isArray(k) ? k.includes(r.expect) : r.expect === k)).length;
  const wrong = rows.filter(r => !r.ok), cw = rows.filter(r => r.confidentWrong).length;
  if (verbose) rows.forEach(r => console.log(`${r.ok ? "ok   " : "WRONG"} ${(r.got + (r.gotCite ? ":" + r.gotCite : ":" + r.owner)).padEnd(34)} ${r.q}`));
  console.log(`${name}: ${rows.length} questions, ${n("answer")} answered with right citation, ${n(["route","sensitive"])} routed (${n("sensitive")} as sensitive), ${n(["noanswer","safe","atmost"])} correctly not answered or only partly, ${wrong.length} wrong (${cw} confident wrong answers)`);
  wrong.forEach(r => console.log(`  WRONG  ${r.q}  expected ${r.expect}${r.cite ? ":" + r.cite : ""}  got ${r.got}${r.gotCite ? ":" + r.gotCite : ""}`));
  return wrong.length;
}
const bad = report("main", R.main) + report("holdout", R.holdout) + report("found-in-review", R.found) + report("dropped-doc", R.local) + report("country-pay", R.countryPay);
// privacy sweep: every sensitive route in every set keeps the question out of the log record, Slack draft and webhook
const rules = E.parseRules(E.DEFAULT_RULES).rules, ix = E.buildIndex(C.PASSAGES);
let sens = 0, leaks = 0;
[].concat(V.MAIN, V.HOLDOUT, V.FOUND, V.COUNTRY_PAY).forEach(row => {
  const d = E.decide(row[0], ix, rules); if (!d.sensitive) return; sens++;
  const kept = JSON.stringify({ log: { outcome: d.outcome, sensitive: d.sensitive, rule: d.rule, at: d.at }, slack: E.slackMessage(d), hook: E.webhookPayload(d) }).toLowerCase();
  if (kept.includes(row[0].toLowerCase()) || E.webhookPayload(d).question !== null) { leaks++; console.log("  LEAK  " + row[0]); }
});
console.log(`privacy: ${sens} sensitive routes checked, ${leaks} kept the question`);
process.exit(bad || leaks ? 1 : 0);
