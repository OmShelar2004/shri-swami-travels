import type { PaymentErrorCode } from "@/features/payments/payment-errors";
import { defineMessages } from "../language";

type ErrorTexts = Record<PaymentErrorCode, string>;

/** Razorpay checkout button, and the payment success / failure pages. */
export const paymentMessages = defineMessages<{
  errors: ErrorTexts;
  payNow: (amount: string) => string;
  payBalance: (amount: string) => string;
  opening: string;
  verifying: string;
  closed: string;
  attemptFailed: string;
  checkoutUnavailable: string;
  network: string;
  testMode: string;
  secureNote: string;
  checkoutDescription: (reference: string) => string;
  success: {
    eyebrow: string;
    confirmedTitle: string;
    confirmedText: string;
    advanceTitle: string;
    advanceText: (balance: string, date: string) => string;
    processingTitle: string;
    processingText: string;
    reviewTitle: string;
    reviewText: string;
    genericTitle: string;
    genericText: string;
    reference: string;
    paid: string;
    viewBookings: string;
    home: string;
  };
  failure: {
    eyebrow: string;
    title: string;
    text: string;
    tryAgain: string;
    contact: string;
  };
}>(
  {
    errors: {
      UNAUTHENTICATED: "Please sign in to continue.",
      INVALID_REQUEST: "Please check the payment details and try again.",
      BOOKING_NOT_FOUND: "Booking not found.",
      PAYMENT_NOT_DUE: "There is no payment due for this booking right now.",
      SEAT_HOLD_EXPIRED: "Your seat hold has expired. Please start a new booking.",
      PAYMENT_NOT_VERIFIED: "We could not verify this payment. If money was taken, it will be confirmed automatically or refunded. Please contact us.",
      PAYMENT_NOT_COMPLETED: "The payment was not completed. Please try again.",
      PAYMENT_NEEDS_REVIEW: "We received your payment. Our team will confirm your seats and contact you shortly.",
      PAYMENTS_UNAVAILABLE: "Online payment is temporarily unavailable. Please call or message us on WhatsApp.",
    },
    payNow: (amount) => `Pay ${amount} now`,
    payBalance: (amount) => `Pay balance ${amount}`,
    opening: "Opening secure payment…",
    verifying: "Confirming your payment… please don’t close this page.",
    closed: "Payment window closed. You can try again while your seats are held.",
    attemptFailed: "That payment attempt did not go through. You can try again with another method.",
    checkoutUnavailable: "The payment window could not be opened. Please check your connection and try again.",
    network: "Network error. If money was taken, your booking will be confirmed automatically. Please check My bookings.",
    testMode: "Test mode: no real money will be charged.",
    secureNote: "Payments are processed securely by Razorpay (UPI, cards, net banking, wallets).",
    checkoutDescription: (reference) => `Booking ${reference}`,
    success: {
      eyebrow: "Payment received",
      confirmedTitle: "Your booking is confirmed",
      confirmedText: "Thank you! Your payment was received and your seats are confirmed. Our team will share pickup details before departure.",
      advanceTitle: "Advance received, seats secured",
      advanceText: (balance, date) => `Your seats are secured. Please pay the balance of ${balance} by ${date} from My bookings.`,
      processingTitle: "Confirming your payment",
      processingText: "Your payment is being confirmed. This usually takes a few seconds — refresh this page or check My bookings.",
      reviewTitle: "Payment received — our team will confirm",
      reviewText: "We received your payment, but your seat hold had run out. Our team will confirm your seats or arrange a full refund, and will contact you shortly.",
      genericTitle: "Payment status",
      genericText: "Open My bookings to see the latest status of your booking and payments.",
      reference: "Booking reference",
      paid: "Paid so far",
      viewBookings: "View my bookings",
      home: "Return home →",
    },
    failure: {
      eyebrow: "Payment not completed",
      title: "Your payment did not go through",
      text: "No booking was paid. If money was taken from your account, your booking will be confirmed automatically or the money refunded. You can try again from My bookings while your seats are held.",
      tryAgain: "Go to my bookings",
      contact: "Need help? Call or WhatsApp us.",
    },
  },
  {
    errors: {
      UNAUTHENTICATED: "आगे बढ़ने के लिए कृपया साइन इन करें।",
      INVALID_REQUEST: "कृपया भुगतान की जानकारी जाँचकर फिर से कोशिश करें।",
      BOOKING_NOT_FOUND: "बुकिंग नहीं मिली।",
      PAYMENT_NOT_DUE: "इस बुकिंग के लिए अभी कोई भुगतान बाकी नहीं है।",
      SEAT_HOLD_EXPIRED: "आपकी सीटों की होल्ड अवधि समाप्त हो गई है। कृपया नई बुकिंग शुरू करें।",
      PAYMENT_NOT_VERIFIED: "हम इस भुगतान की पुष्टि नहीं कर सके। अगर पैसे कटे हैं, तो बुकिंग अपने आप पक्की हो जाएगी या पैसे वापस कर दिए जाएँगे। कृपया हमसे संपर्क करें।",
      PAYMENT_NOT_COMPLETED: "भुगतान पूरा नहीं हुआ। कृपया फिर से कोशिश करें।",
      PAYMENT_NEEDS_REVIEW: "हमें आपका भुगतान मिल गया है। हमारी टीम आपकी सीटें पक्की करके जल्द ही आपसे संपर्क करेगी।",
      PAYMENTS_UNAVAILABLE: "ऑनलाइन भुगतान अभी उपलब्ध नहीं है। कृपया कॉल करें या व्हाट्सऐप पर संदेश भेजें।",
    },
    payNow: (amount) => `अभी ${amount} भुगतान करें`,
    payBalance: (amount) => `बाकी ${amount} भुगतान करें`,
    opening: "सुरक्षित भुगतान खुल रहा है…",
    verifying: "आपके भुगतान की पुष्टि हो रही है… कृपया यह पेज बंद न करें।",
    closed: "भुगतान विंडो बंद हो गई। सीटें होल्ड रहने तक आप फिर से कोशिश कर सकते हैं।",
    attemptFailed: "यह भुगतान प्रयास सफल नहीं हुआ। आप किसी दूसरे तरीके से फिर कोशिश कर सकते हैं।",
    checkoutUnavailable: "भुगतान विंडो नहीं खुल सकी। कृपया इंटरनेट कनेक्शन जाँचकर फिर कोशिश करें।",
    network: "नेटवर्क में समस्या। अगर पैसे कटे हैं, तो आपकी बुकिंग अपने आप पक्की हो जाएगी। कृपया मेरी बुकिंग देखें।",
    testMode: "टेस्ट मोड: कोई असली पैसा नहीं कटेगा।",
    secureNote: "भुगतान Razorpay द्वारा सुरक्षित रूप से होता है (UPI, कार्ड, नेट बैंकिंग, वॉलेट)।",
    checkoutDescription: (reference) => `बुकिंग ${reference}`,
    success: {
      eyebrow: "भुगतान प्राप्त हुआ",
      confirmedTitle: "आपकी बुकिंग पक्की हो गई है",
      confirmedText: "धन्यवाद! आपका भुगतान मिल गया है और आपकी सीटें पक्की हैं। प्रस्थान से पहले हमारी टीम पिकअप की जानकारी भेजेगी।",
      advanceTitle: "अग्रिम राशि मिली, सीटें सुरक्षित",
      advanceText: (balance, date) => `आपकी सीटें सुरक्षित हैं। कृपया बाकी ${balance} की राशि ${date} तक मेरी बुकिंग से भुगतान करें।`,
      processingTitle: "आपके भुगतान की पुष्टि हो रही है",
      processingText: "आपके भुगतान की पुष्टि हो रही है। इसमें आमतौर पर कुछ ही सेकंड लगते हैं — यह पेज रीफ़्रेश करें या मेरी बुकिंग देखें।",
      reviewTitle: "भुगतान मिला — हमारी टीम पुष्टि करेगी",
      reviewText: "हमें आपका भुगतान मिल गया, लेकिन आपकी सीटों की होल्ड अवधि समाप्त हो चुकी थी। हमारी टीम सीटें पक्की करेगी या पूरी राशि वापस करेगी, और जल्द ही आपसे संपर्क करेगी।",
      genericTitle: "भुगतान स्थिति",
      genericText: "अपनी बुकिंग और भुगतान की ताज़ा स्थिति देखने के लिए मेरी बुकिंग खोलें।",
      reference: "बुकिंग संदर्भ",
      paid: "अब तक भुगतान",
      viewBookings: "मेरी बुकिंग देखें",
      home: "होम पेज पर लौटें →",
    },
    failure: {
      eyebrow: "भुगतान पूरा नहीं हुआ",
      title: "आपका भुगतान सफल नहीं हुआ",
      text: "किसी बुकिंग का भुगतान नहीं हुआ। अगर आपके खाते से पैसे कटे हैं, तो बुकिंग अपने आप पक्की हो जाएगी या पैसे वापस कर दिए जाएँगे। सीटें होल्ड रहने तक आप मेरी बुकिंग से फिर कोशिश कर सकते हैं।",
      tryAgain: "मेरी बुकिंग पर जाएँ",
      contact: "मदद चाहिए? हमें कॉल या व्हाट्सऐप करें।",
    },
  },
  {
    errors: {
      UNAUTHENTICATED: "पुढे जाण्यासाठी कृपया साइन इन करा.",
      INVALID_REQUEST: "कृपया पेमेंटची माहिती तपासून पुन्हा प्रयत्न करा.",
      BOOKING_NOT_FOUND: "बुकिंग सापडले नाही.",
      PAYMENT_NOT_DUE: "या बुकिंगसाठी सध्या कोणतेही पेमेंट बाकी नाही.",
      SEAT_HOLD_EXPIRED: "तुमच्या सीट्सचा होल्ड कालावधी संपला आहे. कृपया नवीन बुकिंग सुरू करा.",
      PAYMENT_NOT_VERIFIED: "आम्ही या पेमेंटची खात्री करू शकलो नाही. पैसे कापले गेले असल्यास बुकिंग आपोआप निश्चित होईल किंवा पैसे परत केले जातील. कृपया आमच्याशी संपर्क साधा.",
      PAYMENT_NOT_COMPLETED: "पेमेंट पूर्ण झाले नाही. कृपया पुन्हा प्रयत्न करा.",
      PAYMENT_NEEDS_REVIEW: "आम्हाला तुमचे पेमेंट मिळाले आहे. आमची टीम तुमच्या सीट्स निश्चित करून लवकरच तुमच्याशी संपर्क साधेल.",
      PAYMENTS_UNAVAILABLE: "ऑनलाइन पेमेंट सध्या उपलब्ध नाही. कृपया कॉल करा किंवा व्हॉट्सअॅपवर संदेश पाठवा.",
    },
    payNow: (amount) => `आता ${amount} भरा`,
    payBalance: (amount) => `उर्वरित ${amount} भरा`,
    opening: "सुरक्षित पेमेंट उघडत आहे…",
    verifying: "तुमच्या पेमेंटची खात्री होत आहे… कृपया हे पेज बंद करू नका.",
    closed: "पेमेंट विंडो बंद झाली. सीट्स होल्ड असेपर्यंत तुम्ही पुन्हा प्रयत्न करू शकता.",
    attemptFailed: "हा पेमेंट प्रयत्न यशस्वी झाला नाही. तुम्ही दुसऱ्या पद्धतीने पुन्हा प्रयत्न करू शकता.",
    checkoutUnavailable: "पेमेंट विंडो उघडू शकली नाही. कृपया इंटरनेट कनेक्शन तपासून पुन्हा प्रयत्न करा.",
    network: "नेटवर्कमध्ये अडचण. पैसे कापले गेले असल्यास तुमचे बुकिंग आपोआप निश्चित होईल. कृपया माझी बुकिंग्स पहा.",
    testMode: "टेस्ट मोड: कोणतेही खरे पैसे कापले जाणार नाहीत.",
    secureNote: "पेमेंट Razorpay द्वारे सुरक्षितपणे होते (UPI, कार्ड, नेट बँकिंग, वॉलेट).",
    checkoutDescription: (reference) => `बुकिंग ${reference}`,
    success: {
      eyebrow: "पेमेंट मिळाले",
      confirmedTitle: "तुमचे बुकिंग निश्चित झाले आहे",
      confirmedText: "धन्यवाद! तुमचे पेमेंट मिळाले असून तुमच्या सीट्स निश्चित झाल्या आहेत. प्रस्थानापूर्वी आमची टीम पिकअपची माहिती पाठवेल.",
      advanceTitle: "आगाऊ रक्कम मिळाली, सीट्स सुरक्षित",
      advanceText: (balance, date) => `तुमच्या सीट्स सुरक्षित आहेत. कृपया उर्वरित ${balance} रक्कम ${date} पर्यंत माझी बुकिंग्समधून भरा.`,
      processingTitle: "तुमच्या पेमेंटची खात्री होत आहे",
      processingText: "तुमच्या पेमेंटची खात्री होत आहे. यासाठी साधारणपणे काही सेकंद लागतात — हे पेज रीफ्रेश करा किंवा माझी बुकिंग्स पहा.",
      reviewTitle: "पेमेंट मिळाले — आमची टीम खात्री करेल",
      reviewText: "आम्हाला तुमचे पेमेंट मिळाले, पण तुमच्या सीट्सचा होल्ड कालावधी संपला होता. आमची टीम सीट्स निश्चित करेल किंवा पूर्ण रक्कम परत करेल आणि लवकरच तुमच्याशी संपर्क साधेल.",
      genericTitle: "पेमेंट स्थिती",
      genericText: "तुमच्या बुकिंग आणि पेमेंटची ताजी स्थिती पाहण्यासाठी माझी बुकिंग्स उघडा.",
      reference: "बुकिंग संदर्भ",
      paid: "आतापर्यंत भरलेले",
      viewBookings: "माझी बुकिंग्स पहा",
      home: "मुख्य पानावर परत जा →",
    },
    failure: {
      eyebrow: "पेमेंट पूर्ण झाले नाही",
      title: "तुमचे पेमेंट यशस्वी झाले नाही",
      text: "कोणत्याही बुकिंगचे पेमेंट झाले नाही. तुमच्या खात्यातून पैसे कापले गेले असल्यास बुकिंग आपोआप निश्चित होईल किंवा पैसे परत केले जातील. सीट्स होल्ड असेपर्यंत तुम्ही माझी बुकिंग्समधून पुन्हा प्रयत्न करू शकता.",
      tryAgain: "माझी बुकिंग्स उघडा",
      contact: "मदत हवी आहे? आम्हाला कॉल किंवा व्हॉट्सअॅप करा.",
    },
  },
);

export function paymentErrorText(errors: ErrorTexts, code: unknown, fallback: string) {
  return typeof code === "string" && code in errors ? errors[code as PaymentErrorCode] : fallback;
}
