# Ask People desk (Deepgram People Ops prototype)

A one-page question desk for Deepgram's People team. An employee asks a question. The desk answers only
when it can quote a passage, routes sensitive topics to a person every time, and logs what the docs
couldn't answer as a list of doc gaps (CSV export). Optional voice uses the viewer's own Deepgram key.

Built for: People AI Operations Specialist, https://jobs.ashbyhq.com/Deepgram/dbf72159-6a8f-4825-ae7c-124cfda76de4

## Run it
Static files, no build, no dependencies, no external requests except optional Deepgram WebSockets.

```bash
```
Then open http://localhost:8000. Any static host works too. Opening `index.html` straight from disk (file://)
was not tested.

## Tests
```bash
node tests/eval.js -v      # all four sets plus a privacy sweep; exits 1 on any wrong answer or leak
```
The same cases live in `js/evalset.js` and run in the page from "Run the question check".

### History, kept honest
- Commit 1b0988e reported main 48/48 and held-out 16/16. Both sets were written by the person who wrote
  the rules, and they missed two failures a reviewer then found by typing questions by hand:
  "what day do we get paid" was answered from "Paid company holidays" (a shared generic word), and
  "my manager keeps yelling at me, who do I report it to" fell through to the catch-all rule and was
  logged as a doc gap with the question kept, the opposite of what the page promises.
- Fixes (causes, not strings): generic words ("paid", "time", "well", "move"...) no longer count as
  evidence of a topic or move the ranking much; a benefits section's slogan line no longer counts, only
  its title and bullets; caveats follow the question's intent (when, how much or cost, how do I, what
  are the rules, family members); a fixed safety net runs before retrieval and sends anything that reads
  like a personal situation to a person with nothing kept, and it can't be edited away in the rules;
  payroll logistics route to payroll as non-sensitive, pay disputes stay sensitive; IT and security
  requests route instead of logging as doc gaps; short keywords match whole words ("quit" no longer
  matches "quite", "india" no longer matches "indiana"); phrases end at a word break ("my age" is not
  "my agenda").
- Six main-set expectations changed from "no answer" to "route" as a deliberate policy change, each
  marked in `js/evalset.js`: "When is payday?" (payroll), "Can I work from Spain for three months?"
  (country), and four IT questions (Okta lockout, Okta on day one, which laptop, when the laptop comes).
- A third set, "found in review", now holds the reviewer's 20 cases, 26 casual ones I wrote with typos,
  and 13 that failed in my own later passes (3 in a node pass of 20 fresh questions, then 4 + 4 + 1 in
  three real-browser passes of 20, 16 and 15 hand-typed questions). Each failed before its fix.

- Second review (unseen questions on fb8c8b9): safety held (12 of 12 sensitive questions routed and
  not kept), but recall had swung too conservative. "do you match 401k contributions", "is dental
  included" and "paid time off rules" were refused although the docs state them, and "is the company
  paying for the offsite" was answered fully although the docs don't say who pays. Fixes: words that
  frame a question ("included", "contributions", "rules", "available", "covered", family words) no
  longer count against coverage; 401(k) / 401 k / 401-k / 401ks and hyphenated words normalise; close
  synonyms (gym, dentist, glasses, therapy, courses, retreats) can support a partial answer while far
  ones (HSA, commuter, monitor) still can't; a "who pays" caveat; any specific thing in the question
  the passage never names ("yoga") makes the answer partial and says so; "pension" no longer maps to
  401(k); "booking" no longer stems to "book"; "IRL" no longer maps to offsites; holiday pay, overtime
  and payouts route to payroll. "Is there a gym reimbursement?" in the main set changed from
  "no answer" to "partial at most", as the reviewer asked for gym to be partial.
- Found in review grew by 51: the reviewer's 4 cases, 24 existence paraphrases across every preloaded
  benefit, 17 near-miss traps that must not be answered, and 6 from two real-browser passes (18 then
  16 hand-typed questions): 4 overclaims in the first pass, 2 false refusals in the second.

### Results at this commit
- Main 48/48: 18 answered with the right citation, 19 routed, 11 not answered or only partly.
- Held out 16/16: 7 answered, 5 routed, 4 correctly not answered.
- Found in review 110/110: 46 answered (many as partial, with the caveat), 38 routed (29 as
  sensitive with nothing kept), 26 not answered or only partly, including all 17 traps.
