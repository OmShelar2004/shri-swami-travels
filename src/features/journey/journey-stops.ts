import { vehicleDetails } from "@/config/content";
import { getContent } from "@/i18n/content";
import { defineMessages, type Language } from "@/i18n/language";
import { editable } from "@/i18n/editable";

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

type StopText = { eyebrow: string; title: string; linkLabel: string; lines?: string[] };

export const journeyMessages = editable("journey", defineMessages(
  {
    and: "and",
    tempoTravellers: (seats: string) => `${seats}-seater Tempo Travellers`,
    buses: (seats: string) => `${seats}-seater buses`,
    ayodhyaVaranasi: "Ayodhya and Varanasi",
    stops: {
      welcome: { eyebrow: "Welcome aboard", title: "Shri Swami Travels", linkLabel: "About us", lines: ["Comfortable, memorable journeys across India.", "Domestic tours, pilgrimages and vehicle rentals."] },
      glance: { eyebrow: "At a glance", title: "Shri Swami Travels in numbers", linkLabel: "Browse tours" },
      services: { eyebrow: "What we offer", title: "Our travel services", linkLabel: "Explore services" },
      tours: { eyebrow: "Explore tours", title: "Domestic tour packages", linkLabel: "View tours" },
      pilgrimage: { eyebrow: "Pilgrimage", title: "Spiritual journeys", linkLabel: "View pilgrimages", lines: ["Comfortable travel all the way."] },
      destinations: { eyebrow: "Explore destinations", title: "Discover where to go", linkLabel: "See destinations", lines: ["Beautiful places, photographed.", "Domestic and international journeys."] },
      fleet: { eyebrow: "Our fleet", title: "A vehicle for every group", linkLabel: "See the fleet" },
      why: { eyebrow: "Why Shri Swami Travels", title: "Travel looked after", linkLabel: "Our story", lines: ["Personal travel coordination.", "Comfortable journeys.", "Carefully planned itineraries.", "Support throughout your journey."] },
      plan: { eyebrow: "Final destination", title: "Your journey starts here", linkLabel: "Enquire now", lines: ["Plan your next trip with Shri Swami Travels."] },
    } satisfies Record<string, StopText>,
    ui: {
      road: "The Shri Swami Travels road",
      title: "A journey through the ghats",
      loading: "Loading the road…",
      hint: "Scroll to drive on",
      call: (number: string) => `Call ${number}`,
      stopsNav: "Journey stops",
    },
  },
  {
    and: "और",
    tempoTravellers: (seats) => `${seats}-सीटर टेम्पो ट्रैवलर`,
    buses: (seats) => `${seats}-सीटर बसें`,
    ayodhyaVaranasi: "अयोध्या और वाराणसी",
    stops: {
      welcome: { eyebrow: "आपका स्वागत है", title: "श्री स्वामी ट्रैवल्स", linkLabel: "हमारे बारे में", lines: ["पूरे भारत में आरामदायक, यादगार यात्राएँ।", "घरेलू टूर, तीर्थयात्राएँ और वाहन किराया।"] },
      glance: { eyebrow: "एक नज़र में", title: "आँकड़ों में श्री स्वामी ट्रैवल्स", linkLabel: "टूर देखें" },
      services: { eyebrow: "हमारी सेवाएँ", title: "हमारी यात्रा सेवाएँ", linkLabel: "सेवाएँ देखें" },
      tours: { eyebrow: "टूर देखें", title: "घरेलू टूर पैकेज", linkLabel: "टूर देखें" },
      pilgrimage: { eyebrow: "तीर्थयात्रा", title: "आध्यात्मिक यात्राएँ", linkLabel: "तीर्थयात्राएँ देखें", lines: ["पूरे रास्ते आरामदायक सफ़र।"] },
      destinations: { eyebrow: "गंतव्य देखें", title: "कहाँ जाएँ, खोजिए", linkLabel: "गंतव्य देखें", lines: ["सुंदर जगहें, तस्वीरों में।", "देश और विदेश की यात्राएँ।"] },
      fleet: { eyebrow: "हमारे वाहन", title: "हर समूह के लिए एक वाहन", linkLabel: "वाहन देखें" },
      why: { eyebrow: "श्री स्वामी ट्रैवल्स क्यों", title: "आपकी यात्रा की पूरी देखभाल", linkLabel: "हमारी कहानी", lines: ["व्यक्तिगत यात्रा समन्वय।", "आरामदायक सफ़र।", "सोच-समझकर बनाए यात्रा कार्यक्रम।", "पूरी यात्रा में सहायता।"] },
      plan: { eyebrow: "अंतिम पड़ाव", title: "आपकी यात्रा यहीं से शुरू होती है", linkLabel: "अभी पूछताछ करें", lines: ["श्री स्वामी ट्रैवल्स के साथ अपनी अगली यात्रा की योजना बनाएँ।"] },
    },
    ui: {
      road: "श्री स्वामी ट्रैवल्स की सड़क",
      title: "घाटों से होकर एक यात्रा",
      loading: "सड़क लोड हो रही है…",
      hint: "आगे बढ़ने के लिए स्क्रॉल करें",
      call: (number) => `कॉल करें ${number}`,
      stopsNav: "यात्रा के पड़ाव",
    },
  },
  {
    and: "आणि",
    tempoTravellers: (seats) => `${seats} आसनी टेम्पो ट्रॅव्हलर`,
    buses: (seats) => `${seats} आसनी बस`,
    ayodhyaVaranasi: "अयोध्या आणि वाराणसी",
    stops: {
      welcome: { eyebrow: "आपले स्वागत आहे", title: "श्री स्वामी ट्रॅव्हल्स", linkLabel: "आमच्याबद्दल", lines: ["भारतभर आरामदायी, संस्मरणीय प्रवास.", "देशांतर्गत टूर, तीर्थयात्रा आणि वाहन भाडे."] },
      glance: { eyebrow: "एका नजरेत", title: "आकड्यांमध्ये श्री स्वामी ट्रॅव्हल्स", linkLabel: "टूर पहा" },
      services: { eyebrow: "आमच्या सेवा", title: "आमच्या प्रवास सेवा", linkLabel: "सेवा पहा" },
      tours: { eyebrow: "टूर पहा", title: "देशांतर्गत टूर पॅकेज", linkLabel: "टूर पहा" },
      pilgrimage: { eyebrow: "तीर्थयात्रा", title: "आध्यात्मिक यात्रा", linkLabel: "तीर्थयात्रा पहा", lines: ["संपूर्ण प्रवासात आराम."] },
      destinations: { eyebrow: "पर्यटनस्थळे पहा", title: "कुठे जायचे ते शोधा", linkLabel: "पर्यटनस्थळे पहा", lines: ["सुंदर ठिकाणे, छायाचित्रांत.", "देश-विदेशातील प्रवास."] },
      fleet: { eyebrow: "आमची वाहने", title: "प्रत्येक गटासाठी एक वाहन", linkLabel: "वाहने पहा" },
      why: { eyebrow: "श्री स्वामी ट्रॅव्हल्सच का", title: "तुमच्या प्रवासाची पूर्ण काळजी", linkLabel: "आमची कहाणी", lines: ["वैयक्तिक प्रवास समन्वय.", "आरामदायी प्रवास.", "काळजीपूर्वक आखलेले प्रवास आराखडे.", "संपूर्ण प्रवासात मदत."] },
      plan: { eyebrow: "अंतिम मुक्काम", title: "तुमचा प्रवास इथून सुरू होतो", linkLabel: "आता चौकशी करा", lines: ["श्री स्वामी ट्रॅव्हल्ससोबत तुमच्या पुढील प्रवासाचे नियोजन करा."] },
    },
    ui: {
      road: "श्री स्वामी ट्रॅव्हल्सचा रस्ता",
      title: "घाटातून एक प्रवास",
      loading: "रस्ता लोड होत आहे…",
      hint: "पुढे जाण्यासाठी स्क्रोल करा",
      call: (number) => `कॉल करा ${number}`,
      stopsNav: "प्रवासाचे थांबे",
    },
  },
));

