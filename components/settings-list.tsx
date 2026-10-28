import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";

import { Palette as P } from "@/constants/theme";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

/** Small uppercase section title, same as the other screens. */
export function SectionLabel({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionLabel}>{title}</Text>
      {action && onAction ? (
        <TouchableOpacity onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** White card holding a list of rows. */
export function SettingsGroup({ children }: { children: React.ReactNode }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {rows.map((row, i) => (
        <View key={i} style={i > 0 ? styles.divider : undefined}>
          {row}
        </View>
      ))}
    </View>
  );
}

/** One row: icon, label, and either a value, a switch, or a chevron. */
export function SettingsRow({
  icon,
  label,
  value,
  toggle,
  onPress,
  disabled,
  tone = "default",
}: {
  icon: IoniconName;
  label: string;
  value?: string;
  toggle?: { value: boolean; onChange: (v: boolean) => void };
  onPress?: () => void;
  disabled?: boolean;
  tone?: "default" | "danger";
}) {
  const inner = (
    <View style={[styles.row, disabled && styles.disabled]}>
      <View style={[styles.iconTile, tone === "danger" && { backgroundColor: P.redTint }]}>
        <Ionicons name={icon} size={18} color={tone === "danger" ? P.red : P.ink} />
      </View>
      <Text style={[styles.label, tone === "danger" && { color: P.red }]} numberOfLines={1}>
        {label}
      </Text>
      {value !== undefined && (
        <Text style={styles.value} numberOfLines={1}>{value}</Text>
      )}
      {toggle ? (
        <Switch
          value={toggle.value}
          onValueChange={toggle.onChange}
          trackColor={{ false: P.border, true: P.green }}
          thumbColor={P.surface}
          disabled={disabled}
        />
      ) : onPress ? (
        <Ionicons name="chevron-forward" size={18} color={P.textTertiary} />
      ) : null}
    </View>
  );

  return onPress ? (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.7}>
      {inner}
    </TouchableOpacity>
  ) : (
    inner
  );
}

const styles = StyleSheet.create({
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 24,
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: P.textTertiary,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  sectionAction: { fontSize: 13, fontWeight: "600", color: P.ink },
  group: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    overflow: "hidden",
  },
  divider: { borderTopWidth: 1, borderTopColor: P.border },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    minHeight: 54,
    paddingVertical: 8,
  },
  disabled: { opacity: 0.4 },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1, fontSize: 15, color: P.ink },
  value: { fontSize: 14, color: P.textSecondary, maxWidth: "50%", textAlign: "right" },
});
