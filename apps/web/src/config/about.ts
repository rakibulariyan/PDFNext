export interface SocialLink {
  id: "github" | "website" | "linkedin" | "facebook" | "instagram" | "youtube";
  label: string;
  href: string;
}

export interface FounderInfo {
  name: string;
  designation: string;
  initials: string;
  imageSrc?: string;
  bio: readonly string[];
  socialLinks: readonly SocialLink[];
}

export interface EcosystemProject {
  id: string;
  name: string;
  category: string;
  description: string;
  href: string;
  isExternal: boolean;
  isCurrentProduct?: boolean;
  accentColor: "blue" | "emerald" | "amber";
}

export interface PhilosophyPillar {
  id: string;
  title: string;
  description: string;
  iconName: "users" | "shield" | "wrench" | "trendingUp";
}

export const BARAKWEBSOFT_URL = "https://barakwebsoft.com";

export const FOUNDER_PROFILE: FounderInfo = {
  name: "Rakibul Ariyan",
  designation: "Founder of BarakWebsoft | Product Creator of PDFNext",
  initials: "RA",
  imageSrc: "/images/rakibul-ariyan.webp",
  bio: [
    "Rakibul Ariyan is a full-stack developer, technology creator and entrepreneur with a strong interest in building practical digital products.",
    "As the founder of BarakWebsoft, he works across web development, software engineering, digital platforms and product development.",
    "Over time, he has worked on a variety of websites, applications and digital solutions, focusing on turning ideas into useful products.",
    "PDFNext is part of that journey — built around a simple belief that technology should make everyday work easier, faster and more accessible.",
    "He continues to explore, develop and improve digital products with a focus on functionality, usability and thoughtful engineering.",
  ],
  // Only verified profile URLs are included here
  socialLinks: [
    {
      id: "github",
      label: "GitHub",
      href: "https://github.com/rakibulariyan",
    },
    {
      id: "website",
      label: "BarakWebsoft",
      href: BARAKWEBSOFT_URL,
    },
  ],
};

export const DEVELOPMENT_PHILOSOPHY: readonly PhilosophyPillar[] = [
  {
    id: "user-first",
    title: "User First",
    description:
      "Build interfaces that are intuitive, accessible and easy to understand.",
    iconName: "users",
  },
  {
    id: "privacy-matters",
    title: "Privacy Matters",
    description:
      "Treat document privacy as an important part of product architecture and communicate processing behavior accurately.",
    iconName: "shield",
  },
  {
    id: "practical-innovation",
    title: "Practical Innovation",
    description:
      "Focus on useful features that solve real problems rather than unnecessary complexity.",
    iconName: "wrench",
  },
  {
    id: "continuous-improvement",
    title: "Continuous Improvement",
    description:
      "Keep improving performance, usability, reliability and the overall user experience.",
    iconName: "trendingUp",
  },
] as const;

// Verified products and projects from the BarakWebsoft ecosystem
export const ECOSYSTEM_PROJECTS: readonly EcosystemProject[] = [
  {
    id: "PDFNext",
    name: "PDFNext",
    category: "Document Productivity",
    description:
      "Privacy-first online PDF toolkit engineered for fast, local browser processing and isolated server operations without unnecessary sign-up friction.",
    href: "/",
    isExternal: false,
    isCurrentProduct: true,
    accentColor: "blue",
  },
  {
    id: "aidwellness",
    name: "AidWellness",
    category: "Healthcare Web Application",
    description:
      "A healthcare web application platform developed by BarakWebsoft for health management and online wellness services.",
    href: BARAKWEBSOFT_URL,
    isExternal: true,
    accentColor: "emerald",
  },
  {
    id: "axomtimes",
    name: "AxomTimes",
    category: "Digital News & Publishing",
    description:
      "A digital news and online media publishing platform built by BarakWebsoft to deliver real-time news updates and articles.",
    href: BARAKWEBSOFT_URL,
    isExternal: true,
    accentColor: "amber",
  },
] as const;
