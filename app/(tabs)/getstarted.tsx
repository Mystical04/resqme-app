import { router } from "expo-router";
import React from "react";
import {
  Image,
  ImageBackground,
  ImageSourcePropType,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const ambulanceOpacity = require("@/assets/images/AmbulancesOpacity.png");
const ambulanceOpacity2 = require("@/assets/images/AmbulancesOpacity2.png");
const bellIcon = require("@/assets/images/bell1.png");
const peopleIcon = require("@/assets/images/people1.png");
const medkitIcon = require("@/assets/images/medkit1.png");

const FeatureRow = ({
  icon,
  title,
  description,
}: {
  icon: ImageSourcePropType;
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
      source={icon}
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
            source={ambulanceOpacity}
            resizeMode="stretch"
            style={{
              flex: 1,
              justifyContent: "space-between",
              paddingVertical: 23,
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
              icon={bellIcon}
              title="Instant Alert"
              description="Real-time emergency broadcast"
            />
          </ImageBackground>
        </View>

        {/* Local Responders - between sections */}
        <View style={{ paddingVertical: 16 }}>
          <FeatureRow
            icon={peopleIcon}
            title="Local Responders"
            description="Real-time emergency broadcast"
          />
        </View>

        {/* Bottom section */}
        <View style={{ flex: 1 }}>
          <ImageBackground
            source={ambulanceOpacity2}
            resizeMode="stretch"
            style={{ flex: 1, paddingTop: 24 }}
          >
            <FeatureRow
              icon={medkitIcon}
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
