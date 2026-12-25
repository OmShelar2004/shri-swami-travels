import { defineMessages } from "../language";

type KindText = { subject: (reference: string) => string; title: string; intro: string };

/** Emails sent to the customer once a payment secures or confirms their booking. */
export const bookingEmailMessages = defineMessages<{
  confirmed: KindText;
  advance: KindText;
  greeting: (name: string) => string;
  reference: string;
  tour: string;
  tourFallback: string;
  departureDate: string;
  travellers: string;
  pickup: string;
  amountPaid: string;
  balanceDue: string;
  payBy: string;
  viewTicket: string;
  viewAndPay: string;
  nextStep: string;
  help: (phone: string) => string;
}>(
  {
    confirmed: {
      subject: (reference) => `Booking confirmed: ${reference}`,
      title: "Your booking is confirmed",
      intro: "Thank you for booking with us. We have received your full payment and your seats are confirmed.",
    },
    advance: {
      subject: (reference) => `Advance received, seats secured: ${reference}`,
      title: "Advance received, seats secured",
      intro: "Thank you for booking with us. We have received your advance and your seats are secured. Please pay the balance by the date below.",
    },
    greeting: (name) => `Dear ${name},`,
    reference: "Booking reference",
    tour: "Tour",
    tourFallback: "Tour booking",
    departureDate: "Departure date",
    travellers: "Travellers",
    pickup: "Pickup point",
    amountPaid: "Amount paid",
    balanceDue: "Balance due",
    payBy: "Pay balance by",
    viewTicket: "View your ticket",
    viewAndPay: "View booking and pay balance",
    nextStep: "Our team will share pickup details before departure. Please keep your booking reference handy on the day of travel.",
    help: (phone) => `Questions? Call or WhatsApp us on ${phone}.`,
  },
  {
    confirmed: {
      subject: (reference) => `बुकिंग पक्की हो गई: ${reference}`,
      title: "आपकी बुकिंग पक्की हो गई है",
      intro: "हमारे साथ बुकिंग करने के लिए धन्यवाद। आपका पूरा भुगतान मिल गया है और आपकी सीटें पक्की हैं।",
    },
    advance: {
      subject: (reference) => `अग्रिम राशि मिली, सीटें सुरक्षित: ${reference}`,
      title: "अग्रिम राशि मिली, सीटें सुरक्षित",
      intro: "हमारे साथ बुकिंग करने के लिए धन्यवाद। आपकी अग्रिम राशि मिल गई है और आपकी सीटें सुरक्षित हैं। कृपया बकाया राशि नीचे दी गई तारीख तक चुका दें।",
    },
    greeting: (name) => `प्रिय ${name},`,
    reference: "बुकिंग संदर्भ",
    tour: "टूर",
    tourFallback: "टूर बुकिंग",
    departureDate: "प्रस्थान तिथि",
    travellers: "यात्री",
    pickup: "पिकअप स्थान",
    amountPaid: "भुगतान की गई राशि",
    balanceDue: "बकाया राशि",
    payBy: "भुगतान की अंतिम तिथि",
    viewTicket: "अपना टिकट देखें",
    viewAndPay: "बुकिंग देखें और बकाया चुकाएँ",
    nextStep: "प्रस्थान से पहले हमारी टीम पिकअप की जानकारी भेजेगी। यात्रा के दिन अपना बुकिंग संदर्भ पास रखें।",
    help: (phone) => `कोई सवाल? ${phone} पर कॉल या व्हाट्सऐप करें।`,
  },
  {
    confirmed: {
      subject: (reference) => `बुकिंग निश्चित झाले: ${reference}`,
      title: "तुमचे बुकिंग निश्चित झाले आहे",
      intro: "आमच्याकडे बुकिंग केल्याबद्दल धन्यवाद. तुमचे पूर्ण पेमेंट मिळाले आहे आणि तुमच्या सीट्स निश्चित झाल्या आहेत.",
    },
    advance: {
      subject: (reference) => `आगाऊ रक्कम मिळाली, सीट्स सुरक्षित: ${reference}`,
      title: "आगाऊ रक्कम मिळाली, सीट्स सुरक्षित",
      intro: "आमच्याकडे बुकिंग केल्याबद्दल धन्यवाद. तुमची आगाऊ रक्कम मिळाली आहे आणि तुमच्या सीट्स सुरक्षित आहेत. कृपया बाकी रक्कम खाली दिलेल्या तारखेपर्यंत भरा.",
    },
    greeting: (name) => `प्रिय ${name},`,
    reference: "बुकिंग संदर्भ",
    tour: "टूर",
    tourFallback: "टूर बुकिंग",
    departureDate: "प्रस्थान तारीख",
    travellers: "प्रवासी",
    pickup: "पिकअप ठिकाण",
    amountPaid: "भरलेली रक्कम",
    balanceDue: "बाकी रक्कम",
    payBy: "बाकी रक्कम भरण्याची अंतिम तारीख",
    viewTicket: "तुमचे तिकीट पहा",
    viewAndPay: "बुकिंग पहा आणि बाकी रक्कम भरा",
    nextStep: "प्रस्थानापूर्वी आमची टीम पिकअपची माहिती पाठवेल. प्रवासाच्या दिवशी तुमचा बुकिंग संदर्भ जवळ ठेवा.",
    help: (phone) => `काही प्रश्न? ${phone} वर कॉल किंवा व्हॉट्सअॅप करा.`,
  },
);
