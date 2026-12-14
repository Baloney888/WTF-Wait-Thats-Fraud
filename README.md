# ScamShield Live

**Spots a scam call while it is happening, and brings the family in before the money goes.**

Built at Hack The Future, DSATM. Theme: Cybersecurity & Digital Safety.

## Problem
In "digital arrest" and fake-bank scams, callers pose as officials, frighten people, isolate them from family and push them to pay. Checking the phone number does not help when the number is new or the call comes over WhatsApp.

## Solution
ScamShield Live listens to a call on speakerphone and looks at *what the caller is doing*, not who they say they are. It tracks six scam tactics (claiming authority, fear, isolation, urgency, asking for money, and asking for codes or access) and requests to do something illegal, including street slang such as "ganja leke aa". As they add up, the whole screen turns from green to amber to red.

## Features
**Before a call**
- Practice: hear realistic calls, hang up when you spot the scam, and compare yourself with ScamShield

**During a call**
- Real calls from another phone's browser, with only the caller's voice being checked
- Live transcription in English, Hindi and Kannada with Sarvam, even when they are mixed
- Gemini rereads the conversation in the background, explains slang and hints in plain English, and can add evidence
- Scores each sentence for seven signs and highlights the phrase that raised concern
- Names the likely type of scam and gives one safe sentence to say back
- Speaks the warning aloud, with guidance on screen in the chosen language
- Pairs a family phone by QR code, sounds an alarm there, and lets family reply

**After a call**
- A notification with the verdict and what not to do, on the laptop and the family phone
- Report with a risk timeline that shows how early the warning came
- Complaint draft for cybercrime.gov.in, filled in from the call
- Transcript in which each line's SHA-256 fingerprint depends on the line before it

## How it works
```mermaid
flowchart LR
  M[Microphone or caller's phone] --> S[Sarvam Saaras v4, or Chrome without a key]
  T[Typed text or sample call] --> W
  S --> W[WebSocket server]
  W --> E[multilingual-e5-small sentence vectors]
  E --> C[Seven trained classifiers]
  C --> R[Risk engine]
  W --> G[Gemini reads the whole conversation] --> R
  R --> H[Call screen]
  R --> F[Family phone]
  R --> L[Hash-chained evidence log]
```
1. `multilingual-e5-small` (open source, pre-trained) turns a sentence into 384 numbers that describe its meaning.
2. Seven logistic-regression classifiers, which we trained on `data/train.tsv` and `data/slang.tsv`, score the signs. There is no keyword list.
3. The risk engine combines the evidence over the call. The tactic weights are our own judgement (see `lib/analyse.js`). No single scam tactic can reach red by itself. A clear request for something illegal can.
4. A second small classifier, trained on `data/types.tsv`, names the kind of scam. If it is unsure it says nothing.
5. The local result appears first. Gemini then reads the conversation so far and can add evidence, with a one-sentence reason. Its answer must point to a real line, and it can never hide a scam sign. The only thing it may clear is a mistaken drug alarm. If it is slow or offline, the local result stands.
6. To explain a result, we remove each three-word phrase in turn and highlight the one the model depended on most.

## Results
Reproduce with `npm run train` and `npm run evaluate`.

| Test | Result |
|---|---|
| **20 new calls, scored once after training was frozen** (`data/calls3.json`) | **8 of 10 scams raised a warning (1 red, 7 amber). 9 of 10 normal calls stayed green** |
| 40 development calls (`calls.json`, `calls2.json`) | 20 of 20 scams warned, 18 of 20 normal calls green. We used these to improve the model, so they overstate accuracy |
| 57 test sentences | macro F1 0.83, 3 false alarms in 25 normal sentences. Also seen during development |
| 10 slang sentences (`data/slang-test.tsv`) | 9 correct. It wrongly flags "the hostel warned students about ganja" |
| Scam type | 64 of 72 correct in cross-validation |

The results above are for the local model alone. We have not measured Sarvam or Gemini separately.

## Limitations
- The local model can mistake talk *about* drugs, or "a coke and chips", for a request.
- The training and test sentences were written for this project and are not real call recordings, and the test sets are small. Real-world accuracy still has to be measured.
- Missed in the final test: a vague blackmail call and a Hinglish credit-card call. A laptop repair call turned amber.
- Kannada and Hinglish have the least training data. The scam type is sometimes wrong, mostly on Hinglish calls.
- Privacy: with keys added, the caller's speech is sent to Sarvam and the transcript to Gemini. Without keys, Chrome's speech recognition may send audio to Google. The local detection never leaves the laptop. Callers should be told, and on-device speech recognition is the next step.
- The evidence fingerprint shows later edits only if someone kept the original fingerprint. The family phone displays the start of it.

## Run it
Needs Node.js 20+ and Google Chrome. The first start downloads the language model (about 118 MB), then it is cached.
```
npm install
npm start
```
Optional: create a file called `.env` with your keys, then run `npm run check` to test them. Keys stay on the server and are ignored by git.
```
GEMINI_API_KEY=
SARVAM_API_KEY=
```
Open http://localhost:3000. Calls from a phone use https://[laptop address]:3443 with a certificate made on the laptop, so the phone shows a privacy warning the first time. The family phone must be on the same Wi-Fi or hotspot.

## Tech stack
| Part | Technology |
|---|---|
| Interface | HTML, CSS, JavaScript |
| Server | Node.js, Express, WebSocket |
| Model | Transformers.js, multilingual-e5-small, our own logistic regression |
| Speech | Sarvam Saaras v4, with the Web Speech API as backup |
| Context and slang | Gemini 3.1 Flash-Lite, with other Gemini models as backup |
| Calls | Live audio through our own server (Web Audio, HTTPS and WebSocket) |
| Sample call voices | AI-generated Indian voices from Kokoro-82M (open source), saved in `public/audio` |

## Team
[Add team names]
