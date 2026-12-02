// Verified responder badge labels, shared by the app and the server.

export type CertType = "first_aid" | "nurse_paramedic" | "doctor" | "other";

export const CERT_LABELS: Record<CertType, string> = {
  first_aid:       "First Aid / CPR",
  nurse_paramedic: "Nurse / Paramedic",
  doctor:          "Doctor",
  other:           "Trained responder",
};
