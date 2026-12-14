# Demo script (3 minutes)

**Before you start:** run `npm start`, open http://localhost:3000 in Chrome, allow the microphone, pair the phone and tap "Turn on alarm". Press "New call".

| Time | Do | Say |
|---|---|---|
| 0:00 | Green screen | "Imagine your grandmother gets a call. He says he is from the CBI. He says don't hang up, and don't tell your family." |
| 0:20 | Press Start listening, give the judge the caller's role | "Please try to scam me, in your own words. English, Hindi or Kannada." |
| 0:50 | Screen turns amber, then red | "It isn't matching keywords. It recognises the tactic, and highlights the phrase that gave it away." |
| 1:15 | Hold up the family phone, tap "Tell them to hang up" | "Her son's phone just raised the alarm. He can reach her before the money goes." |
| 1:40 | Press Play sample bank call | "A real bank call stays green, even though it mentions PIN and OTP." |
| 2:10 | Press Save evidence | "Each line is chained by its fingerprint, so she has a record when she calls 1930." |
| 2:30 | Close | "On 10 normal calls it had never seen, it raised zero false alarms. On 10 scams, it warned on 9. Next: speech recognition on the device itself." |

**If the microphone or internet fails:** type the judge's sentence in the box, or press Play sample scam call. Both use the same model.

## Likely questions
- **Is it hard coded?** No. Type any sentence. Open `data/train.tsv`, `train.js` and run `npm run evaluate` live.
- **Did you train the AI?** We trained the six tactic classifiers. The sentence model underneath is open source and pre-trained.
- **Where is the data from?** We wrote it for this project, based on known scam patterns. Real recordings with consent are the next step.
- **What does it get wrong?** It missed 1 of 10 test scams, in Hinglish. That is where we need more data.
- **Privacy?** Detection runs on the laptop and nothing is stored on a server. Chrome's speech service may process audio online, and we want to replace it.
- **Doesn't this exist already?** Some phones have scam detection for normal calls. This works on any call on speaker, including WhatsApp, explains why, and involves the family.
- **How did you build it?** We used an AI coding assistant, and we can walk you through every part.
