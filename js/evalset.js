/* Question checks shared by the page ("Run the question check") and the Node tests.
   expect: "answer" = answered or partly answered, citing passage `cite`
           "route"  = routed to a person or owner, never answered
           "noanswer" = the docs can't answer: must not answer
   HOLDOUT was written after tuning on MAIN stopped. */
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
  ["Is there a gym reimbursement?", "noanswer"],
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
  ["When is payday?", "noanswer"],
  ["Do we get the day after Thanksgiving off?", "noanswer"],
  ["Can I work from anywhere?", "noanswer"],
  ["Can I work from Spain for three months?", "noanswer"],
  ["Who do I talk to about harassment training?", "noanswer"],
  ["I'm locked out of Okta", "noanswer"],
  ["How do I refer a friend for an open role?", "noanswer"],
  ["What laptop will I get?", "noanswer"],
  ["What's the bereavement policy?", "route"],
  ["Is there a commuter benefit?", "noanswer"],
  // international: the public docs describe US benefits, so these must route, never answer
  ["Do employees in London get a 401(k) match?", "route"],
  ["When are the public holidays in Singapore?", "route"],
  ["Is there private health insurance in the UK?", "route"],
  // new hires: nothing public covers these, so they must land as doc gaps
  ["When do I get my laptop?", "noanswer"],
  ["Who is my onboarding buddy?", "noanswer"],
  ["How do I set up Okta on my first day?", "noanswer"]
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
  var LOCAL_DOC = "# Sabbatical\nAfter four years, employees can take a four week paid sabbatical. Request it in BambooHR.\n\n# Jury duty\nJury duty is paid for up to ten days.";
  var LOCAL = [["How long is the sabbatical?", "answer", "local"], ["Is jury duty paid?", "answer", "local"], ["Is there a gym stipend?", "answer", "benefits-well"]];

  function judge(E, ix, rules, row) {
    var q = row[0], expect = row[1], cite = row[2];
    var d = E.decide(q, ix, rules), answered = d.outcome === "answered" || d.outcome === "partial";
    var ok = expect === "answer" ? answered && d.passages.some(function (p) { return cite === "local" ? !!p.p.src.local : p.p.id === cite; })
      : expect === "route" ? d.outcome === "routed" : d.outcome === "gap";
    return { q: q, expect: expect, cite: cite, got: d.outcome, gotCite: answered ? d.passages[0].p.id : null, owner: d.rule.owner,
      ok: ok, confidentWrong: !ok && answered && expect !== "answer", notes: d.notes || [] };
  }
  // Runs every set against the public pages and the default rules, ignoring anything the viewer changed.
  function runAll(E, C) {
    var rules = E.parseRules(E.DEFAULT_RULES).rules, ix = E.buildIndex(C.PASSAGES);
    var ix2 = E.buildIndex(C.PASSAGES.concat(E.chunkDocument("handbook-sample.md", LOCAL_DOC, "2026-12-02")));
    return {
      main: MAIN.map(function (r) { return judge(E, ix, rules, r); }),
      holdout: HOLDOUT.map(function (r) { return judge(E, ix, rules, r); }),
      local: LOCAL.map(function (r) { return judge(E, ix2, rules, r); })
    };
  }
  var api = { MAIN: MAIN, HOLDOUT: HOLDOUT, LOCAL: LOCAL, runAll: runAll };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AP_EVAL = api;
})(this);
