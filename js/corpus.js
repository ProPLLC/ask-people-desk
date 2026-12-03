/* Preloaded passages: text copied from Deepgram's own public pages only.
   Captured 2026-12-02. Third-party claims (Built In, Wellfound) are deliberately not loaded. */
(function (root) {
  var CAREERS = { name: "Deepgram careers page", url: "https://deepgram.com/careers", captured: "2026-12-02" };
  var POSTING = { name: "People AI Operations Specialist posting", url: "https://jobs.ashbyhq.com/Deepgram/dbf72159-6a8f-4825-ae7c-124cfda76de4", captured: "2026-12-02" };

  var P = [
    // careers page: values
    { id: "values-flexible", src: CAREERS, title: "Values: Stay flexible",
      text: "Stay flexible. Do your best work wherever you do it best. We hire great people, give them ownership, and trust them to deliver." },
    { id: "values-together", src: CAREERS, title: "Values: Build together",
      text: "Build together. We’re remote-first, not remote-only. We make room for the conversations, connections, and IRL moments that make good teams even better." },
    { id: "values-heard", src: CAREERS, title: "Values: Be heard",
      text: "Be heard. Different voices make better work. Bring your perspective, your experience, and your ideas. We want to hear them, and we’re better when we do." },
    // careers page: benefits
    { id: "benefits-well", src: CAREERS, title: "Benefits: Stay well",
      text: "Stay well. Take care of yourself first.",
      items: ["Medical, dental and vision coverage", "Annual wellness stipend", "Mental health support", "Life insurance"] },
    { id: "benefits-worklife", src: CAREERS, title: "Benefits: Work and life",
      text: "Work and life. Your time, your space.",
      items: ["Flexible PTO", "Paid company holidays", "Quarterly personal productivity stipend for tools and equipment", "One-time new-hire office upgrade stipend", "Parental leave"] },
    { id: "benefits-learning", src: CAREERS, title: "Benefits: Always learning",
      text: "Always learning. This industry moves fast. We help you keep up.",
      items: ["Annual learning & education stipend", "Conference attendance and speaking support", "Employee Resource Groups", "AI tools and enablement", "Team and company-wide offsites"] },
    { id: "benefits-money", src: CAREERS, title: "Benefits: Money matters",
      text: "Money matters. Security today, and a plan for tomorrow.",
      items: ["401(k) with company match", "Tax savings programs"] },
    { id: "culture-building", src: CAREERS, title: "How we work",
      text: "At Deepgram, we challenge each other's ideas, hand off what we've learned, and treat feedback as a gift. The best work comes from teams that don't protect their assumptions. Everyone here works AI-native. It's how we build, how we think, and how we learn." },
    { id: "safety-recruiters", src: CAREERS, title: "Candidate safety: fake recruiters",
      text: "Beware of fake Deepgram recruiters.",
      items: ["Confirm the role appears on Deepgram's official careers portal.", "Be wary of early requests for banking details, passwords, login codes, or other sensitive information during hiring.", "Verify the recruiter with Deepgram if anything feels off.", "Report recruitment fraud"] },
    // job posting
    { id: "principles", src: POSTING, title: "Operating Principles",
      text: "Deepgram is a research company that productizes as fast as possible. Four Operating Principles shape how we think, decide, and work together:",
      items: ["Compress before you communicate. You think it through first, then lead with the bottom line.", "Resist entropy. You question what already exists before adding more process or tools.", "Solve the category. You fix recurring problems at the source, not one case at a time.", "Work at the frontier. You go after problems no one has solved yet."] },
    { id: "ai-first", src: POSTING, title: "AI-first by default",
      text: "We build AI that millions of people talk to, and we run the company the same way. AI is how we centralize work here, and is core to how we operate. That means more than using the tools. We expect you to:",
      items: ["Build, not just use. Design your own workflows and agents, and use AI to remove whole categories of work instead of doing the same work faster.", "Own the output. AI can speed up the work. It doesn’t make anyone less accountable for it. You understand, verify, and stand behind everything you share, including what an agent produces for you.", "Spend the time you get back at the frontier. The capacity AI creates goes toward problems no one has solved yet.", "Keep pace. Models and tools change every month, and so will your work. You adopt what’s new quickly and drop what no longer earns its place."] },
    { id: "ai-judged", src: POSTING, title: "How AI use is judged",
      text: "We judge AI by what it helps you deliver and whether you stand behind the result, not by how often you use it." },
    { id: "recruiter-email", src: POSTING, title: "Recruiter impersonation notice",
      text: "We're aware of individuals impersonating Deepgram recruiters. All legitimate Deepgram recruiting communication comes from an @deepgram.com email address." },
    { id: "company", src: POSTING, title: "Company overview",
      text: "More than 5,000 organizations run conversational voice AI on Deepgram in production. The Deepgram Voice Agent Platform brings together speech-to-text, text-to-speech and speech-to-speech, with voice-native foundation models available through cloud APIs or self-hosted and on-premises deployments. More than 650,000 developers have used Deepgram to process more than 200,000 years of audio." }
  ];

  var api = { PASSAGES: P, SOURCES: [CAREERS, POSTING] };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AP_CORPUS = api;
})(this);
