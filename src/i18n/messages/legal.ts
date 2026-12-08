import { defineMessages } from "../language";
import { editable } from "@/i18n/editable";

type Page = { metaTitle: string; title: string; paragraphs: string[] };

export const legalMessages = editable("legal", defineMessages<{
  eyebrow: string;
  copy: string;
  terms: Page;
  privacy: Page;
  cancellation: Page;
  payment: Page;
  /** Heading above the booking terms on the Terms page. */
  bookingTermsHeading: string;
  seeAlso: string;
  paymentLink: string;
  cancellationLink: string;
}>(
  {
    eyebrow: "Policy Information",
    copy: "Please review the terms and operational guidelines for tour packages, vehicle bookings, and customer agreements with Shri Swami Travels.",
    terms: {
      metaTitle: "Terms and Conditions",
      title: "Terms & conditions",
      paragraphs: [
        "Terms for tours, vehicle rental, booking, payment, cancellation and customer responsibilities will be published after they are reviewed and approved by Shri Swami Travels.",
        "Please confirm the applicable terms with the travel team before making an arrangement.",
      ],
    },
    privacy: {
      metaTitle: "Privacy Policy",
      title: "Privacy policy",
      paragraphs: [
        "Shri Swami Travels is preparing its privacy policy. The final approved policy will explain what personal information is collected, why it is used, how long it is kept, and how customers can contact the business about their data.",
        "No online booking data is collected through this foundation website.",
      ],
    },
    cancellation: {
      metaTitle: "Cancellation and Refund Policy",
      title: "Cancellation & refund policy",
      paragraphs: [
        "A business-approved cancellation and refund policy is required before online booking can be enabled. Policies may vary by package, departure date, supplier commitments and payment status.",
        "Contact Shri Swami Travels directly to understand the cancellation terms applicable to your proposed trip.",
      ],
    },
    payment: {
      metaTitle: "Payment Policy",
      title: "Payment policy",
      paragraphs: ["Our payment terms for online booking are being finalised and will be published here once approved by Shri Swami Travels."],
    },
    bookingTermsHeading: "Booking terms",
    seeAlso: "See also:",
    paymentLink: "Payment policy",
    cancellationLink: "Cancellation & refund policy",
  },
  {
    eyebrow: "नीति जानकारी",
    copy: "कृपया श्री स्वामी ट्रैवल्स के टूर पैकेज, वाहन बुकिंग और ग्राहक समझौतों से जुड़े नियम और दिशानिर्देश देखें।",
    terms: {
      metaTitle: "नियम और शर्तें",
      title: "नियम और शर्तें",
      paragraphs: [
        "टूर, वाहन किराया, बुकिंग, भुगतान, रद्दीकरण और ग्राहक की ज़िम्मेदारियों से जुड़ी शर्तें श्री स्वामी ट्रैवल्स द्वारा जाँच और स्वीकृति के बाद प्रकाशित की जाएँगी।",
        "कोई भी व्यवस्था करने से पहले कृपया लागू शर्तें हमारी यात्रा टीम से पक्की कर लें।",
      ],
    },
    privacy: {
      metaTitle: "गोपनीयता नीति",
      title: "गोपनीयता नीति",
      paragraphs: [
        "श्री स्वामी ट्रैवल्स अपनी गोपनीयता नीति तैयार कर रहा है। अंतिम स्वीकृत नीति में बताया जाएगा कि कौन-सी व्यक्तिगत जानकारी ली जाती है, उसका उपयोग क्यों होता है, उसे कितने समय तक रखा जाता है और ग्राहक अपनी जानकारी के बारे में हमसे कैसे संपर्क कर सकते हैं।",
        "इस शुरुआती वेबसाइट के माध्यम से कोई ऑनलाइन बुकिंग जानकारी नहीं ली जाती।",
      ],
    },
    cancellation: {
      metaTitle: "रद्दीकरण और धनवापसी नीति",
      title: "रद्दीकरण और धनवापसी नीति",
      paragraphs: [
        "ऑनलाइन बुकिंग शुरू करने से पहले व्यवसाय द्वारा स्वीकृत रद्दीकरण और धनवापसी नीति ज़रूरी है। नीतियाँ पैकेज, प्रस्थान तिथि, आपूर्तिकर्ताओं की प्रतिबद्धताओं और भुगतान की स्थिति के अनुसार अलग हो सकती हैं।",
        "अपनी प्रस्तावित यात्रा पर लागू रद्दीकरण शर्तें जानने के लिए सीधे श्री स्वामी ट्रैवल्स से संपर्क करें।",
      ],
    },
    payment: {
      metaTitle: "भुगतान नीति",
      title: "भुगतान नीति",
      paragraphs: ["ऑनलाइन बुकिंग के लिए हमारी भुगतान शर्तें तय की जा रही हैं और श्री स्वामी ट्रैवल्स की स्वीकृति के बाद यहाँ प्रकाशित की जाएँगी।"],
    },
    bookingTermsHeading: "बुकिंग की शर्तें",
    seeAlso: "यह भी देखें:",
    paymentLink: "भुगतान नीति",
    cancellationLink: "रद्दीकरण और धनवापसी नीति",
  },
  {
    eyebrow: "धोरण माहिती",
    copy: "कृपया श्री स्वामी ट्रॅव्हल्सचे टूर पॅकेज, वाहन बुकिंग आणि ग्राहक करारांशी संबंधित नियम आणि मार्गदर्शक तत्त्वे पहा.",
    terms: {
      metaTitle: "नियम व अटी",
      title: "नियम व अटी",
      paragraphs: [
        "टूर, वाहन भाडे, बुकिंग, पेमेंट, रद्दीकरण आणि ग्राहकांच्या जबाबदाऱ्यांशी संबंधित अटी श्री स्वामी ट्रॅव्हल्सकडून तपासून मंजूर झाल्यानंतर प्रसिद्ध केल्या जातील.",
        "कोणतीही व्यवस्था करण्यापूर्वी कृपया लागू अटी आमच्या प्रवास टीमकडून निश्चित करून घ्या.",
      ],
    },
    privacy: {
      metaTitle: "गोपनीयता धोरण",
      title: "गोपनीयता धोरण",
      paragraphs: [
        "श्री स्वामी ट्रॅव्हल्स आपले गोपनीयता धोरण तयार करत आहे. अंतिम मंजूर धोरणात कोणती वैयक्तिक माहिती घेतली जाते, ती का वापरली जाते, किती काळ ठेवली जाते आणि ग्राहक आपल्या माहितीबद्दल आमच्याशी कसा संपर्क साधू शकतात हे स्पष्ट केले जाईल.",
        "या प्राथमिक वेबसाइटद्वारे कोणतीही ऑनलाइन बुकिंग माहिती घेतली जात नाही.",
      ],
    },
    cancellation: {
      metaTitle: "रद्दीकरण व परतावा धोरण",
      title: "रद्दीकरण व परतावा धोरण",
      paragraphs: [
        "ऑनलाइन बुकिंग सुरू करण्यापूर्वी व्यवसायाने मंजूर केलेले रद्दीकरण व परतावा धोरण आवश्यक आहे. धोरणे पॅकेज, प्रस्थानाची तारीख, पुरवठादारांच्या बांधिलकी आणि पेमेंटच्या स्थितीनुसार बदलू शकतात.",
        "तुमच्या प्रस्तावित प्रवासाला लागू असलेल्या रद्दीकरणाच्या अटी जाणून घेण्यासाठी थेट श्री स्वामी ट्रॅव्हल्सशी संपर्क साधा.",
      ],
    },
    payment: {
      metaTitle: "पेमेंट धोरण",
      title: "पेमेंट धोरण",
      paragraphs: ["ऑनलाइन बुकिंगसाठी आमच्या पेमेंटच्या अटी ठरवल्या जात आहेत आणि श्री स्वामी ट्रॅव्हल्सच्या मंजुरीनंतर येथे प्रसिद्ध केल्या जातील."],
    },
    bookingTermsHeading: "बुकिंगच्या अटी",
    seeAlso: "हेही पहा:",
    paymentLink: "पेमेंट धोरण",
    cancellationLink: "रद्दीकरण व परतावा धोरण",
  },
));
