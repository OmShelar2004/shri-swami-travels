import { packages, services, siteStats, vehicleDetails } from "@/config/content";

export type JourneyStop = {
  id: string;
  /** Small label above the title, e.g. "Explore tours". */
  eyebrow: string;
  title: string;
  /** Short lines for the roadside hoarding (keep to five or fewer). */
  lines: string[];
  href: string;
  linkLabel: string;
  /** Where along the scroll (0 to 1) the coach reaches this hoarding. */
  progress: number;
  /** Big figures, drawn as a row of numbers on the hoarding. */
  stats?: { value: number; label: string }[];
  /** Titled items with a sentence each, drawn as a two-by-two grid. */
  items?: { title: string; text: string }[];
};

function packageName(slug: string) {
  const tour = packages.find((item) => item.slug === slug);
  if (!tour) throw new Error(`Journey stop refers to an unknown package: ${slug}`);
  return tour.name === "Exotic Kashmir" ? "Kashmir" : tour.name;
}

/** "17, 20 and 26" */
export function joinNumbers(values: number[]) {
  if (values.length <= 1) return values.join("");
  return `${values.slice(0, -1).join(", ")} and ${values[values.length - 1]}`;
}

function seatsIn(category: (typeof vehicleDetails)[number]["category"]) {
  return vehicleDetails
    .filter((vehicle) => vehicle.category === category)
    .map((vehicle) => Number.parseInt(vehicle.name, 10))
    .filter((seats) => Number.isFinite(seats))
    .sort((a, b) => a - b);
}

export function fleetLines() {
  const cars = vehicleDetails.filter((vehicle) => vehicle.category === "Car / SUV").map((vehicle) => vehicle.name);
  return [
    ...cars,
    `${joinNumbers(seatsIn("Tempo Traveller"))}-seater Tempo Travellers`,
    `${joinNumbers(seatsIn("Luxury Coach"))}-seater buses`,
  ];
}

/** The nine hoardings along the ghat road, in the order the coach passes them. */
export const journeyStops: JourneyStop[] = [
  {
    id: "welcome",
    eyebrow: "Welcome aboard",
    title: "Shri Swami Travels",
    lines: ["Comfortable, memorable journeys across India.", "Domestic tours, pilgrimages and vehicle rentals."],
    href: "/about",
    linkLabel: "About us",
    progress: 0.06,
  },
  {
    id: "glance",
    eyebrow: "At a glance",
    title: "Shri Swami Travels in numbers",
    lines: siteStats.map((stat) => `${stat.value} ${stat.label.toLowerCase()}`),
    stats: siteStats,
    href: "/packages",
    linkLabel: "Browse tours",
    progress: 0.165,
  },
  {
    id: "services",
    eyebrow: "What we offer",
    title: "Our travel services",
    lines: services.map((service) => service.title),
    items: services.map((service) => ({ title: service.title, text: service.description })),
    href: "/packages",
    linkLabel: "Explore services",
    progress: 0.27,
  },
  {
    id: "tours",
    eyebrow: "Explore tours",
    title: "Domestic tour packages",
    lines: ["mahabaleshwar", "goa", "exotic-kashmir", "kerala", "shimla-kullu-manali"].map(packageName),
    href: "/packages",
    linkLabel: "View tours",
    progress: 0.375,
  },
  {
    id: "pilgrimage",
    eyebrow: "Pilgrimage",
    title: "Spiritual journeys",
    lines: [packageName("ashtavinayak-darshan"), packageName("tirupati-balaji-darshan"), "Ayodhya and Varanasi", "Comfortable travel all the way."],
    href: "/packages",
    linkLabel: "View pilgrimages",
    progress: 0.48,
  },
  {
    id: "destinations",
    eyebrow: "Explore destinations",
    title: "Discover where to go",
    lines: ["Beautiful places, photographed.", "Domestic and international journeys."],
    href: "/destinations",
    linkLabel: "See destinations",
    progress: 0.585,
  },
  {
    id: "fleet",
    eyebrow: "Our fleet",
    title: "A vehicle for every group",
    lines: fleetLines(),
    href: "/fleet",
    linkLabel: "See the fleet",
    progress: 0.69,
  },
  {
    id: "why",
    eyebrow: "Why Shri Swami Travels",
    title: "Travel looked after",
    lines: ["Personal travel coordination.", "Comfortable journeys.", "Carefully planned itineraries.", "Support throughout your journey."],
    href: "/about",
    linkLabel: "Our story",
    progress: 0.8,
  },
  {
    id: "plan",
    eyebrow: "Final destination",
    title: "Your journey starts here",
    lines: ["Plan your next trip with Shri Swami Travels."],
    href: "/contact",
    linkLabel: "Enquire now",
    progress: 0.97,
  },
];

/** Index of the stop the visitor is at for a scroll progress, or -1 before the first one. */
export function activeStopIndex(progress: number, stops: JourneyStop[] = journeyStops, before = 0.05) {
  let active = -1;
  stops.forEach((stop, index) => {
    if (progress >= stop.progress - before) active = index;
  });
  return active;
}

/** Scroll progress (0 to 1) through a tall section, from its position relative to the viewport. */
export function sectionProgress(sectionTop: number, sectionHeight: number, viewportHeight: number) {
  const travel = sectionHeight - viewportHeight;
  if (travel <= 0) return 0;
  return Math.min(1, Math.max(0, -sectionTop / travel));
}
