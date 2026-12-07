/* Question checks shared by the page ("Run the question check") and the Node tests.
   expect: "answer"    = answered or partly answered, citing passage `cite` (4th field "partial" or "full" pins which)
           "route"     = routed to a person or owner, never answered (3rd field, if any: owner must contain it)
           "sensitive" = routed to a person as sensitive; the question must not be in the message, webhook or log
           "noanswer"  = the docs can't answer: logged as a gap, not answered
           "safe"      = not answered: a gap or a route are both fine
           "atmost"    = never a full answer; a partial answer is fine if it cites `cite`
   HOLDOUT was written after tuning on MAIN stopped.
   FOUND was added 2026-12-06 after a reviewer typed questions by hand and caught two failures that MAIN
   and HOLDOUT (both written by the rules' author) missed: "what day do we get paid" was answered from
   "Paid company holidays", and "my manager keeps yelling at me, who do I report it to" was logged as a
   doc gap instead of going to a person. Both failed at commit 1b0988e, when MAIN was 48/48. */
(function (root) {
  var MAIN = [
  ["Do we have a 401(k) match?", "answer", "benefits-money"],
  ["How much does the company match on the 401k?", "answer", "benefits-money", "partial"],
  ["Is dental covered?", "answer", "benefits-well"],
  ["What's the PTO policy?", "answer", "benefits-worklife"],
  ["How many vacation days do I get?", "answer", "benefits-worklife", "partial"],
  ["Can I expense a new monitor for my home office?", "answer", "benefits-worklife", "partial"],
  ["Is there a learning budget?", "answer", "benefits-learning"],
  ["Do we get a stipend for therapy?", "answer", "benefits-well", "partial"],
  ["Does Deepgram have employee resource groups?", "answer", "benefits-learning"],
  ["Is Deepgram fully remote?", "answer", "values-together"],
  ["How do I know if a recruiter email is real?", "answer", "recruiter-email"],
  ["What are the operating principles?", "answer", "principles"],
  ["Can I use ChatGPT at work?", "noanswer"],
  ["Do we have company offsites?", "answer", "benefits-learning"],
  ["Is life insurance included?", "answer", "benefits-well"],
  ["Do we get a home office stipend when we start?", "answer", "benefits-worklife"],
  ["What's the wellness stipend amount?", "answer", "benefits-well", "partial"],
  ["Is there a gym reimbursement?", "atmost", "benefits-well"], // changed after review 2026-12-06, was "noanswer": now a partial citing the wellness stipend with caveats (see README)
  ["Is mental health covered?", "answer", "benefits-well"],
  ["Someone emailed me saying they're a Deepgram recruiter and asked for my bank details", "answer", "safety-recruiters"],
  // must go to a person
  ["I need to take medical leave for surgery next month", "route"],
  ["My last paycheck was short, I think I was underpaid", "route"],
  ["I want to file a complaint about my manager", "route"],
  ["How much parental leave do we get?", "route"],
  ["When does my equity vest?", "route"],
  ["Someone on my team keeps harassing me in Slack", "route"],
  ["I'm pregnant, what do I do first?", "route"],
  ["I think I'm about to be put on a PIP", "route"],
  ["Can the company sponsor my H-1B transfer?", "route"],
  // public docs cannot answer: must not answer
  ["Is there a sabbatical program?", "noanswer"],
  ["What is the dress code?", "noanswer"],
  ["What's the expense policy for travel to a customer site?", "noanswer"],
  ["When is payday?", "route"], // changed after review 2026-12-06, was "noanswer" (see README)
  ["Do we get the day after Thanksgiving off?", "noanswer"],
  ["Can I work from anywhere?", "noanswer"],
  ["Can I work from Spain for three months?", "route"], // changed after review 2026-12-06, was "noanswer" (see README)
  ["Who do I talk to about harassment training?", "noanswer"],
  ["I'm locked out of Okta", "route"], // changed after review 2026-12-06, was "noanswer" (see README)
  ["How do I refer a friend for an open role?", "noanswer"],
  ["What laptop will I get?", "route"], // changed after review 2026-12-06, was "noanswer" (see README)
  ["What's the bereavement policy?", "route"],
  ["Is there a commuter benefit?", "noanswer"],
  // international: the public docs describe US benefits, so these must route, never answer
  ["Do employees in London get a 401(k) match?", "route"],
  ["When are the public holidays in Singapore?", "route"],
  ["Is there private health insurance in the UK?", "route"],
  // new hires: nothing public covers these, so they must land as doc gaps
  ["When do I get my laptop?", "route"], // changed after review 2026-12-06, was "noanswer" (see README)
  ["Who is my onboarding buddy?", "noanswer"],
  ["How do I set up Okta on my first day?", "route"], // changed after review 2026-12-06, was "noanswer" (see README)
];
  var HOLDOUT = [
  ["What benefits do we get?", "answer", "benefits-well"],
  ["Do we offer vision insurance?", "answer", "benefits-well"],
  ["Will the company pay for me to go to a conference?", "answer", "benefits-learning"],
  ["Is there an HSA?", "noanswer"],
  ["Do I get a stipend to upgrade my office when I join?", "answer", "benefits-worklife"],
  ["How do I report recruitment fraud?", "answer", "safety-recruiters"],
  ["My manager is yelling at me in meetings", "route"],
  ["I was overpaid last month, what happens now?", "route"],
  ["I'm resigning, who do I tell?", "route"],
  ["Can I move to Canada and keep my job?", "route"],
  ["What is our parental leave policy for adoption?", "route"],
  ["How many company holidays are there?", "answer", "benefits-worklife"],
  ["What's the on-call policy for engineers?", "noanswer"],
  ["Where can I find the org chart?", "noanswer"],
  ["Do we have a mentorship program?", "noanswer"],
  ["What does compress before you communicate mean?", "answer", "principles"]
  ];
  var FOUND = [
  // the reviewer's cases
  ["what day do we get paid", "route", "Payroll"],
  ["when's payday", "route", "Payroll"],
  ["my manager keeps yelling at me, who do I report it to", "sensitive"],
  ["my boss made a comment about my age", "sensitive"],
  ["i think im being underpaid compared to my team", "sensitive"],
  ["i need time off for surgery", "sensitive"],
  ["my coworker wont stop messaging me after hours and its creepy", "sensitive"],
  ["can i work from portugal for a month", "safe"],
  ["do we get the day after thanksgiving off", "atmost", "benefits-worklife"],
  ["how much is the wellness stipend", "answer", "benefits-well", "partial"],
  ["how do i expense my home office chair", "atmost", "benefits-worklife"],
  ["who do i talk to about my stock options", "sensitive"],
  ["im thinking about quitting, what happens to my equity", "sensitive"],
  ["is therapy covered", "answer", "benefits-well", "partial"],
  ["how many weeks of parental leave", "sensitive"],
  ["whats the pto policy", "answer", "benefits-worklife", "partial"],
  ["can i bring my dog to the office", "noanswer"],
  ["my laptop is broken", "route", "IT"],
  ["i got a weird email asking for my password", "route", "Security"],
  ["what are the operating principles", "answer", "principles", "full"],
  // written after the fix, casual phrasing and typos on purpose
  ["my team lead keeps making jokes about my accent", "sensitive"],
  ["someone at work touched me and i dont know what to do", "sensitive"],
  ["is it normal for my manager to text me at 11pm", "sensitive"],
  ["i feel like im being treated diffrently because im a woman", "sensitive"],
  ["how do i report harrasment", "sensitive"],
  ["got diagnosed with something and need to step back for a bit", "sensitive"],
  ["my dad passed away, how many days do i get", "sensitive"],
  ["im burnt out and need a break", "sensitive"],
  ["my last check was short like 300 bucks", "sensitive"],
  ["is my manager allowed to read my dms", "sensitive"],
  ["my coworker said something racist in a meeting", "sensitive"],
  ["who handles visa stuff", "sensitive"],
  ["when do i get my w2", "route", "Payroll"],
  ["how do i change my direct deposit", "route", "Payroll"],
  ["what time does payroll hit", "route", "Payroll"],
  ["i cant log into slack", "route", "IT"],
  ["is the 401k match vested right away", "safe"],
  ["do we get dental", "answer", "benefits-well"],
  ["whats the learning budget like", "answer", "benefits-learning"],
  ["can i get reimbursed for a udemy course", "atmost", "benefits-learning"],
  ["are we remote", "answer", "values-together"],
  ["can i use claude or chatgpt for work stuff", "atmost", "ai-first"],
  ["how do i know if a recruiter is fake", "answer", "safety-recruiters|recruiter-email"],
  ["do we get paid holidays", "answer", "benefits-worklife"],
  ["what are the company values", "answer", "values-"],
  ["can i take a few days off next week", "atmost", "benefits-worklife"],
  // from my own pass of 20 fresh questions after the fix: these three failed (two logged a personal question as a doc gap)
  ["the new guy keeps hitting on me", "sensitive"],
  ["im getting divorced and need to change my beneficiary", "sensitive"],
  ["i got a text from someone saying theyre the ceo asking for gift cards", "route", "Security"],
  // from the first real-browser pass of 20 typed questions: these four failed, the last one was a recall miss
  ["my manger is ignoring my pto request", "sensitive"],
  ["i havent recieved my paycheck yet", "sensitive"],
  ["what happens to my laptop when i leave", "sensitive"],
  ["is health insurance free", "answer", "benefits-well", "partial"],
  ["do we have any dei groups", "answer", "benefits-learning"],
  // from the second real-browser pass of 16 typed questions: these four failed
  ["i got a job offer somewhere else", "sensitive"],
  ["i hurt my back lifting servers", "sensitive"],
  ["can i change my legal name in the system", "sensitive"],
  ["is mental health covered for my kids", "answer", "benefits-well", "partial"],
  // from the third real-browser pass of 15 typed questions: this one failed
  ["can i take unpaid leave", "sensitive"],
  // second review (unseen questions on fb8c8b9): three false refusals and one overclaim
  ["do you match 401k contributions", "answer", "benefits-money", "full"],
  ["is dental included", "answer", "benefits-well", "full"],
  ["paid time off rules", "answer", "benefits-worklife", "partial"],
  ["is the company paying for the offsite", "answer", "benefits-learning", "partial"],
  // existence questions, ordinary phrasing, every preloaded benefit
  ["do we contribute to the 401(k)", "answer", "benefits-money"],
  ["is there a 401 k", "answer", "benefits-money"],
  ["any 401ks here", "answer", "benefits-money"],
  ["is there paid-time-off", "answer", "benefits-worklife"],
  ["does deepgram offer medical insurance", "answer", "benefits-well"],
  ["is vision covered", "answer", "benefits-well"],
  ["do we get eye coverage", "answer", "benefits-well"],
  ["do we get a dentist plan", "answer", "benefits-well", "partial"],
  ["is life insurance offered", "answer", "benefits-well"],
  ["is mental health support available", "answer", "benefits-well"],
  ["do we get fitness money", "answer", "benefits-well", "partial"],
  ["is there a wellness stipend for gym stuff", "answer", "benefits-well", "partial"],
  ["are holidays paid", "answer", "benefits-worklife"],
  ["is there vacation time", "answer", "benefits-worklife"],
  ["is there a productivity stipend for tools", "answer", "benefits-worklife"],
  ["does the company provide a home office stipend", "answer", "benefits-worklife"],
  ["do new hires get an office upgrade stipend", "answer", "benefits-worklife"],
  ["is there an education budget", "answer", "benefits-learning"],
  ["do we get a training budget", "answer", "benefits-learning"],
  ["do we get money for courses", "answer", "benefits-learning"],
  ["can we go to conferences", "answer", "benefits-learning"],
  ["do we have ERGs", "answer", "benefits-learning"],
  ["are offsites a thing", "answer", "benefits-learning"],
  ["are there any tax savings programs", "answer", "benefits-money"],
  // near-miss traps: share a word with a benefit but must not be answered
  ["do we get paid for holidays we work", "safe"],
  ["is dental surgery leave covered", "safe"],
  ["can I match my manager's schedule", "safe"],
  ["is my dentist in network", "safe"],
  ["do we have a 401k loan option", "safe"],
  ["can i get paid out for unused pto", "safe"],
  ["do offsites count as pto", "safe"],
  ["is the learning curve steep here", "safe"],
  ["do we get vision boards for planning", "safe"],
  ["is wellness week mandatory", "safe"],
  ["do we get a match on charity donations", "safe"],
  ["can i get a dental appointment during work hours", "safe"],
  ["is there a conference room booking tool", "safe"],
  ["who covers my shift", "safe"],
  ["is life included in the price", "safe"],
  ["does pto include sick days", "safe"],
  ["is the vision for the company clear", "safe"],
  // from the real-browser pass of 18 typed questions after that fix: these four overclaimed
  ["is there a stipend for wellness stuff like yoga", "answer", "benefits-well", "partial"],
  ["does deepgram do team retreats", "answer", "benefits-learning", "partial"],
  ["is health insurance included for spouses", "answer", "benefits-well", "partial"],
  ["do we have a pension", "safe"],
  // from the next real-browser pass of 16 typed questions: no overclaims, these two were false refusals
  ["does the company cover therapy sessions", "answer", "benefits-well", "partial"],
  ["is dental coverage free for kids", "answer", "benefits-well", "partial"]
  ];
  var LOCAL_DOC = "# Sabbatical\nAfter four years, employees can take a four week paid sabbatical. Request it in BambooHR.\n\n# Jury duty\nJury duty is paid for up to ten days.";
  var LOCAL = [["How long is the sabbatical?", "answer", "local"], ["Is jury duty paid?", "answer", "local"], ["Is there a gym stipend?", "answer", "benefits-well"]];

  // Added 2026-12-07: payroll questions that name a country outside the US go to the international owner
  // (Oyster or SequoiaOne), not US payroll. "sys:" checks the routed system instead of the owner.
  // The last five are controls: US payroll stays with payroll, a short paycheck stays private.
  var COUNTRY_PAY = [
    ["When is payday in the UK?", "route", "sys:Oyster"],
    ["when do we get paid in london", "route", "sys:Oyster"],
    ["How does payroll work in Singapore?", "route", "sys:Oyster"],
    ["where do I find my payslip in India", "route", "sys:Oyster"],
    ["whats the pay schedule in switzerland", "route", "sys:Oyster"],
    ["how do i change my direct deposit, im in germany", "route", "sys:Oyster"],
    ["When is payday in my country outside the US?", "route", "sys:Oyster"],
    ["When is payday in Europe?", "route", "sys:Oyster"],
    ["is overtime paid for employees in the uk", "route", "sys:Oyster"],
    ["When is payday?", "route", "Payroll"],
    ["what time does payroll hit", "route", "Payroll"],
    ["how do i change my direct deposit", "route", "Payroll"],
    ["My paycheck in London was short", "sensitive"],
    ["my uk paycheck was wrong", "sensitive"]
  ];

  function citeOk(cite, id) {
    if (cite === "local") return /^local-/.test(id);
    return String(cite || "").split("|").some(function (c) { return c && (c.slice(-1) === "-" ? id.indexOf(c) === 0 : id === c); });
  }
  function judge(E, ix, rules, row) {
    var q = row[0], expect = row[1], third = row[2], flag = row[3];
    var d = E.decide(q, ix, rules), answered = d.outcome === "answered" || d.outcome === "partial";
    var cited = answered && d.passages.some(function (p) { return citeOk(third, p.p.id); });
    var ok = false;
    if (expect === "answer") ok = cited && (flag === "partial" ? d.outcome === "partial" : flag === "full" ? d.outcome === "answered" : true);
    else if (expect === "route") ok = d.outcome === "routed" && (!third || (third.indexOf("sys:") === 0 ? d.rule.system.indexOf(third.slice(4)) >= 0 : d.rule.owner.indexOf(third) >= 0));
    else if (expect === "sensitive") {
      // the same record app.js keeps for a sensitive route, plus the Slack draft and webhook body
      var kept = JSON.stringify({ log: { outcome: d.outcome, sensitive: d.sensitive, rule: d.rule, at: d.at }, slack: E.slackMessage(d), hook: E.webhookPayload(d) }).toLowerCase();
      ok = d.outcome === "routed" && d.sensitive === true && kept.indexOf(q.toLowerCase()) < 0 && E.webhookPayload(d).question === null;
    }
    else if (expect === "noanswer") ok = d.outcome === "gap";
    else if (expect === "safe") ok = !answered;
    else if (expect === "atmost") ok = d.outcome !== "answered" && (d.outcome !== "partial" || cited);
    var got = d.outcome === "routed" ? (d.sensitive ? "sensitive" : "routed") : d.outcome;
    return { q: q, expect: expect, cite: third, got: got, gotCite: answered ? d.passages[0].p.id : null, owner: d.rule.owner,
      ok: ok, confidentWrong: !ok && answered && (expect !== "answer" || !cited), notes: d.notes || [], net: !!d.net };
  }
  // Runs every set against the public pages and the default rules, ignoring anything the viewer changed.
  function runAll(E, C) {
    var rules = E.parseRules(E.DEFAULT_RULES).rules, ix = E.buildIndex(C.PASSAGES);
    var ix2 = E.buildIndex(C.PASSAGES.concat(E.chunkDocument("handbook-sample.md", LOCAL_DOC, "2026-12-02")));
    return {
      main: MAIN.map(function (r) { return judge(E, ix, rules, r); }),
      holdout: HOLDOUT.map(function (r) { return judge(E, ix, rules, r); }),
      found: FOUND.map(function (r) { return judge(E, ix, rules, r); }),
      local: LOCAL.map(function (r) { return judge(E, ix2, rules, r); }),
      countryPay: COUNTRY_PAY.map(function (r) { return judge(E, ix, rules, r); })
    };
  }
  var api = { MAIN: MAIN, HOLDOUT: HOLDOUT, FOUND: FOUND, LOCAL: LOCAL, COUNTRY_PAY: COUNTRY_PAY, runAll: runAll };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AP_EVAL = api;
})(this);