- Dropped documents 3/3.
- Privacy sweep: 48 sensitive routes across all sets, 0 keep the question in the log record, Slack
  draft or webhook body. 0 wrong confident answers in any set.

## What is real
- Retrieval (BM25 over concepts, small HR synonym map), coverage threshold, and the answer / partial /
  route / gap decision. Runs in the browser, no model, no network.
- "Partial" answers: says when the docs confirm something exists but give no amount, or when the match is
  only through a broader word ("therapy" to "Mental health support").
- Routing rules: 17 readable lines, editable in the page, first match wins. `person` mode never answers
  and keeps the question private; `route` always hands off but shows the question (payroll, country,
  IT, security); `docs` answers when the docs prove it.
- Safety net under the rules (fixed, in `js/engine.js`): workplace concerns, leave and health, pay
  disputes, exits, personal records, and anything about a specific manager or coworker go to a person
  even when no rule names them.
- Sensitive routes keep only category, owner and time in the session ledger. The question is not shown
  back on its card, not in the Slack draft or webhook body, and a voice question shows "Heard you"
  instead of the transcript.
- Session ledger with an estimate of People time saved: minutes per answered question is an editable
  assumption (default 5), partial answers count half, routed and unanswered count zero.
- Slack message and a webhook JSON body (for Workato or n8n) per routed or unanswered question.
- Drop .md/.txt/.html or paste text: chunked by heading, cited as "your file", read in the tab only.
- Content-Security-Policy: scripts and styles from the page itself only; `connect-src` is
  `wss://api.deepgram.com` only. No analytics, cookies or storage (theme toggle lasts one visit).
- The Docs section notes that retrieval could sit behind an existing enterprise search API such as
  Glean; the desk's own part is routing, refusal rules, private handoff and the doc-gap log.

## What is stubbed or unverified
- Voice was tested against a local mock of Deepgram's WebSocket APIs (`qc/serve.py`), not the live API,
  because no Deepgram account or key was created. The mock checked: `/v1/listen` with nova-3 linear16
  16 kHz params, `token` and `bearer` subprotocol auth, PCM audio streamed, transcript answered;
  `/v1/speak` with aura-2-thalia-en, Speak/Flush/Close messages, PCM played. A fake key against the real
  endpoint is refused and the page shows the error. First live run with a real key is still owed.
- Mic capture in QC used a synthetic audio stream (an oscillator), not a real microphone.
- Owners, systems and "ask for" fields in the rules are guesses from the posting, not Deepgram's real
  org. Slack is the delivery channel assumed; nothing is sent anywhere.
- Preloaded content is only Deepgram's careers page and this posting, captured 2026-12-02. Third-party
  benefit claims (Built In, Wellfound) are deliberately excluded.
- The minutes-saved figure is an assumption, not a measurement.
- The in-page question check always runs on the public pages and default rules, not on edited rules
  or dropped files.
- Country routing matches keywords at word start, so a few US places can trigger it ("indiana"
  starts with "india"). Countries not in the list (Spain, for one) land as doc gaps, not routes.
- The safety net is keyword and pattern based. It errs toward routing (a "sign on bonus" or "sick days"
  question goes to a person as sensitive), and a phrasing it has never seen can still slip through to
  a doc gap, which keeps the question in the gap list.
- Recall is still conservative where a question adds one unfamiliar word to a benefit ("home internet
  stipend", "do interns get pto", "holiday schedule for 2027"): those land as doc gaps rather than
  partial answers. Lowering the bar would turn traps like "401k loan option" into partial answers.
- PDF upload is not supported (would need a PDF library); export to text or Markdown first.

## QC
`qc/01..10` screenshots: desktop dark hero, a private route next to a payroll route, "where the line
is", voice section, phone light hero, phone dark ledger with private entries, Docs section, rules table,
the question check on the found-in-review rows, existence answers with and without a caveat. Checked in a real browser: every sample, typed
questions, all three tabs, clear, CSV, copy, rules error and apply and reset, a custom rule taking effect,
file drop, paste, public pages off and on, voice via mock (key and token), refused key, forget key,
theme toggle, minutes-saved input, question check (48/48, 16/16, 110/110, 3/3 in the browser), 85 hand-typed questions in no set,
voice privacy with a stubbed sensitive transcript, no horizontal
scroll at 390 px, console clean.
