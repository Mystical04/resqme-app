// Verified responder credential labels, shared by the app and the server.

export type CertType =
  | "doctor" | "medical_assistant" | "nurse"
  | "als" | "atls" | "pals" | "bls" | "btls" | "first_aid" | "other";

/** Registered healthcare professions, checked against each profession's registration body. */
export const PROFESSIONS: CertType[] = ["doctor", "medical_assistant", "nurse"];
/** Life support and training certificates. */
export const TRAINING_CERTS: CertType[] = ["als", "atls", "pals", "bls", "btls", "first_aid", "other"];

/** Full names, for forms and the admin site. */
export const CERT_LABELS: Record<CertType, string> = {
  doctor:            "Doctor",
  medical_assistant: "Medical Assistant",
  nurse:             "Nurse",
  als:               "ALS (Advanced Life Support)",
  atls:              "ATLS (Advanced Trauma Life Support)",
  pals:              "PALS (Paediatric Advanced Life Support)",
  bls:               "BLS (Basic Life Support)",
  btls:              "BTLS (Basic Trauma Life Support)",
  first_aid:         "First Aid / CPR",
  other:             "Other training",
};

/** Short names, for badges ("Verified · Nurse · BLS · PALS"). */
export const CERT_SHORT: Record<CertType, string> = {
  doctor:            "Doctor",
  medical_assistant: "MA",
  nurse:             "Nurse",
  als:               "ALS",
  atls:              "ATLS",
  pals:              "PALS",
  bls:               "BLS",
  btls:              "BTLS",
  first_aid:         "First Aid",
  other:             "Trained",
};

/** Where each profession is registered. The registration number is checked there. */
export const REGISTRATION_BODY: Partial<Record<CertType, string>> = {
  doctor:            "Malaysian Medical Council (MMC)",
  medical_assistant: "Malaysian Medical Assistants Board (Lembaga Pembantu Perubatan)",
  nurse:             "Malaysian Nursing Board (Lembaga Jururawat Malaysia)",
};

export const isProfession = (t: CertType) => PROFESSIONS.includes(t);

/** Display order: professions first, then advanced, then basic training. */
const ORDER: CertType[] = [...PROFESSIONS, ...TRAINING_CERTS];
export const sortCredentials = (types: CertType[]) =>
  [...new Set(types)].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

/**
 * Notification priority for a verified responder: 1 = registered professional or advanced
 * life support (ALS, ATLS, PALS), pushed first; 2 = BLS, BTLS, first aid and other training.
 */
export function responderTier(types: CertType[]): 1 | 2 {
  return types.some((t) => isProfession(t) || t === "als" || t === "atls" || t === "pals") ? 1 : 2;
}
