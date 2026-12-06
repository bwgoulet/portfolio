export type ExperienceEntry = {
  id: string;
  role: string;
  company: string;
  date: string;
  location: string;
  bullets: string[];
  placeholderImageSrc: string;
  detailImageSrc: string;
  whyItMattered: string;
};

export const EXPERIENCE_ENTRIES: ExperienceEntry[] = [
  {
    id: "3c-institute",
    role: "Full Stack Software Engineer",
    company: "3C Institute for Social Development",
    date: "August 2021 - August 2023",
    location: "Durham, NC",
    bullets: [
      "Designed and implemented a library of 18 interactive social animations in Godot, collaborating with developers, artists, and psychologists.",
      "Built a web-based reporting tool to display real-time statistics on company projects, user engagement, version history, release notes, and more.",
      "Tested applications in pre-production as part of the QA process, while closely communicating with developers and project leads.",
      "Utilized HTML5/CSS, JavaScript, React, PHP, Laravel, AWS, and Docker to support rapid deployment cycles.",
    ],
    placeholderImageSrc: "/experience/3cinstitute_logo.jpg",
    detailImageSrc: "/experience/3cdetails.png",
    whyItMattered: `3C was my first software engineering job, and it’s where I picked up many of the skills I still use today. My first technical project was Emotion Explorer, a library of games I helped build in Godot for kids in schools across the U.S. I got to work with developers, artists, and psychologists, and it felt like the work I was doing mattered. The following summer, I built an internal app that let our team check the health of our sites and access all our projects in one place. Once I knew the clients and projects better, I also worked in QA. I loved working at 3C, it was such a formative time in my career!`,
  },
  {
    id: "unc-cs",
    role: "Full Stack Software Engineer Intern",
    company: "UNC Department of Computer Science",
    date: "January 2024 - May 2024",
    location: "Chapel Hill, NC",
    bullets: [
      "Spearheaded the development of an innovative TA application platform to streamline the selection of Teaching Assistants in the Computer Science department.",
      "Implemented a challenging single-table inheritance mapping in SQLAlchemy to manage over 200 TA records, optimizing data organization and retrieval efficiency.",
      "Enhanced the CSXL community portal by developing new features, facilitating student engagement and experience in tech for over 2000 students.",
    ],
    placeholderImageSrc: "/experience/csxl.png",
    detailImageSrc: "/experience/csxl.png",
    whyItMattered: `I worked on the CSXL through a software engineering internship course I took as an undergrad at UNC. The CSXL was a big collaborative project that connected our computer science community with coworking spaces, events, and other ways to get involved. I was responsible for building the new teaching assistant application. It was my first time building a feature across the full stack, and I loved it. It was also one of the largest teams I’d worked on, and I still have fond memories of working alongside my friend Aziz... good times!`,
  },
  {
    id: "kinetik",
    role: "Data Science Intern",
    company: "Kinetik",
    date: "May 2024 - July 2024",
    location: "Chapel Hill, NC",
    bullets: [
      "Developed advanced statistical models to identify key signals driving go-to-market (GTM) strategies, contributing to data-driven decision-making.",
      "Partnered with an IT firm serving 86% of the Forbes Global 50 to define and track success metrics, improving overall GTM effectiveness.",
      "Leveraged Python, AWS, and SQL to ingest and process datasets of over 500,000 records, enhancing the scalability and efficiency of the GTM engine.",
    ],
    placeholderImageSrc: "/experience/kinetik_ai_logo.jpg",
    detailImageSrc: "/experience/kinetik_ai_logo.jpg",
    whyItMattered: `I found Kinetik through the folks in UNC’s Shuford entrepreneurship program. It was my first real introduction to working with large datasets, using them to help clients grow revenue, and bringing AI into my software engineering workflow. It was also around this time that I got into startup work - I liked wearing a lot of hats and working on new ideas! One of the things I found most interesting was how we could use our early models to pick out signals in the data and see what they could tell us about potential leads.`,
  },
  {
    id: "podcast-your-way",
    role: "Founding Engineer / Full-Stack Software Engineer",
    company: "Podcast Your Way",
    date: "June 2025 - March 2026",
    location: "Chapel Hill, NC",
    bullets: [
      "Architected and shipped an AI-powered learning platform for podcasters using Next.js, TypeScript, Supabase, and PostgreSQL, building the product from 0 to production and supporting 1,000+ users.",
      "Designed a graph-based curriculum and progress engine with per-user unlock and completion state, powering personalized dashboards, gated lesson flows, and scalable learner-state management.",
      "Built full-stack AI workflows for content generation and in-product assistance, including podcast title ideation, title analysis, cover art generation, lesson guidance, and script drafting.",
      "Implemented secure platform infrastructure across authentication, authorization, payments, and premium access using Supabase Auth, PostgreSQL RLS, RBAC, Stripe checkout, and webhook-driven entitlement updates.",
      "Developed community, admin, and operations tooling spanning live events, RSVP/reminder flows, content publishing, user management, and lifecycle automation for non-technical teammates.",
    ],
    placeholderImageSrc: "/experience/pyw-icon-logo.png",
    detailImageSrc: "/experience/pyw-bg.png",
    whyItMattered: `Podcast Your Way was my first job out of college and my first time leading the technical decisions on a professional project. When I joined, it was just the two founders, another frontend developer, and me. With a team that small, I had room to experiment and build something from scratch that felt like our own. I knew next to nothing about podcasting when I started, but I got deeply involved in the product we were building. Having to get scrappy early in my career taught me a lot about building a full-stack app and supporting hundreds of users. Some days were tough, but I enjoyed the intensity and thrill of figuring things out at a high speed startup. I’m grateful I got to learn as much as I did there, and I could never go back to doing things the "other way". PYW showed me that what I truly desire in my work is agency and challenge, which can be difficult to come by.`,
  },
  {
    id: "the-nexus",
    role: "Full-Stack Software Engineer",
    company: "The Nexus",
    date: "March 2026 - September 2026",
    location: "Remote",
    bullets: [
      "Architected a full-stack Next.js, TypeScript, PostgreSQL, and Supabase platform that unifies registration, scheduling, live operations, standings, and statistics for competitive SSBU crew leagues.",
      "Engineered a real-time match room with confidential double-blind selections, stage striking, score verification, chat, reconnect recovery, and revision-based optimistic concurrency controls.",
      "Designed transactional database workflows and role-based authorization for players, captains, directors, and moderators, supporting roster invitations, school management, tournament registration, and match administration.",
      "Built public schedules, projected tournament brackets, match history, standings, and player/team analytics backed by versioned SQL migrations, seed data, and reusable typed domain logic.",
    ],
    placeholderImageSrc: "/experience/Nexus Emerald Big.png",
    detailImageSrc: "/experience/nexus_bg.png",
    whyItMattered: `The Nexus was my most recent project. Smash has been a big part of my life, so when a friend from the scene asked if I’d build a collegiate league platform, it felt like the perfect opportunity. My contract with Podcast Your Way had ended a few weeks earlier, and I was eager to get back to building. I remember thinking, “What better way to spend the summer?” Working on The Nexus was a joy. It’s a rare privilege to build something for your own community as your job, and I’m glad I took the contract. By the time it ended, the platform was built and 10+ schools had signed up for the first season. I’m looking for my next opportunity now. If you’ve read this far and think I’d be a good fit for your team, let’s chat. :)`,
  },
];

export const EXPERIENCE_RECORD = Object.fromEntries(
  EXPERIENCE_ENTRIES.map((entry) => [entry.id, entry])
);
