import type { DetailLink } from "./DetailLinkRow";

export type ProjectMedal = { place: 1 | 2; event: string };

export function describeProjectMedal({ place, event }: ProjectMedal) {
  return `${place === 1 ? "1st" : "2nd"} place overall · ${event}`;
}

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
  links?: readonly DetailLink[];
  medal?: ProjectMedal;
  whyItMattered: string;
  position: [number, number, number];
  rotation: number;
  color: string;
};

const PORTFOLIO_ORIGIN = "https://bengoulet.com";

export const PROJECT_NOTES: ProjectNote[] = [
  {
    id: "cloudify",
    title: "Cloudify",
    detail: "University of North Carolina HackNC, Chapel Hill, NC",
    resumeDate: "November 2021",
    medal: { place: 1, event: "HackNC 2021" },
    links: [
      { kind: "devpost", href: "https://devpost.com/software/cloudify", label: "Cloudify on Devpost" },
      { kind: "github", href: "https://github.com/bwgoulet/cloudify", label: "Cloudify on GitHub" },
    ],
    bullets: [
      "Created Cloudify, a user-friendly application developed to simplify local file sharing by enabling users to quickly upload files and generate shareable links locally.",
      "Acquired valuable skills in Electron, refined React expertise, and mastered working under a tight deadline, significantly contributing to personal and team growth.",
      "Won Overall 1st place for HackNC 2021",
    ],
    imageSrc: "/projects/cloudify.png",
    detailImageSrc: "/projects/cloudify_gui.png",
    detailImageSize: [906, 470],
    whyItMattered: `One of my first projects, and the place where I first fell in love with entrepreneurship and software development. This was during my first semester of undergrad, and I had recently learned React independently to prepare for building this. It took the team and I nearly the full 24 hours to finish. We kept having issues with Electron that kept us from completing the project. But we finished... and then we won. As a wide-eyed freshman, winning a competitive hackathon full of so much talent and skill was a surreal experience. I will never forget receiving the announcement in the elevator with the team - ggs only!`,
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
    whyItMattered: `I nearly excluded this project, but it changed my life and undergrad experience enough that it needed at least an inclusion. Early in my 2nd semester of undergrad, a friend of mine showed me this bot he was using to buy NFTs quickly after release. This was a big deal because many of these releases were first come, first serve, with several captchas and gates to prevent botting. This would cause the price of the NFTs to skyrocket right after release, then plummet each day after. You can think of the old NFT market price graph like a Dunning-Kruger curve or the drop on a roller coaster. At the time, he had only been using the bot for a couple turns - so I was immediately excited about contributing and increasing the use of this powerful tool. I ended up getting into Cardano, updating the GUI for the software, and bot > upselling as many NFTs as we could. The NFT bubble popped shortly after, and we were only able to profit on this for a few months. But the profits we did make allowed me to pay off my sophomore year of undergrad, all thanks to an exploitation of the post-covid market boom.`,
    position: [-0.12, 1.93, 0.19],
    rotation: -0.04,
    color: "#efe3b4",
  },
  {
    id: "brevity",
    title: "Brevity",
    detail: "University of North Carolina HackNC, Chapel Hill, NC",
    resumeDate: "November 2022",
    medal: { place: 2, event: "HackNC 2022" },
    links: [
      { kind: "devpost", href: "https://devpost.com/software/brevity-sh05n6", label: "Brevity on Devpost" },
      { kind: "github", href: "https://github.com/noahsmiths/brevity", label: "Brevity on GitHub" },
    ],
    bullets: [
      "Created an email prioritization system that assesses urgency sentiment via the GPT-3 API, complemented by succinct summaries to streamline inbox navigation",
      "Addressed challenges such as the inadequacy of Google’s Sentiment Analysis API and the complexities of querying GPT-3 before ChatGPT, leading to a pivot to GPT-3 for improved accuracy in email urgency rating.",
      "Led the integration of a diverse tech stack including React, Tailwind CSS, JavaScript, and the GPT-3 API, following a comprehensive design and development process from storyboarding to deployment",
      "Awarded 2nd place overall at HackNC 2022.",
    ],
    imageSrc: "/projects/brevity.png",
    detailImageSrc: "/projects/brevitydetails2.png",
    detailImageSize: [1001, 594],
    whyItMattered: `After the previous year's hackathon, the team and I wanted to secure the fabled twopeat and win a second year in a row. However, we knew that we would need a novel solution to a real problem to achieve that. At the time, AI was just barely entering the mainstream, and we thought it would be cool to play around with it for HackNC. This was only a few weeks before the release of Chat-GPT, and we decided to use GPT-3 because of issues with Google's Sentiment Analysis (some things never change). I remember how cool we thought GPT-3 was and what Brevity was capable of. And admittedly, it was for the time! But writing this today, it's clear that this was only the beginning. Even though we got 2nd, this was my favorite hackathon I competed in - our first glimpse into the future and the world to come.`,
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
    whyItMattered: `Smash has been such a large part of my life, and my time running tournaments and supporting our scene has been a highlight of my personal work. While not a 'technical' project like the others on here, I consider my work for UNC smash and the broader scene to be some of the most personally important work I've done. Leading a club, running tournaments, and competing all at once can be exhausting. But it is also incredibly rewarding! I've had the opportunity to become a better leader, competitor, and friend through my years in the scene. There is no greater joy for me than bringing people together to play the game I love!`,
    position: [-0.64, 1.56, 0.19],
    rotation: -0.09,
    color: "#f0dca3",
  },
  {
    id: "portfolio",
    title: "Portfolio",
    detail: "Durham, NC",
    resumeDate: "March 2026 - Present",
    links: [
      { kind: "website", href: `${PORTFOLIO_ORIGIN}/`, label: "Visit the Portfolio website" },
      { kind: "github", href: "https://github.com/bwgoulet/portfolio", label: "Portfolio on GitHub" },
    ],
    bullets: [
      "Designed and built an interactive 3D portfolio where visitors explore an island to discover my projects, work experience, and personal interests.",
      "Created thematic animations around objects visitors can pick up and use, including a project board to showcase my additional work, an experience section to highlight my skills and professional endeavors, and a dedicated gallery for highlighting the personal aspects of my life.",
    ],
    imageSrc: "/projects/chasing-50.png",
    detailImageSrc: "/projects/portfolio.png",
    detailImageSize: [1919, 921],
    liveUrl: PORTFOLIO_ORIGIN,
    whyItMattered: `This portfolio is a testament to the work I've done and the dynamic paths I've taken, a space I've curated to represent my career and life for those I meet on the trail. It is a living, breathing reflection of who I am and where I intend to be. If you're here reading this, I hope that this portfolio has captured your attention - there are few things more valuable than that in our modern world. Creating this software and art has been a cathartic and reflective experience for me, and hopefully a new opportunity for you. Explore the island and find out if I'd be a good fit for your project and mission; let's build something remarkable together.`,
    position: [-0.14, 1.55, 0.19],
    rotation: 0.07,
    color: "#f7e5b8",
  },
  {
    id: "poker-tracker",
    title: "Poker Tracker",
    detail: "Durham, NC",
    resumeDate: "July 2026 - Present",
    links: [
      { kind: "website", href: "https://poker-stats-self.vercel.app/", label: "Visit the Poker Tracker website" },
      { kind: "github", href: "https://github.com/bwgoulet/poker-stats", label: "Poker Tracker on GitHub" },
    ],
    bullets: [
      "Built a full-stack poker analytics dashboard using Next.js, React, TypeScript, Tailwind CSS, Recharts, Zod, and SheetJS, transforming multi-season Excel workbooks into interactive player, game, and league statistics.",
      "Engineered an automated ETL pipeline that discovers new season files, parses and normalizes spreadsheet data, resolves player aliases, validates records, and reports financial reconciliation issues without modifying the source workbooks.",
      "Developed an analytics engine for ROI, profitability, win rate, volatility, streaks, attendance, and player rankings, plus a percentile-based model that classifies playing styles with sample-size confidence thresholds.",
      "Created responsive, shareable dashboards with URL-based filters, interactive charts, head-to-head player comparisons, accessible data tables, and automated Vitest/TypeScript quality checks."
    ],
    imageSrc: "/projects/pokertracker.png",
    detailImageSrc: "/projects/uncpoker.png",
    detailImageSize: [1920, 919],
    whyItMattered: `This is the last personal project that I've "finished" and can share on the portfolio... for now! For the last year and a half, I've been playing low stakes low-stakes cash games regularly as a hobby and side hustle. I also play in a home game we run in Chapel Hill, which is the subject of this project. We're all into poker and stats, so we've been recording each night since the home games started. Earlier this summer when I was grinding poker and work at The Nexus, I was inspired to build out an actual, deployed site our home league could reference instead of littered excel sheets. If you're familiar with online poker or live games, these tools are extremely helpful for managing bankroll and reviewing sessions. This was why I created the 'Poker Tracker' (riveting name right now), a smarter stats tracker that allows us to upload and review home games through the browser. Now, it's grown to become something much larger. It has all kinds of stats, player insights, etc. A facelift and more dedicated support for home leagues is on the horizon!`,
    position: [0.4, 1.55, 0.19],
    rotation: -0.02,
    color: "#f3dfaa",
  },
];

export const PROJECT_NOTE_RECORD = Object.fromEntries(
  PROJECT_NOTES.map((note) => [note.id, note])
);
