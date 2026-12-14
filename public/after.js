// The verdict when a call is over: a window on screen, plus a system notification.
import { $, el } from './shared.js';
import { TYPES, ILLEGAL } from './words.js';

const TEXT = {
  en: {
    danger: ['That was likely a scam call', 'Please do not follow their instructions.', ['Do not send any money.', 'Do not share an OTP, PIN or password.', 'Do not install any app or open their links.', 'Already paid or shared a code? Call 1930 now.']],
    caution: ['That call was suspicious', 'Please do not act on it until you have checked.', ['Do not send money or share codes yet.', 'Call the real company on its official number.', 'Talk to someone you trust first.']],
    calm: ['No scam signs in that call', 'ScamShield can miss things, so stay careful.', ['Never share an OTP or PIN, whoever asks.']],
    none: ['I could not hear the caller', 'So I cannot say if that call was safe.', ['Do not send money or share codes because of it.']],
  },
  hi: {
    danger: ['यह धोखाधड़ी की कॉल लगती है', 'कृपया उनकी बात न मानें।', ['पैसे न भेजें।', 'ओटीपी, पिन या पासवर्ड न बताएं।', 'कोई ऐप न डालें, लिंक न खोलें।', 'पैसे या कोड दे दिए हैं? तुरंत 1930 पर कॉल करें।']],
    caution: ['यह कॉल संदिग्ध थी', 'जाँच किए बिना कुछ न करें।', ['अभी पैसे या कोड न दें।', 'कंपनी के असली नंबर पर फोन करें।', 'पहले किसी अपने से बात करें।']],
    calm: ['इस कॉल में धोखे के संकेत नहीं मिले', 'फिर भी सावधान रहें।', ['ओटीपी या पिन किसी को न बताएं।']],
    none: ['कॉलर की आवाज़ सुनाई नहीं दी', 'इसलिए नहीं कह सकते कि कॉल सुरक्षित थी।', ['इस कॉल के कारण पैसे या कोड न दें।']],
  },
  kn: {
    danger: ['ಇದು ಮೋಸದ ಕರೆ ಇರಬಹುದು', 'ದಯವಿಟ್ಟು ಅವರು ಹೇಳಿದಂತೆ ಮಾಡಬೇಡಿ.', ['ಹಣ ಕಳುಹಿಸಬೇಡಿ.', 'ಒಟಿಪಿ, ಪಿನ್, ಪಾಸ್‌ವರ್ಡ್ ಹೇಳಬೇಡಿ.', 'ಯಾವ ಆ್ಯಪ್ ಹಾಕಬೇಡಿ, ಲಿಂಕ್ ತೆರೆಯಬೇಡಿ.', 'ಹಣ ಅಥವಾ ಕೋಡ್ ಕೊಟ್ಟಿದ್ದೀರಾ? ಈಗಲೇ 1930 ಗೆ ಕರೆ ಮಾಡಿ.']],
    caution: ['ಈ ಕರೆ ಅನುಮಾನಾಸ್ಪದ', 'ಪರಿಶೀಲಿಸುವವರೆಗೆ ಏನೂ ಮಾಡಬೇಡಿ.', ['ಈಗ ಹಣ ಅಥವಾ ಕೋಡ್ ಕೊಡಬೇಡಿ.', 'ಕಂಪನಿಯ ಅಧಿಕೃತ ನಂಬರ್‌ಗೆ ಕರೆ ಮಾಡಿ.', 'ಮೊದಲು ನಂಬಿಕಸ್ಥರ ಜೊತೆ ಮಾತನಾಡಿ.']],
    calm: ['ಈ ಕರೆಯಲ್ಲಿ ಮೋಸದ ಲಕ್ಷಣ ಕಂಡಿಲ್ಲ', 'ಆದರೂ ಎಚ್ಚರವಾಗಿರಿ.', ['ಒಟಿಪಿ ಅಥವಾ ಪಿನ್ ಯಾರಿಗೂ ಹೇಳಬೇಡಿ.']],
    none: ['ಕರೆ ಮಾಡಿದವರ ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ', 'ಕರೆ ಸುರಕ್ಷಿತವೇ ಎಂದು ಹೇಳಲಾಗದು.', ['ಈ ಕರೆಯಿಂದಾಗಿ ಹಣ ಅಥವಾ ಕೋಡ್ ಕೊಡಬೇಡಿ.']],
  },
};
export const askToNotify = () => { if (window.Notification?.permission === 'default') Notification.requestPermission(); };

export function showVerdict({ level, kind, risk, lines }, lang) {
  const key = lines ? level : 'none', [title, body, todo] = kind === 'illegal' && key === 'danger' ? ILLEGAL[lang].after : TEXT[lang][key];
  const box = $('#after');
  box.dataset.level = key === 'none' ? 'caution' : level;
  $('#aftertitle').textContent = title; $('#aftertitle').lang = lang;
  $('#afterbody').textContent = body;
  $('#afterkind').textContent = level === 'calm' || !lines ? '' : `${TYPES[kind ?? 'unknown'][0]}. Risk ${risk} out of 100.`;
  $('#aftertodo').replaceChildren(...todo.map((t) => el('li', '', t)));
  $('#afterreport').hidden = !lines;
  if (!box.open) box.showModal();
  $('#afterdone').focus();
  if (window.Notification?.permission === 'granted') {
    const n = new Notification(`ScamShield: ${title}`, { body: `${body} ${todo[0]}`, tag: 'scamshield', requireInteraction: key === 'danger', lang });
    n.onclick = () => { window.focus(); n.close(); };
  }
}
$('#afterdone').onclick = () => $('#after').close();
