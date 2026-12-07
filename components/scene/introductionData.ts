export const INTRODUCTION_PARAGRAPHS = [
  "Hi, I’m Ben Goulet, a full-stack software engineer based in the Triangle. I enjoy working on small teams and startups to deliver innovative products. I graduated from UNC–Chapel Hill in May 2025 and have about five years of experience across full-stack web development, DevOps, internal tooling, and game development. I’ve also taken on some nontechnical work along the way. I’m currently looking for software engineering roles across the country - if you think I’d be a good fit for your project or team, I’d love to hear from you! Explore the island to see my projects, learn about my work, and get to know me a little better."
] as const;

const email = "bengoulet02@gmail.com";

export const INTRODUCTION_CONTACT = {
  email,
  emailHref: `mailto:${email}`,
  phone: "(919) 770-9551",
  phoneHref: "tel:+19197709551",
  resumeHref: "/Ben%20Goulet%20-%20Software%20Engineer%20(1).pdf",
} as const;
