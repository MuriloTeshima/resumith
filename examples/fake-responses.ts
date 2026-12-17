/**
 * Fixed responses for examples/resume-en.md and examples/job-en.md.
 * The draft contains deliberate fabrications, which the fact checks must stop.
 */
const gen = (text: string, ...sources: string[]) => ({ text, sources });
const ok = (path: string) => ({ path, verdict: "supported", reason: "" });

export const fakeResponses = {
  extract: [{
    language: "en",
    basics: { name: "Dana Whitlock", headline: "Backend Developer", email: "dana.whitlock@example.com", phone: "+1 555 0142", location: "Portland, OR", links: ["https://example.com/dana"] },
    summary: "Backend developer focused on payment systems and internal tools.",
    experience: [
      { employer: "Northfold Payments", title: "Backend Developer", location: "Portland, OR", start: "March 2021", end: "Present", bullets: [
        "Built REST APIs in Node.js and TypeScript for merchant onboarding",
        "Helped the platform team move 12 services to Docker",
        "Reduced average settlement report time from 40 minutes to 6 minutes by rewriting PostgreSQL queries",
        "On call for the payments service one week per month",
      ] },
      { employer: "Alder & Finch Software", title: "Junior Developer", location: "Salem, OR", start: "June 2018", end: "February 2021", bullets: [
        "Maintained a Python inventory application used by 30 stores",
        "Wrote automated tests that raised coverage from 35% to 70%",
        "Answered support tickets escalated by the customer team",
      ] },
    ],
    projects: [],
    education: [{ institution: "Cascade Valley College", degree: "BSc", field: "Computer Science", start: "2014", end: "2018", details: [] }],
    skills: [
      { name: "Languages", skills: ["TypeScript", "Python", "SQL"] },
      { name: "Tools", skills: ["Node.js", "PostgreSQL", "Docker", "Git", "Redis"] },
    ],
    certifications: [],
    languages: [],
    custom: [{ title: "Volunteering", bullets: ["Teaches a monthly beginner programming class at the public library"] }],
  }],
  analyze: [{
    language: "en", company: "Larkspur Health", title: "Senior Backend Engineer",
    requirements: [
      { text: "Strong TypeScript and Node.js", quote: "Strong TypeScript and Node.js", importance: "required" },
      { text: "PostgreSQL tuning", quote: "Experience tuning PostgreSQL", importance: "required" },
      { text: "Kubernetes in production", quote: "Production experience with Kubernetes", importance: "required" },
      { text: "Mentoring", quote: "Experience mentoring other engineers", importance: "preferred" },
    ],
    keywords: [
      { term: "TypeScript", kind: "tool" }, { term: "Node.js", kind: "tool" }, { term: "PostgreSQL", kind: "tool" },
      { term: "Kubernetes", kind: "tool" }, { term: "Redis", kind: "tool" }, { term: "on-call", kind: "concept" },
    ],
  }],
  match: [{ matches: [
    { requirement: 0, status: "supported", sources: ["exp1.b1"], question: "" },
    { requirement: 1, status: "supported", sources: ["exp1.b3"], question: "" },
    { requirement: 2, status: "missing", sources: [], question: "The job asks for Kubernetes. Have you used it? Where, and for what?" },
    { requirement: 3, status: "partial", sources: ["custom1"], question: "Have you mentored other engineers at work?" },
  ] }],
  tailor: [{
    headline: gen("Backend Developer", "headline"),
    summary: [
      gen("Backend developer focused on payment systems and internal tools.", "summary"),
      gen("Brings 8 years of backend experience.", "exp1", "exp2"),
    ],
    experience: [
      { entryId: "exp1", bullets: [
        gen("Rewrote PostgreSQL queries to cut average settlement report time from 40 minutes to 6 minutes", "exp1.b3"),
        gen("Built TypeScript and Node.js REST APIs for merchant onboarding", "exp1.b1"),
        gen("Led the move of 12 services to Docker", "exp1.b2"),
        gen("Ran production services on Kubernetes while on call", "exp1.b4"),
      ] },
      { entryId: "exp2", bullets: [
        gen("Raised automated test coverage from 35% to 90%", "exp2.b2"),
        gen("Maintained a Python inventory application used by 30 stores", "exp2.b1"),
      ] },
    ],
    projects: [],
    skills: [{ name: "Backend", skills: [
      gen("TypeScript", "sg1.s1"), gen("Node.js", "sg2.s1"), gen("PostgreSQL", "sg2.s2"),
      gen("Docker", "sg2.s3"), gen("Redis", "sg2.s5"), gen("Kubernetes", "sg2.s3"),
    ] }],
  }],
  review: [
    { verdicts: [
      ok("headline"), ok("summary.0"), ok("exp1.0"), ok("exp1.1"), ok("exp2.1"),
      { path: "exp1.2", verdict: "overstated", reason: "The source says the candidate helped, not led." },
    ] },
    { verdicts: [ok("exp1.2"), ok("exp2.0")] },
  ],
  repair: [{ items: [
    gen2("summary.1", "Has 8 years of experience in backend work.", "exp1"),
    gen2("exp1.2", "Helped the platform team move 12 services to Docker", "exp1.b2"),
    gen2("exp1.3", "Supported Kubernetes services on call", "exp1.b4"),
    gen2("exp2.0", "Wrote automated tests that raised coverage from 35% to 70%", "exp2.b2"),
    gen2("skills.0.5", "Kubernetes", "sg2.s3"),
  ] }],
};

function gen2(path: string, text: string, ...sources: string[]) {
  return { path, text, sources };
}
