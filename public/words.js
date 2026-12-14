// Guidance a worried person reads, in the language of the call.
export const SAY = {
  en: {
    ready: ['Ready when you are', 'Put the call on speaker, then start listening.'],
    calm: ['Nothing suspicious so far', 'Keep talking. I am checking every sentence.'],
    caution: ['Be careful with this caller', 'Do not share codes or send money. Ask someone you trust.'],
    danger: ['This looks like a scam. Hang up', 'Do not pay and do not share any code. Hang up and call 1930, the cybercrime helpline.'],
    back: 'Say this to the caller',
  },
  hi: {
    ready: ['शुरू करने के लिए तैयार', 'कॉल को स्पीकर पर रखें और सुनना शुरू करें।'],
    calm: ['अभी तक सब ठीक है', 'बात करते रहिए। हर वाक्य की जाँच हो रही है।'],
    caution: ['इस कॉलर से सावधान रहें', 'कोड न बताएं, पैसे न भेजें। किसी अपने से पूछें।'],
    danger: ['यह धोखा लगता है। फोन काट दें', 'पैसे या कोड न दें। फोन काटें और साइबर हेल्पलाइन 1930 पर कॉल करें।'],
    back: 'कॉलर से यह कहें',
  },
  kn: {
    ready: ['ಶುರು ಮಾಡಲು ಸಿದ್ಧ', 'ಕರೆಯನ್ನು ಸ್ಪೀಕರ್‌ನಲ್ಲಿ ಇಟ್ಟು ಆಲಿಸಲು ಶುರು ಮಾಡಿ.'],
    calm: ['ಇಲ್ಲಿಯವರೆಗೆ ಎಲ್ಲಾ ಸರಿ ಇದೆ', 'ಮಾತನಾಡಿ. ಪ್ರತಿ ವಾಕ್ಯವನ್ನೂ ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ.'],
    caution: ['ಈ ಕರೆಯ ಬಗ್ಗೆ ಎಚ್ಚರ', 'ಕೋಡ್ ಹೇಳಬೇಡಿ, ಹಣ ಕಳುಹಿಸಬೇಡಿ. ನಂಬಿಕಸ್ಥರನ್ನು ಕೇಳಿ.'],
    danger: ['ಇದು ಮೋಸ ಇರಬಹುದು. ಫೋನ್ ಕಟ್ ಮಾಡಿ', 'ಹಣ ಅಥವಾ ಕೋಡ್ ಕೊಡಬೇಡಿ. ಫೋನ್ ಕಟ್ ಮಾಡಿ 1930 ಸಹಾಯವಾಣಿಗೆ ಕರೆ ಮಾಡಿ.'],
    back: 'ಕರೆ ಮಾಡಿದವರಿಗೆ ಹೀಗೆ ಹೇಳಿ',
  },
};
// Scam type -> name, and one safe sentence that calls the bluff.
export const TYPES = {
  arrest: ['Digital arrest scam', { en: 'I will come to the police station myself. Which one is it?', hi: 'मैं खुद पुलिस थाने आऊँगा। कौन सा थाना है?', kn: 'ನಾನೇ ಪೊಲೀಸ್ ಠಾಣೆಗೆ ಬರುತ್ತೇನೆ. ಯಾವ ಠಾಣೆ?' }],
  bank: ['Bank or KYC scam', { en: 'I will call the number on my card and check.', hi: 'मैं अपने कार्ड पर लिखे नंबर पर फोन करके पूछूँगा।', kn: 'ನನ್ನ ಕಾರ್ಡ್ ಮೇಲಿನ ನಂಬರ್‌ಗೆ ಕರೆ ಮಾಡಿ ಕೇಳುತ್ತೇನೆ.' }],
  courier: ['Courier scam', { en: 'Give me the tracking number. I will ask the company.', hi: 'ट्रैकिंग नंबर दीजिए। मैं कंपनी से पूछूँगा।', kn: 'ಟ್ರ್ಯಾಕಿಂಗ್ ನಂಬರ್ ಕೊಡಿ. ಕಂಪನಿಯನ್ನು ಕೇಳುತ್ತೇನೆ.' }],
  utility: ['Bill or connection scam', { en: 'I only pay bills in the official app.', hi: 'मैं बिल सिर्फ ऑफिशियल ऐप में भरता हूँ।', kn: 'ನಾನು ಅಧಿಕೃತ ಆ್ಯಪ್‌ನಲ್ಲಿ ಮಾತ್ರ ಬಿಲ್ ಕಟ್ಟುತ್ತೇನೆ.' }],
  job: ['Job scam', { en: 'A real job never asks me to pay first.', hi: 'असली नौकरी पहले पैसे नहीं माँगती।', kn: 'ನಿಜವಾದ ಕೆಲಸ ಮೊದಲು ಹಣ ಕೇಳುವುದಿಲ್ಲ.' }],
  family: ['Fake emergency scam', { en: 'I will call them on their own number first.', hi: 'पहले मैं उनके अपने नंबर पर फोन करूँगा।', kn: 'ಮೊದಲು ಅವರ ಸ್ವಂತ ನಂಬರ್‌ಗೆ ಕರೆ ಮಾಡುತ್ತೇನೆ.' }],
  tech: ['Tech support scam', { en: 'I will not install anything or share my screen.', hi: 'मैं कोई ऐप नहीं डालूँगा, स्क्रीन भी शेयर नहीं करूँगा।', kn: 'ನಾನು ಯಾವ ಆ್ಯಪ್ ಹಾಕುವುದಿಲ್ಲ, ಸ್ಕ್ರೀನ್ ಹಂಚುವುದಿಲ್ಲ.' }],
  prize: ['Prize or investment scam', { en: 'I do not pay to receive a prize.', hi: 'इनाम लेने के लिए मैं पैसे नहीं देता।', kn: 'ಬಹುಮಾನಕ್ಕಾಗಿ ನಾನು ಹಣ ಕೊಡುವುದಿಲ್ಲ.' }],
  blackmail: ['Blackmail', { en: 'I am not paying. I am reporting this to 1930.', hi: 'मैं पैसे नहीं दूँगा। मैं 1930 पर शिकायत कर रहा हूँ।', kn: 'ನಾನು ಹಣ ಕೊಡುವುದಿಲ್ಲ. 1930 ಗೆ ದೂರು ಕೊಡುತ್ತೇನೆ.' }],
  unknown: ['Suspicious call', { en: 'I will check this myself and call back.', hi: 'मैं खुद पता करके वापस फोन करूँगा।', kn: 'ನಾನೇ ಪರಿಶೀಲಿಸಿ ವಾಪಸ್ ಕರೆ ಮಾಡುತ್ತೇನೆ.' }],
};
