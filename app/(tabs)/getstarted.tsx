import { router } from "expo-router";
import React from "react";
import {
  Image,
  ImageBackground,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const FeatureRow = ({
  iconUri,
  title,
  description,
}: {
  iconUri: string;
  title: string;
  description: string;
}) => (
  <View
    style={{
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "center",
      width: "80%",
    }}
  >
    <Image
      source={{ uri: iconUri }}
      resizeMode="stretch"
      style={{ width: 50, height: 44, marginRight: 16 }}
    />
    <View style={{ flex: 1 }}>
      <Text
        style={{
          color: "#FFFFFF",
          fontSize: 22,
          fontWeight: "bold",
          marginBottom: 4,
        }}
      >
        {title}
      </Text>
      <Text style={{ color: "#FFFFFF", fontSize: 14 }}>{description}</Text>
    </View>
  </View>
);

export default () => {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#351616" }}>
      <View style={{ flex: 1, paddingTop: 7 }}>
        {/* Top section */}
        <View style={{ flex: 1 }}>
          <ImageBackground
            source={{
              uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/2patv8z7_expires_30_days.png",
            }}
            resizeMode="stretch"
            style={{
              flex: 1,
              justifyContent: "space-between",
              paddingVertical: 24,
            }}
          >
            <View style={{ alignItems: "center" }}>
              <Text style={{ color: "#FFFFFF", fontSize: 24 }}>{"ResQMe"}</Text>
            </View>
            <View style={{ alignItems: "center" }}>
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: 36,
                  fontWeight: "bold",
                  textAlign: "center",
                  width: 272,
                }}
              >
                {"Campus Safety, Connected"}
              </Text>
            </View>
            <FeatureRow
              iconUri="https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/xsq0uk9s_expires_30_days.png"
              title="Instant Alert"
              description="Real-time emergency broadcast"
            />
          </ImageBackground>
        </View>

        {/* Local Responders - between sections */}
        <View style={{ paddingVertical: 16 }}>
          <FeatureRow
            iconUri="https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/rezpjcmr_expires_30_days.png"
            title="Local Responders"
            description="Real-time emergency broadcast"
          />
        </View>

        {/* Bottom section */}
        <View style={{ flex: 1 }}>
          <ImageBackground
            source={{
              uri: "https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/h9hl2gpw_expires_30_days.png",
            }}
            resizeMode="stretch"
            style={{ flex: 1, paddingTop: 24 }}
          >
            <FeatureRow
              iconUri="https://storage.googleapis.com/tagjs-prod.appspot.com/v1/O1ZSNPxzU8/zu5axn7q_expires_30_days.png"
              title="First-aid Guidelines"
              description="Step-by-step emergency care"
            />
          </ImageBackground>

          <TouchableOpacity
            style={{
              position: "absolute",
              bottom: 30,
              left: 20,
              right: 20,
              backgroundColor: "#DE2A2A",
              borderRadius: 48,
              paddingVertical: 22,
              alignItems: "center",
            }}
            onPress={() => router.push("/loginpage")}
          >
            <Text
              style={{ color: "#FFFFFF", fontSize: 20, fontWeight: "bold" }}
            >
              {"Get Started"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};
