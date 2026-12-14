// Scripted calls. They are only text and audio: every score comes from the live model.
export const CALLS = {
  scam: { real: false, lines: [
    'Hello, am I speaking with the owner of this phone number?',
    'I am Inspector Rakesh Kumar from the CBI office in Mumbai.',
    'A parcel with your Aadhaar details was stopped at the airport and it contained drugs.',
    'You are being placed under digital arrest and you could be jailed.',
    'Do not hang up, and do not let anyone in your family know about this.',
    'To prove you are innocent, transfer your savings to the government account I give you.',
  ] },
  genuine: { real: true, lines: [
    'Good morning, I am calling from your bank about your new debit card.',
    'The card was posted yesterday and should reach you by Thursday.',
    'You can activate it yourself at any ATM whenever you have time.',
    'Please remember that we will never ask for your PIN or OTP.',
    'If you have doubts, hang up and call the number printed on your passbook.',
  ] },
  kyc: { real: false, lines: [
    'Hello sir, I am calling from the card department of your bank.',
    'Your KYC has expired and your account will be blocked today.',
    'I can update it for you on this call, it will only take one minute.',
    'You will get a code on your phone. Please read it to me quickly.',
  ] },
  delivery: { real: true, lines: [
    'Hello, I am calling from the courier company about your order.',
    'I am near your building, but I cannot find the gate.',
    'It is already paid, so you do not have to give me anything.',
    'If you are not at home, I can leave it with the security guard.',
  ] },
};
