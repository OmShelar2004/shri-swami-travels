import { defineMessages } from "../language";
import { editable } from "@/i18n/editable";

type Faq = { q: string; a: string };

export const faqMessages = editable("faq", defineMessages<{
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  title: string;
  copy: string;
  faqs: Faq[];
  stillTitle: string;
  stillText: string;
  call: (number: string) => string;
  whatsapp: string;
}>(
  {
    metaTitle: "Frequently Asked Questions",
    metaDescription: "Answers about Shri Swami Travels tour packages, vehicle rentals, pickup points, bookings, and travel planning.",
    eyebrow: "Help & Answers",
    title: "Frequently Asked Questions",
    copy: "Everything you need to know about our tour packages, fleet rentals, pickup arrangements, and booking procedures.",
    faqs: [
      { q: "How do I confirm a tour package price?", a: "Tour package rates depend on your departure dates, number of travellers, hotel preference, and vehicle chosen. Simply call our coordinators with your travel dates, and we will provide a verified, all-inclusive quotation." },
      { q: "How does vehicle rental pricing work?", a: "Vehicle rental quotes are calculated transparently based on total kilometers, route, duration (number of days), toll & parking permits, and driver allowance. Contact us with your pickup point and destination for a quick, upfront quote." },
      { q: "Where are the pickup points located?", a: "For vehicle rentals and private tours, pickup can be arranged directly from your doorstep, hotel, airport, or railway station in Mumbai, Thane, Navi Mumbai, Pune, and nearby regions. For group tours, designated pickup hubs are shared prior to departure." },
      { q: "How do you coordinate pilgrimage tours like Ashtvinayak or Tirupati?", a: "We pace spiritual yatras with utmost care for senior citizens and families. We organize comfortable halts, clean accommodation, and experienced drivers familiar with temple routes and rituals. Temple entry tickets and darshan slots should be confirmed directly with our coordinators prior to departure." },
      { q: "Can I reserve seats online right now?", a: "Online digital payment checkout will be introduced in an upcoming phase. Currently, you can submit your travel enquiry online or call us directly. Our team confirms availability and reserves your vehicle or seats immediately." },
      { q: "What types of vehicles are available in your fleet?", a: "Our fleet includes Toyota Innova Crysta (6-7 seats), 17-seater, 20-seater, and 26-seater AC Tempo Travellers, as well as 35-seater, 45-seater, and 49-seater deluxe tourist buses with underfloor luggage compartments." },
      { q: "What is your cancellation and refund policy?", a: "Cancellation terms depend on the timing of your notice and supplier commitments (hotels/permits). Please review our Cancellation & Refund Policy page or discuss with your travel coordinator before making an advance payment." },
    ],
    stillTitle: "Still have a question?",
    stillText: "Our travel team is always available to assist with your specific travel needs.",
    call: (number) => `Call ${number}`,
    whatsapp: "WhatsApp",
  },
  {
    metaTitle: "अक्सर पूछे जाने वाले प्रश्न",
    metaDescription: "श्री स्वामी ट्रैवल्स के टूर पैकेज, वाहन किराया, पिकअप स्थान, बुकिंग और यात्रा योजना से जुड़े सवालों के जवाब।",
    eyebrow: "सहायता और उत्तर",
    title: "अक्सर पूछे जाने वाले प्रश्न",
    copy: "हमारे टूर पैकेज, वाहन किराया, पिकअप व्यवस्था और बुकिंग प्रक्रिया के बारे में ज़रूरी जानकारी।",
    faqs: [
      { q: "टूर पैकेज की कीमत कैसे पक्की करूँ?", a: "टूर पैकेज की दरें आपकी प्रस्थान तिथि, यात्रियों की संख्या, होटल की पसंद और चुने गए वाहन पर निर्भर करती हैं। बस अपनी यात्रा की तारीखों के साथ हमारे समन्वयकों को कॉल करें, हम आपको जाँचा हुआ, सब कुछ शामिल कोटेशन देंगे।" },
      { q: "वाहन किराये की कीमत कैसे तय होती है?", a: "वाहन किराये का कोटेशन कुल किलोमीटर, मार्ग, अवधि (दिनों की संख्या), टोल व पार्किंग परमिट और ड्राइवर भत्ते के आधार पर पारदर्शी तरीके से तय होता है। जल्दी और साफ़ कोटेशन के लिए अपना पिकअप स्थान और गंतव्य बताकर हमसे संपर्क करें।" },
      { q: "पिकअप स्थान कहाँ हैं?", a: "वाहन किराये और निजी टूर के लिए मुंबई, ठाणे, नवी मुंबई, पुणे और आसपास के क्षेत्रों में आपके घर, होटल, एयरपोर्ट या रेलवे स्टेशन से पिकअप की व्यवस्था हो सकती है। समूह टूर के लिए तय पिकअप स्थान प्रस्थान से पहले बताए जाते हैं।" },
      { q: "अष्टविनायक या तिरुपति जैसी तीर्थयात्राओं का समन्वय आप कैसे करते हैं?", a: "हम वरिष्ठ नागरिकों और परिवारों का पूरा ध्यान रखते हुए आध्यात्मिक यात्राएँ आराम से करवाते हैं। आरामदायक पड़ाव, स्वच्छ आवास और मंदिर मार्गों व परंपराओं के जानकार अनुभवी ड्राइवर की व्यवस्था करते हैं। मंदिर प्रवेश टिकट और दर्शन स्लॉट प्रस्थान से पहले हमारे समन्वयकों से सीधे पक्के कर लें।" },
      { q: "क्या मैं अभी ऑनलाइन सीटें आरक्षित कर सकता हूँ?", a: "ऑनलाइन डिजिटल भुगतान की सुविधा आगे के चरण में शुरू होगी। फ़िलहाल आप अपनी यात्रा पूछताछ ऑनलाइन भेज सकते हैं या सीधे हमें कॉल कर सकते हैं। हमारी टीम उपलब्धता की पुष्टि करके तुरंत आपका वाहन या सीटें आरक्षित करती है।" },
      { q: "आपके पास किस प्रकार के वाहन उपलब्ध हैं?", a: "हमारे वाहनों में टोयोटा इनोवा क्रिस्टा (6-7 सीटें), 17-सीटर, 20-सीटर और 26-सीटर एसी टेम्पो ट्रैवलर, साथ ही नीचे सामान रखने की जगह वाली 35-सीटर, 45-सीटर और 49-सीटर डीलक्स पर्यटक बसें शामिल हैं।" },
      { q: "आपकी रद्दीकरण और धनवापसी नीति क्या है?", a: "रद्दीकरण की शर्तें इस बात पर निर्भर करती हैं कि आप कब सूचना देते हैं और होटल/परमिट जैसी व्यवस्थाएँ कितनी पक्की हो चुकी हैं। अग्रिम भुगतान से पहले कृपया हमारा रद्दीकरण और धनवापसी नीति पृष्ठ देखें या अपने यात्रा समन्वयक से बात करें।" },
    ],
    stillTitle: "अब भी कोई सवाल है?",
    stillText: "आपकी यात्रा की ज़रूरतों में मदद के लिए हमारी टीम हमेशा उपलब्ध है।",
    call: (number) => `कॉल करें ${number}`,
    whatsapp: "व्हाट्सऐप",
  },
  {
    metaTitle: "वारंवार विचारले जाणारे प्रश्न",
    metaDescription: "श्री स्वामी ट्रॅव्हल्सचे टूर पॅकेज, वाहन भाडे, पिकअप ठिकाणे, बुकिंग आणि प्रवास नियोजनाबद्दलच्या प्रश्नांची उत्तरे.",
    eyebrow: "मदत आणि उत्तरे",
    title: "वारंवार विचारले जाणारे प्रश्न",
    copy: "आमचे टूर पॅकेज, वाहन भाडे, पिकअप व्यवस्था आणि बुकिंग प्रक्रियेबद्दल आवश्यक माहिती.",
    faqs: [
      { q: "टूर पॅकेजची किंमत कशी निश्चित करू?", a: "टूर पॅकेजचे दर तुमच्या प्रस्थानाच्या तारखा, प्रवाशांची संख्या, हॉटेलची आवड आणि निवडलेले वाहन यावर अवलंबून असतात. फक्त तुमच्या प्रवासाच्या तारखांसह आमच्या समन्वयकांना कॉल करा, आम्ही तुम्हाला तपासलेले, सर्व काही समाविष्ट असलेले कोटेशन देऊ." },
      { q: "वाहन भाड्याची किंमत कशी ठरते?", a: "वाहन भाड्याचे कोटेशन एकूण किलोमीटर, मार्ग, कालावधी (दिवसांची संख्या), टोल व पार्किंग परवाने आणि चालक भत्ता यांच्या आधारे पारदर्शकपणे ठरते. जलद आणि स्पष्ट कोटेशनसाठी तुमचे पिकअप ठिकाण आणि पर्यटनस्थळ सांगून आमच्याशी संपर्क साधा." },
      { q: "पिकअपची ठिकाणे कुठे आहेत?", a: "वाहन भाडे आणि खासगी टूरसाठी मुंबई, ठाणे, नवी मुंबई, पुणे आणि जवळपासच्या भागांत तुमचे घर, हॉटेल, विमानतळ किंवा रेल्वे स्टेशनवरून पिकअपची व्यवस्था करता येते. गट टूरसाठी ठरलेली पिकअप ठिकाणे प्रस्थानापूर्वी कळवली जातात." },
      { q: "अष्टविनायक किंवा तिरुपतीसारख्या तीर्थयात्रांचे नियोजन तुम्ही कसे करता?", a: "ज्येष्ठ नागरिक आणि कुटुंबांची पूर्ण काळजी घेऊन आम्ही आध्यात्मिक यात्रा सावकाश करतो. आरामदायी थांबे, स्वच्छ निवास आणि मंदिर मार्ग व परंपरांची माहिती असलेले अनुभवी चालक यांची व्यवस्था करतो. मंदिर प्रवेश तिकिटे आणि दर्शन स्लॉट प्रस्थानापूर्वी थेट आमच्या समन्वयकांकडून निश्चित करून घ्या." },
      { q: "मी आत्ता ऑनलाइन आसने आरक्षित करू शकतो का?", a: "ऑनलाइन डिजिटल पेमेंटची सुविधा पुढील टप्प्यात सुरू होईल. सध्या तुम्ही तुमची प्रवास चौकशी ऑनलाइन पाठवू शकता किंवा थेट आम्हाला कॉल करू शकता. आमची टीम उपलब्धता तपासून लगेच तुमचे वाहन किंवा आसने आरक्षित करते." },
      { q: "तुमच्याकडे कोणत्या प्रकारची वाहने उपलब्ध आहेत?", a: "आमच्या वाहनांमध्ये टोयोटा इनोव्हा क्रिस्टा (6-7 आसने), 17, 20 आणि 26 आसनी एसी टेम्पो ट्रॅव्हलर, तसेच खाली सामान ठेवण्याची जागा असलेल्या 35, 45 आणि 49 आसनी डिलक्स पर्यटक बसचा समावेश आहे." },
      { q: "तुमचे रद्दीकरण आणि परतावा धोरण काय आहे?", a: "रद्दीकरणाच्या अटी तुम्ही किती आधी कळवता आणि हॉटेल/परवाने यांसारख्या व्यवस्था किती निश्चित झाल्या आहेत यावर अवलंबून असतात. आगाऊ पेमेंट करण्यापूर्वी कृपया आमचे रद्दीकरण व परतावा धोरण पान पहा किंवा तुमच्या प्रवास समन्वयकाशी बोला." },
    ],
    stillTitle: "अजूनही काही प्रश्न आहे?",
    stillText: "तुमच्या प्रवासाच्या गरजांसाठी मदत करायला आमची टीम नेहमी उपलब्ध आहे.",
    call: (number) => `कॉल करा ${number}`,
    whatsapp: "व्हॉट्सअॅप",
  },
));
