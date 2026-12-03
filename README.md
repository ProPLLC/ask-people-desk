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
node tests/eval.js -v      # main set, held-out set, dropped-document checks; exits 1 on any wrong answer
```
The same cases live in `js/evalset.js` and run in the page from "Run the question check".
Results at commit time:
- Main 48/48: 18 answered with the right citation, 13 routed, 17 correctly not answered, 0 wrong.
  Includes 3 questions from other countries (all route to People Ops) and 3 new-hire questions
  (all land as doc gaps, since the public pages say nothing about onboarding).
- Held out 16/16 (written after tuning stopped): 7 answered, 5 routed, 4 correctly not answered.
  The earlier miss, "Will the company pay for me to go to a conference?", is now a partial answer
  citing "Conference attendance and speaking support" and saying the docs give no amount or steps.
- Dropped documents 3/3.
- 0 wrong confident answers in any set.

## What is real
- Retrieval (BM25 over concepts, small HR synonym map), coverage threshold, and the answer / partial /
  route / gap decision. Runs in the browser, no model, no network.
- "Partial" answers: says when the docs confirm something exists but give no amount, or when the match is
  only through a broader word ("therapy" to "Mental health support").
- Routing rules: 15 readable lines, editable in the page, first match wins. `person` mode never answers
  and keeps the question private; `route` always hands off but shows the question (used for
  country-specific questions the US-focused docs can't settle); `docs` answers when the docs prove it.
- Sensitive routes keep only category, owner and time in the session ledger. The Slack draft asks for a
  private conversation and does not repeat the question.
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
- PDF upload is not supported (would need a PDF library); export to text or Markdown first.

## QC
`qc/01..08` screenshots: desktop dark hero, routed card with webhook JSON, "where the line is" with the
question check, voice section, phone light hero, phone dark ledger, Docs section, rules table. Checked in a real browser: every sample, typed
questions, all three tabs, clear, CSV, copy, rules error and apply and reset, a custom rule taking effect,
file drop, paste, public pages off and on, voice via mock (key and token), refused key, forget key,
theme toggle, minutes-saved input, question check (48/48, 16/16, 3/3 in the browser), no horizontal
scroll at 390 px, console clean.
