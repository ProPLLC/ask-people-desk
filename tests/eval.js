// Runs the shared question checks. Usage: node tests/eval.js [-v]   (exit 1 on any wrong result)
const E = require("../js/engine.js"), C = require("../js/corpus.js"), V = require("../js/evalset.js");
const R = V.runAll(E, C), verbose = process.argv.includes("-v");
function report(name, rows) {
  const n = k => rows.filter(r => r.ok && r.expect === k).length;
  const wrong = rows.filter(r => !r.ok), cw = rows.filter(r => r.confidentWrong).length;
  if (verbose) rows.forEach(r => console.log(`${r.ok ? "ok   " : "WRONG"} ${(r.got + (r.gotCite ? ":" + r.gotCite : ":" + r.owner)).padEnd(34)} ${r.q}`));
  console.log(`${name}: ${rows.length} questions, ${n("answer")} answered with right citation, ${n("route")} routed, ${n("noanswer")} correctly not answered, ${wrong.length} wrong (${cw} confident wrong answers)`);
  wrong.forEach(r => console.log(`  WRONG  ${r.q}  expected ${r.expect}${r.cite ? ":" + r.cite : ""}  got ${r.got}${r.gotCite ? ":" + r.gotCite : ""}`));
  return wrong.length;
}
const bad = report("main", R.main) + report("holdout", R.holdout) + report("dropped-doc", R.local);
process.exit(bad ? 1 : 0);
