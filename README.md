# ScamShield Live

**Spots a scam call while it is happening, and brings the family in before the money goes.**

Built at Hack The Future, DSATM. Theme: Cybersecurity & Digital Safety.

## Problem
In "digital arrest" and fake-bank scams, callers pose as officials, frighten people, isolate them from family and push them to pay. Checking the phone number does not help when the number is new or the call comes over WhatsApp.

## Solution
ScamShield Live listens to a call on speakerphone and looks at *what the caller is doing*, not who they say they are. It tracks six tactics: claiming authority, fear, isolation, urgency, asking for money, and asking for codes or access. As they add up, the whole screen turns from green to amber to red.

## Features
- Live microphone transcription in English, Hindi and Kannada
- A trained language model, run on the laptop, that scores each sentence for six tactics
- Highlights the exact phrase that raised concern
- Pairs a family phone by QR code, sounds an alarm there, and lets family send a message back
- Saves an evidence file in which each line's SHA-256 fingerprint depends on the line before it

## How it works
```mermaid
flowchart LR
  M[Microphone] --> S[Chrome speech recognition]
  T[Typed text or sample call] --> W
  S --> W[WebSocket server]
  W --> E[multilingual-e5-small sentence vectors]
  E --> C[Six trained tactic classifiers]
  C --> R[Risk engine]
  R --> H[Call screen]
  R --> F[Family phone]
  R --> L[Hash-chained evidence log]
```
1. `multilingual-e5-small` (open source, pre-trained) turns a sentence into 384 numbers that describe its meaning.
2. Six logistic-regression classifiers, which we trained on `data/train.tsv`, score the tactics. There is no keyword list.
3. The risk engine combines the evidence over the call. The tactic weights are our own judgement (see `lib/analyse.js`). No single tactic can reach red by itself.
4. To explain a result, we remove each three-word phrase in turn and highlight the one the model depended on most.

## Results
Reproduce with `npm run train` and `npm run evaluate`.

| Test | Result |
|---|---|
| 57 held-out sentences | macro F1 0.82, 1 false alarm in 25 normal sentences |
| 10 unseen scam calls | 9 raised a warning (4 red, 5 amber), 1 missed |
| 10 unseen normal calls | all 10 stayed green |

## Limitations
- The training and test sentences were written for this project and are not real call recordings, and the test sets are small. Real-world accuracy still has to be measured.
- Kannada and Hinglish have the least training data. The missed scam call was in Hinglish.
- Chrome's speech recognition may send audio to Google. Tactic detection itself runs locally. On-device speech recognition is the next step.
- The evidence fingerprint shows later edits only if someone kept the original fingerprint. The family phone displays the start of it.

## Run it
Needs Node.js 20+ and Google Chrome. The first start downloads the language model (about 118 MB), then it is cached.
```
npm install
npm start
```
Open http://localhost:3000. The family phone must be on the same Wi-Fi or hotspot.

## Tech stack
| Part | Technology |
|---|---|
| Interface | HTML, CSS, JavaScript |
| Server | Node.js, Express, WebSocket |
| Model | Transformers.js, multilingual-e5-small, our own logistic regression |
| Speech | Web Speech API |
| Sample call voices | AI-generated Indian voices from Kokoro-82M (open source), saved in `public/audio` |

## Team
[Add team names]
