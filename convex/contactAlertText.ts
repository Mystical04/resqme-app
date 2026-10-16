// Notification text for a contact's SOS. Shared by server push and the app's in-app popup.

export type ContactAlertStatus =
  | "active"
  | "responder_on_way"
  | "responder_arrived"
  | "resolved"
  | "cancelled";

const CATEGORY_LABELS: Record<string, string> = {
  medical:     "Medical emergency",
  physical:    "Physical accident",
  security:    "Security threat",
  fire_hazard: "Fire hazard",
};

export const STATUS_LABELS: Record<ContactAlertStatus, string> = {
  active:            "Waiting for a responder",
  responder_on_way:  "A responder is on the way",
  responder_arrived: "A responder has reached them",
  resolved:          "Emergency resolved",
  cancelled:         "SOS cancelled",
};

export function contactAlertText(a: {
  victimName: string;
  type: "manual" | "fall_detected";
  category?: string;
  status: ContactAlertStatus;
}): { title: string; body: string } {
  switch (a.status) {
    case "active":
      return {
        title: `🚨 ${a.victimName} needs help`,
        body: a.type === "fall_detected"
          ? "ResQMe detected a fall. Open ResQMe to see their location."
          : `${(a.category && CATEGORY_LABELS[a.category]) ?? "SOS"}. Open ResQMe to see their location.`,
      };
    case "responder_on_way":
      return { title: `🚑 Help is on the way to ${a.victimName}`, body: "A responder accepted their SOS." };
    case "responder_arrived":
      return { title: `✅ A responder reached ${a.victimName}`, body: "Someone is with them now." };
    case "resolved":
      return { title: `${a.victimName}'s emergency is resolved`, body: "The responder has closed the case." };
    case "cancelled":
      return { title: `${a.victimName} cancelled their SOS`, body: "Their SOS is no longer active." };
  }
}
