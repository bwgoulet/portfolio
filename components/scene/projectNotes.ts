export type ProjectNote = {
  id: string;
  title: string;
  detail: string;
  resumeMeta?: string;
  resumeDate?: string;
  bullets?: string[];
  imageSrc: string;
  detailImageSrc?: string;
  detailImageSize?: [number, number];
  liveUrl?: string;
  sourceUrl?: string;
  whyItMattered: string;
  position: [number, number, number];
  rotation: number;
  color: string;
};

export const PROJECT_NOTES: ProjectNote[] = [
  {
    id: "cloudify",
    title: "Cloudify",
    detail: "University of North Carolina HackNC, Chapel Hill, NC",
    resumeDate: "November 2021",
    bullets: [
      "Created Cloudify, a user-friendly application developed to simplify local file sharing by enabling users to quickly upload files and generate shareable links locally.",
      "Acquired valuable skills in Electron, refined React expertise, and mastered working under a tight deadline, significantly contributing to personal and team growth.",
      "Won Overall 1st place for HackNC 2021",
    ],
    imageSrc: "/projects/cloudify.png",
    detailImageSrc: "/projects/cloudify_gui.png",
    detailImageSize: [906, 470],
    whyItMattered: `Cloudify was one of my first projects, and it’s where I first fell in love with entrepreneurship and software development. I was in my first semester at UNC and had just taught myself React to prepare for the hackathon. My team and I spent nearly the full 24 hours on it, and for a while it felt like Electron might keep us from finishing. But we finished… and then we won. As a wide-eyed freshman surrounded by so many talented, experienced builders, I couldn’t believe it. I’ll never forget receiving the announcement in the elevator with the team. GGs only!`,
    position: [-0.64, 1.96, 0.19],
    rotation: -0.15,
    color: "#f5dfa4",
  },
  {
    id: "fast-wallet",
    title: "Fast Wallet",
    detail: "Chapel Hill, NC",
    resumeDate: "January - March 2022",
    bullets: [
      "Helped develop a client-side GUI for optimization of Fast Wallet, a CNFT transaction bot for the Cardano blockchain",
      "Researched economic trends regarding the Cardano network",
      "Led a team of 14 students to generate $80,000 in net income using the FastWallet software",
    ],
    imageSrc: "/projects/fast_wallet.png",
    detailImageSrc: "/projects/fast_wallet_gui.png",
    detailImageSize: [1527, 977],
    whyItMattered: `I almost left this project out, but it changed my life and my time at UNC enough that I wanted to include it. Early in my second semester, a friend I’d worked with showed me a bot he’d been using to buy Cardano NFTs as soon as they dropped. Releases were first come, first served, and prices could spike right after a drop and fall in the days that followed. He’d only tried it on a couple of drops, and I was excited to see how far we could take it. I got into Cardano, helped update the interface, and worked with the team to buy and resell NFTs. The bubble popped a few months later (lmao), but I made enough to pay for my sophomore year. It still feels strange to say I paid for a year of college by taking advantage of a short-lived market.`,
    position: [-0.12, 1.93, 0.19],
    rotation: -0.04,
    color: "#efe3b4",
  },
  {
    id: "brevity",
    title: "Brevity",
    detail: "University of North Carolina HackNC, Chapel Hill, NC",
    resumeDate: "November 2022",
    bullets: [
      "Created an email prioritization system that assesses urgency sentiment via the GPT-3 API, complemented by succinct summaries to streamline inbox navigation",
      "Addressed challenges such as the inadequacy of Google’s Sentiment Analysis API and the complexities of querying GPT-3 before ChatGPT, leading to a pivot to GPT-3 for improved accuracy in email urgency rating.",
      "Led the integration of a diverse tech stack including React, Tailwind CSS, JavaScript, and the GPT-3 API, following a comprehensive design and development process from storyboarding to deployment",
      "Awarded 2nd place overall at HackNC 2022.",
    ],
    imageSrc: "/projects/brevity.png",
    detailImageSrc: "/projects/brevitydetails2.png",
    detailImageSize: [1001, 594],
    whyItMattered: `After winning the year before, my team and I went back to HackNC hoping to pull off a repeat. We wanted a fresh solution to a real problem, and AI was just starting to enter the mainstream. We thought it would be cool to see what we could do with it. We started with Google’s sentiment analysis tool and switched to GPT-3 when it struggled to tell us which emails were urgent. This was only a few weeks before ChatGPT came out. I remember how blown away we were by what Brevity could do at the time. We came in second, but it was my favorite hackathon. Looking back, it felt like our first glimpse of what was coming.`,
    position: [0.4, 1.91, 0.19],
    rotation: 0.1,
    color: "#f8e6ad",
  },
  {
    id: "unc-smash",
    title: "UNC Smash",
    detail: "University of North Carolina",
    resumeDate: "January 2024 - Present",
    bullets: [
      "Directed 80+ gaming tournaments for 170+ students, managing bracket design, scheduling, and live officiating.",
      "Led a team of three officers, delegating match officiating, venue setup, and payout procurement.",
      "Developed and maintained a weekly Twitch livestream, archiving matches and building community engagement.",
      "Grew active membership by 136% (25 to 59 weekly participants) and launched the club’s first NC-wide SSBM event.",
    ],
    imageSrc: "/projects/bath_bg.jpg",
    detailImageSrc: "/projects/uncsmash.jpg",
    detailImageSize: [1500, 500],
    whyItMattered: `Smash has been a huge part of my life, and running tournaments and supporting our local scene has been one of the highlights. It’s a different kind of project from the technical work on this site, and it’s one of the most personal things I’ve done. Leading a club, running tournaments, and competing at the same time can be exhausting. It’s also incredibly rewarding! My years in the scene have made me a better leader, competitor, and friend. There’s still nothing I enjoy more than bringing people together to play the game I love.`,
    position: [-0.64, 1.56, 0.19],
    rotation: -0.09,
    color: "#f0dca3",
  },
  {
    id: "portfolio",
    title: "Portfolio",
    detail: "Durham, NC",
    resumeDate: "March 2026 - Present",
    bullets: [
      "Coming soon!"
    ],
    imageSrc: "/projects/chasing-50.png",
    detailImageSrc: "/projects/portfolio.png",
    detailImageSize: [1919, 921],
    liveUrl: "https://bengoulet.com",
    whyItMattered: "[Coming Soon!]",
    position: [-0.14, 1.55, 0.19],
    rotation: 0.07,
    color: "#f7e5b8",
  },
  {
    id: "poker-tracker",
    title: "Poker Tracker",
    detail: "Durham, NC",
    resumeDate: "July 2026 - Present",
    bullets: [
      "Built a full-stack poker analytics dashboard using Next.js, React, TypeScript, Tailwind CSS, Recharts, Zod, and SheetJS, transforming multi-season Excel workbooks into interactive player, game, and league statistics.",
      "Engineered an automated ETL pipeline that discovers new season files, parses and normalizes spreadsheet data, resolves player aliases, validates records, and reports financial reconciliation issues without modifying the source workbooks.",
      "Developed an analytics engine for ROI, profitability, win rate, volatility, streaks, attendance, and player rankings, plus a percentile-based model that classifies playing styles with sample-size confidence thresholds.",
      "Created responsive, shareable dashboards with URL-based filters, interactive charts, head-to-head player comparisons, accessible data tables, and automated Vitest/TypeScript quality checks."
    ],
    imageSrc: "/projects/pokertracker.png",
    detailImageSrc: "/projects/uncpoker.png",
    detailImageSize: [1920, 919],
    whyItMattered: `This is the latest personal project that I've grown attached to! For the last year and a half, I've played at a home game we host in Chapel Hill. We're all super into poker and stats, so we've been recording each night since the beginning. Earlier this summer, I was inspired to build out an actual, deployed site we can reference instead of littered excel sheets. This was why I created the 'UNC Poker Tracker', a smarter stats tracker using our spreadsheet data as the source of truth. Now, it's grown to become something much larger. It has all kinds of stats, player insights, etc. I'm planning on adding an actual database and support for multiple leagues next, among other changes. Nothing too crazy but it's been a blast to work on!`,
    position: [0.4, 1.55, 0.19],
    rotation: -0.02,
    color: "#f3dfaa",
  },
];

export const PROJECT_NOTE_RECORD = Object.fromEntries(
  PROJECT_NOTES.map((note) => [note.id, note])
);