/** "17, 20 and 26" */
export function joinNumbers(values: number[], and = "and") {
  if (values.length <= 1) return values.join("");
  return `${values.slice(0, -1).join(", ")} ${and} ${values[values.length - 1]}`;
}

function seatsIn(category: (typeof vehicleDetails)[number]["category"]) {
  return vehicleDetails
    .filter((vehicle) => vehicle.category === category)
    .map((vehicle) => Number.parseInt(vehicle.name, 10))
    .filter((seats) => Number.isFinite(seats))
    .sort((a, b) => a - b);
}

type JourneyText = (typeof journeyMessages)["en"];

export function fleetLines(language: Language = "en", content = getContent(language), m: JourneyText = journeyMessages[language]) {
  const { vehicleName } = content;
  const cars = vehicleDetails.filter((vehicle) => vehicle.category === "Car / SUV").map((vehicle) => vehicleName(vehicle.name));
  return [
    ...cars,
    m.tempoTravellers(joinNumbers(seatsIn("Tempo Traveller"), m.and)),
    m.buses(joinNumbers(seatsIn("Luxury Coach"), m.and)),
  ];
}

const progress = { welcome: 0.06, glance: 0.165, services: 0.27, tours: 0.375, pilgrimage: 0.48, destinations: 0.585, fleet: 0.69, why: 0.8, plan: 0.97 };
const hrefs = { welcome: "/about", glance: "/packages", services: "/packages", tours: "/packages", pilgrimage: "/packages", destinations: "/destinations", fleet: "/fleet", why: "/about", plan: "/contact" };

