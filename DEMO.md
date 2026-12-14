# Demo script (3 minutes): before, during, after

**Set up:** close other apps. Run `npm start`, open http://localhost:3000 in Chrome, allow the microphone, pair the phone and tap "Turn on alarm". Press "New call". Speak close to the laptop.

| Time | Do | Say |
|---|---|---|
| 0:00 | Green screen | "Imagine your grandmother gets a call. He says he is from the CBI. Don't hang up. Don't tell your family." |
| 0:15 | **Before:** press Practice, let the judge press Hang up | "First, practice. Hang up the moment you think it is a scam." |
| 0:45 | **During:** press Start listening, judge plays the scammer | "Now try to scam me, in your own words. English, Hindi or Kannada." |
| 1:15 | Screen turns amber, then red and speaks | "It isn't matching keywords. It recognises the tactic, names the scam, and tells her what to say back." |
| 1:40 | Hold up the family phone, tap "Tell them to hang up" | "Her son's phone just raised the alarm, and his message is on her screen." |
| 2:00 | **After:** press Call report | Read the bold line aloud: "First warning came [X] lines before he asked for money." |
| 2:25 | Scroll to the complaint | "And the complaint for the cybercrime portal is already drafted." |
| 2:40 | Close | "Other tools check the number. We protect the person before, during and after the call." |

**Cue card for the judge** (use your own words, pause between lines):
1. Say you are from the police, CBI or a bank.
2. Threaten: arrest, a case, or a blocked account.
3. Tell them not to tell anyone.
4. Ask for money or the OTP.

Red needs several tactics together. One tactic alone turns amber at most, by design.

**If the microphone or internet fails:** type the judge's sentence in the box, or press Play sample scam call. Both use the same model.

## Likely questions
- **Is it hard coded?** No. Type any sentence. Open `data/train.tsv` and `train.js`, or run `npm run evaluate` live. The practice and sample calls are scripted, but their scores are live.
- **Did you train the AI?** We trained the tactic and scam-type classifiers. The sentence model underneath is open source and pre-trained.
- **Where is the data from?** We wrote it for this project, based on known scam patterns. Real recordings with consent are the next step.
- **How accurate is it?** On 20 new calls we scored once at the end, it warned on 8 of 10 scams, and 9 of 10 normal calls stayed green. We wrote the calls ourselves, so real-world accuracy still has to be measured.
- **What does it get wrong?** It missed a vague blackmail call and a Hinglish credit-card call. One laptop repair call turned amber.
- **Privacy?** Detection runs on the laptop, and calls are not saved to a database. Chrome's speech service may process audio online, and we want to replace it.
- **How is this different from other scam detectors?** It does not stop at an alert. It covers practice, live help, family and the complaint, and it shows how early the warning came.
- **How did you build it?** We used an AI coding assistant, and we can walk you through every part.
