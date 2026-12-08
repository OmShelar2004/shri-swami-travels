import { defineMessages } from "../language";

/**
 * Customer-facing wording for published booking policies. Every number comes from the policy
 * document; these texts add no percentages, fees or promises of their own.
 */
export const policyTermsMessages = defineMessages(
  {
    paymentHeading: "Payment",
    payFullOk: "You can pay the full amount when you book.",
    payAdvance: (percent: number, rest: number, days: number) =>
      `Or pay a ${percent}% advance when you book and the remaining ${rest}% at least ${days} day${days === 1 ? "" : "s"} before departure.`,
    fullWithin: (days: number) => `Bookings made ${days} day${days === 1 ? "" : "s"} or less before departure must be paid in full.`,
    holdNote: (minutes: number) =>
      `Your seats are held for ${minutes} minutes while you pay. If payment is not completed in that time, the seats are released and the unpaid booking expires.`,
    inrNote: "All amounts are in Indian Rupees (INR) and are calculated by us, not by your browser.",
    cancellationHeading: "Cancellation by you",
    cancellationIntro:
      "Every cancellation request is reviewed by our team. Days are counted in India time (IST), from the day we receive your request to your original departure date. Refund percentages apply to the amount you have paid.",
    whenYouCancel: "When you cancel",
    refundColumn: "Refund",
    windowOrMore: (min: number) => `${min} days or more before departure`,
    windowDepartureDay: "On the departure day",
    windowExact: (days: number) => `${days} day${days === 1 ? "" : "s"} before departure`,
    windowRange: (min: number, max: number) => `${min}–${max} days before departure`,
    outcomeManual: "Reviewed case by case by our team",
    outcomePercent: (percent: number) => `${percent}% of the amount paid`,
    refundsHeading: "Refunds",
    refundApproval: "Every refund is checked and approved by our team before it is paid.",
    refundOriginal: "Refunds go back to your original payment method wherever possible.",
    refundTarget: (days: number) =>
      `We aim to process an approved refund within ${days} business day${days === 1 ? "" : "s"}. This is an estimate, not a guarantee; your bank may take longer.`,
    companyHeading: "If we cancel your trip",
    companyText: (alternativeOffered: boolean) =>
      `If Shri Swami Travels cancels your booking, the cancellation charges above do not apply. You can choose a full refund of everything you paid${alternativeOffered ? ", or move to an alternative departure if we offer one" : ""}. We will never make you accept travel credit instead of a refund.`,
    otherHeading: "Other terms",
    versionNote: (version: number, since: string | null) =>
      `Version ${version}${since ? `, in force since ${since}` : ""}. Some tours or departure dates can have their own terms. The terms shown at checkout, which are saved with your booking, are the ones that apply to you. Later changes do not affect bookings already made.`,
    contactBefore: "Please contact us to confirm the terms for your trip before booking.",
    contactLink: "Contact us",
  },
  {
    paymentHeading: "भुगतान",
    payFullOk: "बुकिंग के समय आप पूरी राशि चुका सकते हैं।",
    payAdvance: (percent, rest, days) =>
      `या बुकिंग के समय ${percent}% अग्रिम दें और बाकी ${rest}% प्रस्थान से कम से कम ${days} दिन पहले दें।`,
    fullWithin: (days) => `प्रस्थान से ${days} दिन या उससे कम पहले की गई बुकिंग का पूरा भुगतान करना होगा।`,
    holdNote: (minutes) =>
      `भुगतान करते समय आपकी सीटें ${minutes} मिनट तक होल्ड रहती हैं। अगर इस समय में भुगतान पूरा नहीं होता, तो सीटें छोड़ दी जाती हैं और बिना भुगतान वाली बुकिंग समाप्त हो जाती है।`,
    inrNote: "सभी राशियाँ भारतीय रुपये (INR) में हैं और हमारे द्वारा गिनी जाती हैं, आपके ब्राउज़र द्वारा नहीं।",
    cancellationHeading: "आपके द्वारा रद्दीकरण",
    cancellationIntro:
      "रद्द करने के हर अनुरोध की जाँच हमारी टीम करती है। दिन भारतीय समय (IST) में गिने जाते हैं, जिस दिन हमें आपका अनुरोध मिलता है उस दिन से आपकी मूल प्रस्थान तारीख तक। रिफ़ंड का प्रतिशत आपके द्वारा चुकाई गई राशि पर लागू होता है।",
    whenYouCancel: "आप कब रद्द करते हैं",
    refundColumn: "रिफ़ंड",
    windowOrMore: (min) => `प्रस्थान से ${min} दिन या उससे अधिक पहले`,
    windowDepartureDay: "प्रस्थान के दिन",
    windowExact: (days) => `प्रस्थान से ${days} दिन पहले`,
    windowRange: (min, max) => `प्रस्थान से ${min}–${max} दिन पहले`,
    outcomeManual: "हमारी टीम हर मामले को अलग से देखती है",
    outcomePercent: (percent) => `चुकाई गई राशि का ${percent}%`,
    refundsHeading: "रिफ़ंड",
    refundApproval: "हर रिफ़ंड देने से पहले हमारी टीम उसकी जाँच और स्वीकृति करती है।",
    refundOriginal: "जहाँ तक संभव हो, रिफ़ंड उसी तरीके से लौटाया जाता है जिससे आपने भुगतान किया था।",
    refundTarget: (days) =>
      `हम स्वीकृत रिफ़ंड को ${days} कार्य दिवसों के भीतर प्रोसेस करने का प्रयास करते हैं। यह एक अनुमान है, गारंटी नहीं; आपके बैंक को अधिक समय लग सकता है।`,
    companyHeading: "अगर हम आपकी यात्रा रद्द करते हैं",
    companyText: (alternativeOffered) =>
      `अगर श्री स्वामी ट्रैवल्स आपकी बुकिंग रद्द करता है, तो ऊपर दिए गए रद्दीकरण शुल्क लागू नहीं होते। आप चुकाई गई पूरी राशि का रिफ़ंड चुन सकते हैं${alternativeOffered ? ", या हमारे द्वारा दी गई किसी दूसरी प्रस्थान तारीख पर जा सकते हैं" : ""}। हम आपको रिफ़ंड के बदले ट्रैवल क्रेडिट लेने के लिए कभी मजबूर नहीं करेंगे।`,
    otherHeading: "अन्य शर्तें",
    versionNote: (version, since) =>
      `संस्करण ${version}${since ? `, ${since} से लागू` : ""}। कुछ टूर या प्रस्थान तारीखों की अपनी अलग शर्तें हो सकती हैं। चेकआउट के समय दिखाई गई शर्तें, जो आपकी बुकिंग के साथ सहेजी जाती हैं, वही आप पर लागू होती हैं। बाद के बदलाव पहले से की गई बुकिंग पर लागू नहीं होते।`,
    contactBefore: "बुकिंग से पहले अपनी यात्रा की शर्तें पक्की करने के लिए कृपया हमसे संपर्क करें।",
    contactLink: "संपर्क करें",
  },
  {
    paymentHeading: "पेमेंट",
    payFullOk: "बुकिंग करताना तुम्ही पूर्ण रक्कम भरू शकता.",
    payAdvance: (percent, rest, days) =>
      `किंवा बुकिंग करताना ${percent}% आगाऊ रक्कम भरा आणि उरलेले ${rest}% प्रस्थानाच्या किमान ${days} दिवस आधी भरा.`,
    fullWithin: (days) => `प्रस्थानाच्या ${days} दिवस किंवा त्याहून कमी आधी केलेल्या बुकिंगचे पूर्ण पेमेंट करावे लागेल.`,
    holdNote: (minutes) =>
      `तुम्ही पेमेंट करत असताना तुमची आसने ${minutes} मिनिटे होल्ड राहतात. त्या वेळेत पेमेंट पूर्ण न झाल्यास आसने सोडली जातात आणि पेमेंट न झालेली बुकिंग संपते.`,
    inrNote: "सर्व रकमा भारतीय रुपयांमध्ये (INR) आहेत आणि त्या आम्ही मोजतो, तुमचा ब्राउझर नाही.",
    cancellationHeading: "तुम्ही केलेले रद्दीकरण",
    cancellationIntro:
      "रद्द करण्याच्या प्रत्येक विनंतीची तपासणी आमची टीम करते. दिवस भारतीय वेळेनुसार (IST) मोजले जातात, आम्हाला तुमची विनंती मिळालेल्या दिवसापासून तुमच्या मूळ प्रस्थान तारखेपर्यंत. परताव्याची टक्केवारी तुम्ही भरलेल्या रकमेवर लागू होते.",
    whenYouCancel: "तुम्ही कधी रद्द करता",
    refundColumn: "परतावा",
    windowOrMore: (min) => `प्रस्थानाच्या ${min} दिवस किंवा अधिक आधी`,
    windowDepartureDay: "प्रस्थानाच्या दिवशी",
    windowExact: (days) => `प्रस्थानाच्या ${days} दिवस आधी`,
    windowRange: (min, max) => `प्रस्थानाच्या ${min}–${max} दिवस आधी`,
    outcomeManual: "आमची टीम प्रत्येक प्रकरण स्वतंत्रपणे तपासते",
    outcomePercent: (percent) => `भरलेल्या रकमेच्या ${percent}%`,
    refundsHeading: "परतावा",
    refundApproval: "प्रत्येक परतावा देण्यापूर्वी आमची टीम तो तपासते आणि मंजूर करते.",
    refundOriginal: "शक्य असेल तिथे परतावा तुम्ही ज्या पद्धतीने पेमेंट केले त्याच पद्धतीने परत केला जातो.",
    refundTarget: (days) =>
      `मंजूर परतावा ${days} कामकाजाच्या दिवसांत प्रक्रिया करण्याचा आमचा प्रयत्न असतो. हा अंदाज आहे, हमी नाही; तुमच्या बँकेला जास्त वेळ लागू शकतो.`,
    companyHeading: "आम्ही तुमची सहल रद्द केल्यास",
    companyText: (alternativeOffered) =>
      `श्री स्वामी ट्रॅव्हल्सने तुमची बुकिंग रद्द केल्यास वरील रद्दीकरण शुल्क लागू होत नाही. तुम्ही भरलेल्या संपूर्ण रकमेचा परतावा निवडू शकता${alternativeOffered ? ", किंवा आम्ही दिलेल्या दुसऱ्या प्रस्थान तारखेवर जाऊ शकता" : ""}. परताव्याऐवजी ट्रॅव्हल क्रेडिट घेण्याची सक्ती आम्ही तुमच्यावर कधीही करणार नाही.`,
    otherHeading: "इतर अटी",
    versionNote: (version, since) =>
      `आवृत्ती ${version}${since ? `, ${since} पासून लागू` : ""}. काही टूर किंवा प्रस्थान तारखांच्या स्वतःच्या वेगळ्या अटी असू शकतात. चेकआउटच्या वेळी दाखवलेल्या आणि तुमच्या बुकिंगसोबत जतन केलेल्या अटीच तुम्हाला लागू होतात. नंतरचे बदल आधी केलेल्या बुकिंगवर लागू होत नाहीत.`,
    contactBefore: "बुकिंगपूर्वी तुमच्या सहलीच्या अटी निश्चित करण्यासाठी कृपया आमच्याशी संपर्क साधा.",
    contactLink: "संपर्क साधा",
  },
);

