import { defineMessages } from "../language";
import { editable } from "@/i18n/editable";

type Card = { title: string; desc: string };

export const homeMessages = editable("home", defineMessages<{
  featuredEyebrow: string;
  featuredTitle: string;
  featuredIntro: string;
  viewAll: string;
  commitmentEyebrow: string;
  commitmentTitle: string;
  commitmentIntro: string;
  why: [Card, Card, Card, Card];
  processEyebrow: string;
  processTitle: string;
  processIntro: string;
  steps: [Card, Card, Card, Card];
  ctaBadge: string;
  ctaTitle: string;
  ctaText: string;
  callLabel: (number: string) => string;
  contactUs: string;
  whatsappAria: string;
}>(
  {
    featuredEyebrow: "Featured Journeys",
    featuredTitle: "Popular Destinations",
    featuredIntro: "A selection of our most requested holiday packages across India.",
    viewAll: "View All Packages →",
    commitmentEyebrow: "Our Commitment",
    commitmentTitle: "Why Choose Shri Swami Travels",
    commitmentIntro: "We focus on dependable arrangements, passenger comfort, and genuine hospitality for every trip.",
    why: [
      { title: "Well-Maintained Fleet", desc: "Clean, regularly inspected vehicles ranging from private Innova Crysta to 49-seater tourist coaches." },
      { title: "Family & Senior Paced", desc: "Thoughtful travel schedules that prioritize comfort, timely rest stops, and easy accessibility." },
      { title: "Experienced Drivers", desc: "Courteous drivers well-versed in Maharashtra ghats, interstate highways, and holy temple routes." },
      { title: "Transparent Planning", desc: "Direct communication with no hidden charges. All tolls, permits, and halts are clearly explained." },
    ],
    processEyebrow: "Simple Process",
    processTitle: "How Booking Works",
    processIntro: "Planning your trip is straightforward with our team.",
    steps: [
      { title: "Choose a Destination", desc: "Explore our domestic packages, pilgrimages, or select a vehicle for your own custom route." },
      { title: "Submit Requirements", desc: "Share your travel dates, passenger count, preferred vehicle, and pickup location." },
      { title: "Receive a Quotation", desc: "Our travel team coordinates directly to provide a clear, all-inclusive itinerary and quote." },
      { title: "Confirm the Booking", desc: "Lock in your dates with verified arrangements and travel with complete peace of mind." },
    ],
    ctaBadge: "Plan Your Next Journey",
    ctaTitle: "Ready to travel with Shri Swami Travels?",
    ctaText: "Call our travel team directly for departure schedules, custom itineraries, and vehicle rental availability. We are just a phone call or WhatsApp message away.",
    callLabel: (number) => `Call: ${number}`,
    contactUs: "Contact Us",
    whatsappAria: "Chat on WhatsApp",
  },
  {
    featuredEyebrow: "चुनिंदा यात्राएँ",
    featuredTitle: "लोकप्रिय गंतव्य",
    featuredIntro: "पूरे भारत में हमारे सबसे ज़्यादा माँगे जाने वाले हॉलिडे पैकेज।",
    viewAll: "सभी पैकेज देखें →",
    commitmentEyebrow: "हमारा वादा",
    commitmentTitle: "श्री स्वामी ट्रैवल्स ही क्यों चुनें",
    commitmentIntro: "हर यात्रा में भरोसेमंद व्यवस्था, यात्रियों का आराम और सच्ची मेहमाननवाज़ी हमारी प्राथमिकता है।",
    why: [
      { title: "अच्छी तरह रखरखाव वाले वाहन", desc: "निजी इनोवा क्रिस्टा से लेकर 49-सीटर पर्यटक बसों तक, साफ़ और नियमित रूप से जाँचे गए वाहन।" },
      { title: "परिवार और बुज़ुर्गों के अनुसार गति", desc: "आराम, समय पर विश्राम और आसान पहुँच को ध्यान में रखकर बनाए यात्रा कार्यक्रम।" },
      { title: "अनुभवी ड्राइवर", desc: "महाराष्ट्र के घाट, अंतरराज्यीय हाईवे और पवित्र मंदिर मार्गों के जानकार विनम्र ड्राइवर।" },
      { title: "पारदर्शी योजना", desc: "सीधी बातचीत, कोई छिपा शुल्क नहीं। सभी टोल, परमिट और पड़ाव साफ़-साफ़ बताए जाते हैं।" },
    ],
    processEyebrow: "आसान प्रक्रिया",
    processTitle: "बुकिंग कैसे होती है",
    processIntro: "हमारी टीम के साथ यात्रा की योजना बनाना आसान है।",
    steps: [
      { title: "गंतव्य चुनें", desc: "हमारे घरेलू पैकेज, तीर्थयात्राएँ देखें या अपने मार्ग के लिए वाहन चुनें।" },
      { title: "अपनी ज़रूरतें बताएँ", desc: "यात्रा की तारीखें, यात्रियों की संख्या, पसंदीदा वाहन और पिकअप स्थान बताएँ।" },
      { title: "कोटेशन पाएँ", desc: "हमारी टीम सीधे संपर्क करके साफ़ और पूरा यात्रा कार्यक्रम व कोटेशन देती है।" },
      { title: "बुकिंग पक्की करें", desc: "पुष्टि की गई व्यवस्था के साथ अपनी तारीखें पक्की करें और निश्चिंत होकर यात्रा करें।" },
    ],
    ctaBadge: "अपनी अगली यात्रा की योजना बनाएँ",
    ctaTitle: "श्री स्वामी ट्रैवल्स के साथ यात्रा के लिए तैयार हैं?",
    ctaText: "प्रस्थान समय, अपनी पसंद के यात्रा कार्यक्रम और वाहन की उपलब्धता के लिए सीधे हमारी टीम को कॉल करें। हम बस एक फ़ोन कॉल या व्हाट्सऐप संदेश की दूरी पर हैं।",
    callLabel: (number) => `कॉल करें: ${number}`,
    contactUs: "संपर्क करें",
    whatsappAria: "व्हाट्सऐप पर चैट करें",
  },
  {
    featuredEyebrow: "निवडक प्रवास",
    featuredTitle: "लोकप्रिय पर्यटनस्थळे",
    featuredIntro: "भारतभरातील आमचे सर्वाधिक मागणी असलेले हॉलिडे पॅकेज.",
    viewAll: "सर्व पॅकेज पहा →",
    commitmentEyebrow: "आमची बांधिलकी",
    commitmentTitle: "श्री स्वामी ट्रॅव्हल्सच का निवडावे",
    commitmentIntro: "प्रत्येक प्रवासात विश्वासार्ह व्यवस्था, प्रवाशांचा आराम आणि मनापासून आदरातिथ्य यावर आमचा भर असतो.",
    why: [
      { title: "सुस्थितीत ठेवलेली वाहने", desc: "खासगी इनोव्हा क्रिस्टापासून 49 आसनी पर्यटक बसपर्यंत स्वच्छ आणि नियमित तपासलेली वाहने." },
      { title: "कुटुंब आणि ज्येष्ठांच्या सोयीनुसार", desc: "आराम, वेळेवर विश्रांती आणि सहज प्रवेश यांचा विचार करून आखलेले प्रवास कार्यक्रम." },
      { title: "अनुभवी चालक", desc: "महाराष्ट्रातील घाट, आंतरराज्य महामार्ग आणि पवित्र मंदिर मार्गांची माहिती असलेले नम्र चालक." },
      { title: "पारदर्शक नियोजन", desc: "थेट संवाद, कोणतेही छुपे शुल्क नाही. सर्व टोल, परवाने आणि थांबे स्पष्टपणे सांगितले जातात." },
    ],
    processEyebrow: "सोपी प्रक्रिया",
    processTitle: "बुकिंग कसे होते",
    processIntro: "आमच्या टीमसोबत प्रवासाचे नियोजन करणे सोपे आहे.",
    steps: [
      { title: "पर्यटनस्थळ निवडा", desc: "आमचे देशांतर्गत पॅकेज, तीर्थयात्रा पहा किंवा तुमच्या मार्गासाठी वाहन निवडा." },
      { title: "तुमच्या गरजा सांगा", desc: "प्रवासाच्या तारखा, प्रवाशांची संख्या, आवडते वाहन आणि पिकअप ठिकाण सांगा." },
      { title: "कोटेशन मिळवा", desc: "आमची टीम थेट संपर्क करून स्पष्ट आणि संपूर्ण प्रवास आराखडा व कोटेशन देते." },
      { title: "बुकिंग निश्चित करा", desc: "खात्री केलेल्या व्यवस्थेसह तुमच्या तारखा निश्चित करा आणि निश्चिंतपणे प्रवास करा." },
    ],
    ctaBadge: "तुमच्या पुढील प्रवासाचे नियोजन करा",
    ctaTitle: "श्री स्वामी ट्रॅव्हल्ससोबत प्रवासाला तयार आहात?",
    ctaText: "प्रस्थानाच्या वेळा, तुमच्या आवडीचा प्रवास आराखडा आणि वाहनांच्या उपलब्धतेसाठी थेट आमच्या टीमला कॉल करा. आम्ही फक्त एका फोन कॉल किंवा व्हॉट्सअॅप संदेशाच्या अंतरावर आहोत.",
    callLabel: (number) => `कॉल करा: ${number}`,
    contactUs: "संपर्क साधा",
    whatsappAria: "व्हॉट्सअॅपवर चॅट करा",
  },
));
