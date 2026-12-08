import { defineMessages } from "../language";
import { editable } from "@/i18n/editable";

type Step = { title: string; desc: string };

export const bookingPageMessages = editable("enquiryPage", defineMessages<{
  badge: string;
  title: string;
  intro: string;
  call: string;
  whatsapp: string;
  howTitle: string;
  steps: [Step, Step, Step];
}>(
  {
    badge: "Direct Assistance",
    title: "Fastest Booking by Phone",
    intro: "Speak directly with our travel coordinators to lock in dates, check seats, or get an immediate bus quotation.",
    call: "Call →",
    whatsapp: "Message on WhatsApp",
    howTitle: "How Booking Works:",
    steps: [
      { title: "Submit Your Trip Plan", desc: "Share your destination, preferred date, and number of travellers." },
      { title: "Confirm Itinerary & Price", desc: "Our team verifies dates, vehicle options, and sends a clear quotation." },
      { title: "Travel with Peace of Mind", desc: "Punctual pickup, sanitized vehicle, and dedicated on-trip coordination." },
    ],
  },
  {
    badge: "सीधी सहायता",
    title: "फ़ोन से सबसे तेज़ बुकिंग",
    intro: "तारीखें पक्की करने, सीटें देखने या तुरंत बस का कोटेशन पाने के लिए सीधे हमारे यात्रा समन्वयकों से बात करें।",
    call: "कॉल करें →",
    whatsapp: "व्हाट्सऐप पर संदेश भेजें",
    howTitle: "बुकिंग कैसे होती है:",
    steps: [
      { title: "अपनी यात्रा योजना भेजें", desc: "अपना गंतव्य, पसंदीदा तारीख और यात्रियों की संख्या बताएँ।" },
      { title: "यात्रा कार्यक्रम और कीमत की पुष्टि करें", desc: "हमारी टीम तारीखें और वाहन विकल्प जाँचकर साफ़ कोटेशन भेजती है।" },
      { title: "निश्चिंत होकर यात्रा करें", desc: "समय पर पिकअप, स्वच्छ वाहन और पूरी यात्रा में समर्पित समन्वय।" },
    ],
  },
  {
    badge: "थेट मदत",
    title: "फोनवरून सर्वात जलद बुकिंग",
    intro: "तारखा निश्चित करण्यासाठी, आसने पाहण्यासाठी किंवा लगेच बसचे कोटेशन मिळवण्यासाठी थेट आमच्या प्रवास समन्वयकांशी बोला.",
    call: "कॉल करा →",
    whatsapp: "व्हॉट्सअॅपवर संदेश पाठवा",
    howTitle: "बुकिंग कसे होते:",
    steps: [
      { title: "तुमची प्रवास योजना पाठवा", desc: "तुमचे पर्यटनस्थळ, आवडती तारीख आणि प्रवाशांची संख्या सांगा." },
      { title: "प्रवास आराखडा आणि किंमत निश्चित करा", desc: "आमची टीम तारखा आणि वाहन पर्याय तपासून स्पष्ट कोटेशन पाठवते." },
      { title: "निश्चिंतपणे प्रवास करा", desc: "वेळेवर पिकअप, स्वच्छ वाहन आणि संपूर्ण प्रवासात समर्पित समन्वय." },
    ],
  },
));