/** The terms and cancellation part of a customer's booking page. */
export const bookingTermsMessages = defineMessages(
  {
    status: {
      REQUESTED: "Cancellation requested. Our team is reviewing it.",
      AWAITING_CUSTOMER_DECISION: "We had to cancel this trip. Please call or WhatsApp us to choose a full refund or the other date offered.",
      APPROVED: "Cancellation approved. Your refund is being arranged.",
      PROCESSING: "Cancellation approved. Your refund is being processed.",
      COMPLETED: "Cancellation completed.",
      REJECTED: "Your cancellation request was not approved. Please contact us if you have questions.",
      FAILED: "There was a problem with your refund. Our team will contact you.",
    } as Record<string, string>,
    inProgress: "Cancellation in progress.",
    received: (date: string) => `Received ${date}`,
    approvedRefund: (amount: string) => `Approved refund: ${amount}`,
    needToCancel: "Need to cancel?",
    cancelIntro:
      "We work out any refund from the terms below, counting days before departure in India time from when we receive your request. Our team reviews every request; nothing is cancelled until it is approved.",
    requestCancellation: "Request cancellation",
    whyCancel: "Why do you want to cancel?",
    sending: "Sending…",
    sendRequest: "Send cancellation request",
    keepBooking: "Keep my booking",
    requestFailed: "The request could not be sent. Please try again.",
    network: "Network error. Please check your bookings page before trying again.",
    cancelAfterPayment: "Online cancellation is available once a booking is paid. For anything else, please call or WhatsApp us.",
    termsHeading: "Your booking terms",
    acceptedNote: (version: number, date: string) =>
      `You accepted version ${version} of these terms on ${date}. Later changes to our terms do not apply to this booking.`,
    noSavedTerms: "This booking was made before booking terms were saved with each booking. Please contact us for the terms that apply.",
    loadFailed: "The booking terms could not be loaded. Please try again shortly.",
  },
  {
    status: {
      REQUESTED: "रद्द करने का अनुरोध भेजा गया। हमारी टीम इसकी जाँच कर रही है।",
      AWAITING_CUSTOMER_DECISION: "हमें यह यात्रा रद्द करनी पड़ी। पूरा रिफ़ंड या दी गई दूसरी तारीख चुनने के लिए कृपया हमें कॉल करें या व्हाट्सऐप करें।",
      APPROVED: "रद्दीकरण स्वीकृत हुआ। आपके रिफ़ंड की व्यवस्था की जा रही है।",
      PROCESSING: "रद्दीकरण स्वीकृत हुआ। आपका रिफ़ंड प्रोसेस किया जा रहा है।",
      COMPLETED: "रद्दीकरण पूरा हुआ।",
      REJECTED: "आपका रद्द करने का अनुरोध स्वीकृत नहीं हुआ। कोई सवाल हो तो कृपया हमसे संपर्क करें।",
      FAILED: "आपके रिफ़ंड में कोई समस्या आई। हमारी टीम आपसे संपर्क करेगी।",
    },
    inProgress: "रद्दीकरण जारी है।",
    received: (date) => `${date} को मिला`,
    approvedRefund: (amount) => `स्वीकृत रिफ़ंड: ${amount}`,
    needToCancel: "रद्द करना है?",
    cancelIntro:
      "हम नीचे दी गई शर्तों के अनुसार रिफ़ंड तय करते हैं, और दिन भारतीय समय में उस दिन से गिनते हैं जब हमें आपका अनुरोध मिलता है। हमारी टीम हर अनुरोध की जाँच करती है; स्वीकृति से पहले कुछ भी रद्द नहीं होता।",
    requestCancellation: "रद्द करने का अनुरोध करें",
    whyCancel: "आप क्यों रद्द करना चाहते हैं?",
    sending: "भेजा जा रहा है…",
    sendRequest: "रद्द करने का अनुरोध भेजें",
    keepBooking: "मेरी बुकिंग रखें",
    requestFailed: "अनुरोध नहीं भेजा जा सका। कृपया फिर से कोशिश करें।",
    network: "नेटवर्क की समस्या। दोबारा कोशिश करने से पहले कृपया अपनी बुकिंग का पेज देख लें।",
    cancelAfterPayment: "भुगतान के बाद बुकिंग ऑनलाइन रद्द की जा सकती है। बाकी किसी भी चीज़ के लिए कृपया हमें कॉल करें या व्हाट्सऐप करें।",
    termsHeading: "आपकी बुकिंग की शर्तें",
    acceptedNote: (version, date) =>
      `आपने इन शर्तों का संस्करण ${version} ${date} को स्वीकार किया था। हमारी शर्तों में बाद के बदलाव इस बुकिंग पर लागू नहीं होते।`,
    noSavedTerms: "यह बुकिंग उस समय की है जब हर बुकिंग के साथ शर्तें सहेजी नहीं जाती थीं। लागू शर्तों के लिए कृपया हमसे संपर्क करें।",
    loadFailed: "बुकिंग की शर्तें लोड नहीं हो सकीं। कृपया थोड़ी देर बाद फिर से कोशिश करें।",
  },
  {
    status: {
      REQUESTED: "रद्द करण्याची विनंती पाठवली. आमची टीम ती तपासत आहे.",
      AWAITING_CUSTOMER_DECISION: "आम्हाला ही सहल रद्द करावी लागली. पूर्ण परतावा किंवा दिलेली दुसरी तारीख निवडण्यासाठी कृपया आम्हाला कॉल किंवा व्हॉट्सअॅप करा.",
      APPROVED: "रद्दीकरण मंजूर झाले. तुमच्या परताव्याची व्यवस्था केली जात आहे.",
      PROCESSING: "रद्दीकरण मंजूर झाले. तुमचा परतावा प्रक्रियेत आहे.",
      COMPLETED: "रद्दीकरण पूर्ण झाले.",
      REJECTED: "तुमची रद्द करण्याची विनंती मंजूर झाली नाही. काही प्रश्न असल्यास कृपया आमच्याशी संपर्क साधा.",
      FAILED: "तुमच्या परताव्यात अडचण आली. आमची टीम तुमच्याशी संपर्क साधेल.",
    },
    inProgress: "रद्दीकरण सुरू आहे.",
    received: (date) => `${date} रोजी मिळाली`,
    approvedRefund: (amount) => `मंजूर परतावा: ${amount}`,
    needToCancel: "रद्द करायचे आहे?",
    cancelIntro:
      "आम्ही खालील अटींनुसार परतावा ठरवतो आणि आम्हाला तुमची विनंती मिळाल्यापासून प्रस्थानापर्यंतचे दिवस भारतीय वेळेनुसार मोजतो. आमची टीम प्रत्येक विनंती तपासते; मंजुरीशिवाय काहीही रद्द होत नाही.",
    requestCancellation: "रद्द करण्याची विनंती करा",
    whyCancel: "तुम्हाला का रद्द करायचे आहे?",
    sending: "पाठवत आहोत…",
    sendRequest: "रद्द करण्याची विनंती पाठवा",
    keepBooking: "माझी बुकिंग ठेवा",
    requestFailed: "विनंती पाठवता आली नाही. कृपया पुन्हा प्रयत्न करा.",
    network: "नेटवर्कची अडचण. पुन्हा प्रयत्न करण्यापूर्वी कृपया तुमचे बुकिंग पेज तपासा.",
    cancelAfterPayment: "पेमेंट झाल्यानंतर बुकिंग ऑनलाइन रद्द करता येते. इतर कशासाठीही कृपया आम्हाला कॉल किंवा व्हॉट्सअॅप करा.",
    termsHeading: "तुमच्या बुकिंगच्या अटी",
    acceptedNote: (version, date) =>
      `तुम्ही या अटींची आवृत्ती ${version} ${date} रोजी स्वीकारली. आमच्या अटींमधील नंतरचे बदल या बुकिंगला लागू होत नाहीत.`,
    noSavedTerms: "ही बुकिंग प्रत्येक बुकिंगसोबत अटी जतन होण्यापूर्वी केलेली आहे. लागू अटींसाठी कृपया आमच्याशी संपर्क साधा.",
    loadFailed: "बुकिंगच्या अटी लोड होऊ शकल्या नाहीत. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.",
  },
);
