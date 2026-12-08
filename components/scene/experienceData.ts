import type { DetailLink } from "./DetailLinkRow";

export type ExperienceEntry = {
  id: string;
  role: string;
  company: string;
  date: string;
  location: string;
  links?: readonly DetailLink[];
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
    whyItMattered: `This was my first serious SWE opportunity - many of the foundational skills I have today were formed through my experience at 3C. My first technical project was a library of e-games built in Godot for children in various US schools. It was a great introdution to the world of SWE; I got to work with a diverse group of professionals and it felt like my work was making a real impact. The summer after my work on Emotion Explorer (the e-game library), I worked on a monitoring app for all of the operations at 3C. This involved regular health checks on all our sites, easy access to all our projects in one place, and other internal tools to help our team speed up their workflow. Later, I also worked as a QA engineer once I was familiar with our clients and projects. I loved working at 3C, it was such a formative time in my career!`,
  },
  {
    id: "unc-cs",
    role: "Full Stack Software Engineer Intern",
    company: "UNC Department of Computer Science",
    date: "January 2024 - May 2024",
    links: [
      { kind: "website", href: "https://csxl.unc.edu/welcome", label: "Visit the CSXL website" },
    ],
    location: "Chapel Hill, NC",
    bullets: [
      "Spearheaded the development of an innovative TA application platform to streamline the selection of Teaching Assistants in the Computer Science department.",
      "Implemented a challenging single-table inheritance mapping in SQLAlchemy to manage over 200 TA records, optimizing data organization and retrieval efficiency.",
      "Enhanced the CSXL community portal by developing new features, facilitating student engagement and experience in tech for over 2000 students.",
    ],
    placeholderImageSrc: "/experience/csxl.png",
    detailImageSrc: "/experience/csxl.png",
    whyItMattered: `This project was part of a Software Engineering internship course I took while doing my undergrad at UNC. The CS program there had this site called the CSXL, a massive collaborative project that spanned coworking spaces, events, and community hubs for our CS program. I was responsible for building our new TA application (full-stack, a first for me at this point), and I absolutely loved it. This was one of the largest teams I had worked with at this point, and I have fond memories of those late nights spent grinding with my friend Aziz... good times!`,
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
    whyItMattered: `This project was my first serious introduction to the world of big data, leveraging that data to increase revenue for clients, and utilizing AI in the SWE workflow. I had received this opportunity through the lovely folks in the Shuford program at UNC, our entrepreneurship program. It was around this time that I began actively pursuing the startup style of development; I found working on cutting-edge projects and wearing several hats was thrilling to me. I learned a ton at this internship, especially with how we could use some of those earlier models to draw larger conclusions about leads through signals and data.`,
  },
  {
    id: "podcast-your-way",
    role: "Founding Engineer / Full-Stack Software Engineer",
    company: "Podcast Your Way",
    date: "June 2025 - March 2026",
    links: [
      { kind: "website", href: "https://www.podcastyourway.com/", label: "Visit the Podcast Your Way website" },
    ],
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
    whyItMattered: `This was my first job out of undergrad! PYW was also my first time leading the technical decisions for a professional project. When I first joined, the team was incredibly small - just the two founders and another frontend developer. This small team allowed me to experiment and create a tasteful product from scratch. I knew nothing about podcasts, but I was deeply involved with the product we were creating. Having to get scrappy early in my career taught me a lot about building full-stack applications and managing hundreds of users with myself as the primary support. It was challenging at times, but I enjoy the thrill of a good challenge! A large part of why I love product development is the ability to create something with no true ceiling, something that pushes us and represents the idyllic aspects of us and our work. I'm grateful for the time I spent learning and honing my skills at PYW.`,
  },
  {
    id: "the-nexus",
    role: "Full-Stack Software Engineer",
    company: "The Nexus",
    date: "March 2026 - Septemeber 2026",
    links: [
      { kind: "website", href: "https://thenexus.gg/", label: "Visit The Nexus website" },
    ],
    location: "Remote",
    bullets: [
      "Architected a full-stack Next.js, TypeScript, PostgreSQL, and Supabase platform that unifies registration, scheduling, live operations, standings, and statistics for competitive SSBU crew leagues.",
      "Engineered a real-time match room with confidential double-blind selections, stage striking, score verification, chat, reconnect recovery, and revision-based optimistic concurrency controls.",
      "Designed transactional database workflows and role-based authorization for players, captains, directors, and moderators, supporting roster invitations, school management, tournament registration, and match administration.",
      "Built public schedules, projected tournament brackets, match history, standings, and player/team analytics backed by versioned SQL migrations, seed data, and reusable typed domain logic.",
    ],
    placeholderImageSrc: "/experience/Nexus Emerald Big.png",
    detailImageSrc: "/experience/nexus_bg.png",
    whyItMattered: `My most recent project. The Smash community has been a large part of my life, so when a friend from the scene asked if I’d work for him and build a collegiate league platform, it felt like a perfect and timely opportunity. My contract with Podcast YourWay had ended a few weeks prior, so I was eager to get back to building. I remember thinking, “What better way to spend the summer?” Working on The Nexus was a joy! It's a rare privlege to build something for your own community as your job, and I'm glad I took the contract. By the time my work was finished, the platform was built 0->1 and 10+ schools had signed up for the first season. With the project fully developed and bringing in multi-year clients, I'm now looking for my next opportunity. If you've read this far and think I'd be a good fit for your project and team, let's chat!`,
  },
];

export const EXPERIENCE_RECORD = Object.fromEntries(
  EXPERIENCE_ENTRIES.map((entry) => [entry.id, entry])
);