/**
 * The nine hoardings along the ghat road, in the order the coach passes them, in one language.
 * Pass the content and text with admin edits applied; a tour an admin has hidden is left out.
 */
export function buildJourneyStops(language: Language, content = getContent(language), m: JourneyText = journeyMessages[language]): JourneyStop[] {
  const packageName = (slug: string): string[] => {
    const tour = content.packages.find((item) => item.slug === slug);
    if (!tour) return [];
    return [slug === "exotic-kashmir" ? (content.destinationSlides.find((slide) => slide.slug === slug)?.name ?? tour.name) : tour.name];
  };
  const stop = (id: keyof typeof progress, extra: Partial<JourneyStop> & { lines: string[] }): JourneyStop => {
    const { eyebrow, title, linkLabel } = m.stops[id];
    return { id, eyebrow, title, linkLabel, href: hrefs[id], progress: progress[id], ...extra };
  };
  return [
    stop("welcome", { lines: m.stops.welcome.lines ?? [] }),
    stop("glance", { lines: content.siteStats.map((stat) => `${stat.value} ${stat.label.toLowerCase()}`), stats: content.siteStats }),
    stop("services", { lines: content.services.map((service) => service.title), items: content.services.map((service) => ({ title: service.title, text: service.description })) }),
    stop("tours", { lines: ["mahabaleshwar", "goa", "exotic-kashmir", "kerala", "shimla-kullu-manali"].flatMap(packageName) }),
    stop("pilgrimage", { lines: [...packageName("ashtavinayak-darshan"), ...packageName("tirupati-balaji-darshan"), m.ayodhyaVaranasi, ...(m.stops.pilgrimage.lines ?? [])] }),
    stop("destinations", { lines: m.stops.destinations.lines ?? [] }),
    stop("fleet", { lines: fleetLines(language, content, m) }),
    stop("why", { lines: m.stops.why.lines ?? [] }),
    stop("plan", { lines: m.stops.plan.lines ?? [] }),
  ];
}

/** The English hoardings (also the default before the language is known). */
export const journeyStops: JourneyStop[] = buildJourneyStops("en");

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
