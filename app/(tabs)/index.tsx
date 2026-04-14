import { View } from "react-native";

// This screen is the anchor route (the first thing rendered on app start).
// It is visible for a brief moment while Clerk hydrates and the routing effect
// in _layout.tsx decides where to send the user. Matching the brand colour
// prevents a white flash and makes the transition feel intentional.
export default function LoadingPlaceholder() {
  return <View style={{ flex: 1, backgroundColor: "#DE2A2A" }} />;
}
