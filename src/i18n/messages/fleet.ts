import { defineMessages } from "../language";
import { editable } from "@/i18n/editable";

type Feature = { title: string; text: string };

export const fleetMessages = editable("fleet", defineMessages<{
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  title: string;
  copy: string;
  features: [Feature, Feature, Feature];
  idealFor: string;
  requestQuote: (vehicle: string) => string;
  formBadge: string;
  formTitle: string;
  formIntro: string;
  instant: string;
  call: (number: string) => string;
  whatsapp: string;
}>(
  {
    metaTitle: "Tourist Vehicle Fleet",
    metaDescription: "Explore Shri Swami Travels' Innova Crysta, Tempo Travellers, and tourist coaches for group tours, pilgrimages, and events.",
    eyebrow: "Vehicle Rentals",
    title: "Well-Maintained Fleet for Every Journey",
    copy: "From premium Innova Crysta for family vacations to spacious Tempo Travellers and luxury 49-seater coaches for group yatras, corporate events, and weddings.",
    features: [
      { title: "Verified & Sanitized", text: "Regularly inspected vehicles with experienced drivers" },
      { title: "AC & Pushback Comfort", text: "Dual-zone air conditioning & generous legroom" },
      { title: "Transparent Quotations", text: "Clear rates based on route, days & passenger count" },
    ],
    idealFor: "Ideal for:",
    requestQuote: (vehicle) => `Request Quotation for ${vehicle} →`,
    formBadge: "Custom Route & Quotation",
    formTitle: "Need a Vehicle for an Upcoming Trip or Event?",
    formIntro: "Share your dates, pickup location, destination, and approximate passenger count. Our vehicle coordinator will provide clear vehicle options with all-inclusive rate details.",
    instant: "Need instant assistance?",
    call: (number) => `Call ${number}`,
    whatsapp: "Message on WhatsApp",
  },
  {
    metaTitle: "पर्यटक वाहन",
    metaDescription: "समूह टूर, तीर्थयात्रा और कार्यक्रमों के लिए श्री स्वामी ट्रैवल्स की इनोवा क्रिस्टा, टेम्पो ट्रैवलर और पर्यटक बसें देखें।",
    eyebrow: "वाहन किराया",
    title: "हर यात्रा के लिए अच्छी तरह रखरखाव वाले वाहन",
    copy: "पारिवारिक छुट्टियों के लिए प्रीमियम इनोवा क्रिस्टा से लेकर सामूहिक यात्राओं, कॉर्पोरेट कार्यक्रमों और शादियों के लिए बड़े टेम्पो ट्रैवलर और 49-सीटर लग्ज़री बसों तक।",
    features: [
      { title: "जाँचे गए और स्वच्छ", text: "नियमित रूप से जाँचे गए वाहन और अनुभवी ड्राइवर" },
      { title: "एसी और पुशबैक आराम", text: "डुअल-ज़ोन एसी और पैरों के लिए भरपूर जगह" },
      { title: "पारदर्शी कोटेशन", text: "मार्ग, दिनों और यात्रियों की संख्या पर आधारित साफ़ दरें" },
    ],
    idealFor: "इसके लिए उपयुक्त:",
    requestQuote: (vehicle) => `${vehicle} का कोटेशन माँगें →`,
    formBadge: "आपका मार्ग और कोटेशन",
    formTitle: "आने वाली यात्रा या कार्यक्रम के लिए वाहन चाहिए?",
    formIntro: "अपनी तारीखें, पिकअप स्थान, गंतव्य और अनुमानित यात्रियों की संख्या बताएँ। हमारे वाहन समन्वयक सब कुछ शामिल दरों के साथ वाहनों के साफ़ विकल्प देंगे।",
    instant: "तुरंत सहायता चाहिए?",
    call: (number) => `कॉल करें ${number}`,
    whatsapp: "व्हाट्सऐप पर संदेश भेजें",
  },
  {
    metaTitle: "पर्यटक वाहने",
    metaDescription: "गट टूर, तीर्थयात्रा आणि कार्यक्रमांसाठी श्री स्वामी ट्रॅव्हल्सच्या इनोव्हा क्रिस्टा, टेम्पो ट्रॅव्हलर आणि पर्यटक बस पहा.",
    eyebrow: "वाहन भाडे",
    title: "प्रत्येक प्रवासासाठी सुस्थितीत ठेवलेली वाहने",
    copy: "कौटुंबिक सुट्ट्यांसाठी प्रीमियम इनोव्हा क्रिस्टापासून गट यात्रा, कॉर्पोरेट कार्यक्रम आणि लग्नांसाठी प्रशस्त टेम्पो ट्रॅव्हलर आणि 49 आसनी लक्झरी बसपर्यंत.",
    features: [
      { title: "तपासलेली आणि स्वच्छ", text: "नियमित तपासलेली वाहने आणि अनुभवी चालक" },
      { title: "एसी आणि पुशबॅक आराम", text: "ड्युअल-झोन एसी आणि पायांसाठी भरपूर जागा" },
      { title: "पारदर्शक कोटेशन", text: "मार्ग, दिवस आणि प्रवाशांच्या संख्येवर आधारित स्पष्ट दर" },
    ],
    idealFor: "यासाठी योग्य:",
    requestQuote: (vehicle) => `${vehicle} साठी कोटेशन मागवा →`,
    formBadge: "तुमचा मार्ग आणि कोटेशन",
    formTitle: "आगामी प्रवास किंवा कार्यक्रमासाठी वाहन हवे आहे?",
    formIntro: "तुमच्या तारखा, पिकअप ठिकाण, पर्यटनस्थळ आणि अंदाजे प्रवाशांची संख्या सांगा. आमचे वाहन समन्वयक सर्व काही समाविष्ट दरांसह वाहनांचे स्पष्ट पर्याय देतील.",
    instant: "त्वरित मदत हवी आहे?",
    call: (number) => `कॉल करा ${number}`,
    whatsapp: "व्हॉट्सअॅपवर संदेश पाठवा",
  },
));
