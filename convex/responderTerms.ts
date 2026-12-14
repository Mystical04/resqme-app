// What a responder accepts before going on Responder duty, shared by the app and the server.
// Bump RESPONDER_TERMS_VERSION whenever the wording changes: everyone is asked to accept again.
// TODO: wording to be reviewed by supervisor / legal.

export const RESPONDER_TERMS_VERSION = 1;

export const RESPONDER_TERMS: { title: string; body: string }[] = [
  {
    title: "Helping is voluntary",
    body:  "You choose whether to respond. Nobody can make you help, and ResQMe does not employ you.",
  },
  {
    title: "Act only within your training",
    body:  "Do only what you are trained and confident to do. If you are unsure, keep the person safe and wait for professional help.",
  },
  {
    title: "Call 999 first",
    body:  "For anything life-threatening, call 999 before or while you go to help.",
  },
  {
    title: "You can decline any alert",
    body:  "You can ignore or decline any SOS, and you can leave Responder duty at any time.",
  },
  {
    title: "No legal protection or insurance",
    body:  "ResQMe does not give you legal protection or insurance for anything you do while helping.",
  },
];
