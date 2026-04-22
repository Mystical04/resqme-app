import * as Contacts from "expo-contacts";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery } from "convex/react";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#070707";

export default function ContactsScreen() {
  const storedContacts = useQuery(api.emergencyContacts.list);
  const addContact = useMutation(api.emergencyContacts.add);
  const removeContact = useMutation(api.emergencyContacts.remove);

  const [permStatus, setPermStatus] = useState<string | null>(null);
  const [phoneContacts, setPhoneContacts] = useState<Contacts.ExistingContact[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    Contacts.getPermissionsAsync().then(({ status }) => setPermStatus(status));
  }, []);

  async function loadPhoneContacts() {
    try {
      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name],
      });
      setPhoneContacts(
        data
          .filter((c: Contacts.ExistingContact) => c.name && (c.phoneNumbers?.length ?? 0) > 0)
          .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""))
      );
    } catch {
      Alert.alert("Error", "Could not load phone contacts.");
    }
  }

  async function openPicker() {
    if (permStatus === "denied") {
      Alert.alert(
        "Permission Required",
        "Contacts access is blocked. Enable it in your device Settings.",
        [{ text: "OK" }]
      );
      return;
    }
    if (permStatus !== "granted") {
      const { status } = await Contacts.requestPermissionsAsync();
      setPermStatus(status);
      if (status !== "granted") return;
    }
    if (phoneContacts.length === 0) await loadPhoneContacts();
    setModalVisible(true);
  }

  function closeModal() {
    setModalVisible(false);
    setSearch("");
  }

  function isAdded(phoneContactId?: string) {
    if (!phoneContactId || !storedContacts) return false;
    return storedContacts.some((c) => c.phoneContactId === phoneContactId);
  }

  async function handleAdd(contact: Contacts.ExistingContact) {
    const phone = contact.phoneNumbers?.[0]?.number ?? "";
    if (!phone) return;
    const uid = contact.id;
    setSavingId(uid);
    try {
      await addContact({
        name:           contact.name ?? "Unknown",
        phoneNumber:    phone,
        phoneContactId: contact.id,
      });
    } finally {
      setSavingId(null);
    }
  }

  async function handleRemove(docId: Id<"emergencyContacts">, name: string) {
    Alert.alert(
      "Remove Contact",
      `Remove ${name} from your emergency contacts?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => removeContact({ id: docId }),
        },
      ]
    );
  }

  const loading = storedContacts === undefined;
  const displayedContacts = showAll
    ? (storedContacts ?? [])
    : (storedContacts ?? []).slice(0, 3);
  const hasMore = (storedContacts?.length ?? 0) > 3;

  const filteredPhone = search
    ? phoneContacts.filter(
        (c) =>
          c.name?.toLowerCase().includes(search.toLowerCase()) ||
          c.phoneNumbers?.some((p) => p.number?.includes(search))
      )
    : phoneContacts;

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" backgroundColor={RED} />

      <View style={styles.header}>
        <View style={styles.headerSpacer} />
        <Text style={styles.headerTitle}>Emergency Contacts</Text>
        <TouchableOpacity style={styles.headerSpacer}>
          <Ionicons name="notifications" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.pageTitle}>Emergency Contact</Text>

        {/* ── My Contacts ─────────────────────────────────────────── */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionLabel}>My Contacts</Text>
          <View style={styles.rowRight}>
            <TouchableOpacity style={styles.addCircle} onPress={openPicker}>
              <Ionicons name="add" size={14} color="#fff" />
            </TouchableOpacity>
            {hasMore && (
              <TouchableOpacity onPress={() => setShowAll((v) => !v)}>
                <Text style={styles.viewAll}>
                  {showAll ? "Show Less" : "View All"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {loading ? (
          <ActivityIndicator color={RED} style={{ marginVertical: 20 }} />
        ) : (storedContacts?.length ?? 0) === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="person-add-outline" size={40} color="rgba(3,2,2,0.15)" />
            <Text style={styles.emptyText}>
              No emergency contacts yet.{"\n"}Tap + to import from your phone.
            </Text>
          </View>
        ) : (
          displayedContacts.map((contact) => (
            <ContactCard
              key={contact._id}
              name={contact.name}
              phone={contact.phoneNumber}
              onRemove={() => handleRemove(contact._id, contact.name)}
            />
          ))
        )}

        {/* ── My Communities ──────────────────────────────────────── */}
        <View style={[styles.sectionRow, { marginTop: 28 }]}>
          <View style={styles.rowRight}>
            <Text style={styles.sectionLabel}>My Communities</Text>
            <TouchableOpacity style={styles.addCircle}>
              <Ionicons name="add" size={14} color="#fff" />
            </TouchableOpacity>
          </View>
          <Text style={styles.viewAll}>View All</Text>
        </View>

        <View style={styles.communityGrid}>
          <CommunityCard emoji="👨‍👩‍👧‍👦" name="Family" count={5} />
          <CommunityCard emoji="🥂" name="BFF" count={2} />
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* ── Phone contacts picker modal ──────────────────────────── */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        onRequestClose={closeModal}
      >
        <SafeAreaView style={styles.modalSafe} edges={["top"]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={closeModal}>
              <Ionicons name="close" size={24} color={DARK} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Add Emergency Contact</Text>
            <View style={{ width: 24 }} />
          </View>

          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={18} color="rgba(3,2,2,0.35)" />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search by name or number..."
              placeholderTextColor="rgba(3,2,2,0.3)"
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <Ionicons name="close-circle" size={18} color="rgba(3,2,2,0.35)" />
              </TouchableOpacity>
            )}
          </View>

          {phoneContacts.length === 0 ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={RED} />
              <Text style={styles.emptyText}>Loading phone contacts…</Text>
            </View>
          ) : filteredPhone.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="search-outline" size={36} color="rgba(3,2,2,0.15)" />
              <Text style={styles.emptyText}>No contacts match "{search}"</Text>
            </View>
          ) : (
            <FlatList<Contacts.ExistingContact>
              data={filteredPhone}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.modalList}
              renderItem={({ item }) => {
                const added = isAdded(item.id);
                return (
                  <PhoneContactRow
                    contact={item}
                    added={added}
                    loading={savingId === item.id}
                    onPress={() => !added && !savingId && handleAdd(item)}
                  />
                );
              }}
            />
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function ContactCard({
  name,
  phone,
  onRemove,
}: {
  name: string;
  phone: string;
  onRemove: () => void;
}) {
  return (
    <View style={styles.card}>
      <Ionicons
        name="person-circle-outline"
        size={44}
        color={RED}
        style={styles.cardAvatar}
      />
      <View style={styles.cardInfo}>
        <Text style={styles.contactName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.contactPhone} numberOfLines={1}>
          {phone}
        </Text>
      </View>
      <TouchableOpacity onPress={onRemove} style={styles.removeBtn} hitSlop={8}>
        <Ionicons name="trash-outline" size={18} color="rgba(3,2,2,0.3)" />
      </TouchableOpacity>
    </View>
  );
}

function PhoneContactRow({
  contact,
  added,
  loading,
  onPress,
}: {
  contact: Contacts.ExistingContact;
  added: boolean;
  loading: boolean;
  onPress: () => void;
}) {
  const phone = contact.phoneNumbers?.[0]?.number ?? "";
  return (
    <TouchableOpacity
      style={styles.phoneRow}
      onPress={onPress}
      disabled={added || loading}
      activeOpacity={added ? 1 : 0.6}
    >
      <Ionicons
        name="person-circle-outline"
        size={42}
        color="rgba(3,2,2,0.2)"
        style={styles.cardAvatar}
      />
      <View style={styles.cardInfo}>
        <Text style={styles.contactName} numberOfLines={1}>
          {contact.name ?? "Unknown"}
        </Text>
        <Text style={styles.contactPhone} numberOfLines={1}>
          {phone}
        </Text>
      </View>
      {loading ? (
        <ActivityIndicator size="small" color={RED} />
      ) : added ? (
        <Ionicons name="checkmark-circle" size={22} color={RED} />
      ) : (
        <Ionicons name="add-circle-outline" size={22} color={RED} />
      )}
    </TouchableOpacity>
  );
}

function CommunityCard({
  emoji,
  name,
  count,
}: {
  emoji: string;
  name: string;
  count: number;
}) {
  return (
    <View style={styles.communityCard}>
      <Text style={styles.communityEmoji}>{emoji}</Text>
      <Text style={styles.communityName}>{name}</Text>
      <View style={styles.communityFooter}>
        <Ionicons name="people-outline" size={18} color={DARK} />
        <Ionicons
          name="people-outline"
          size={16}
          color={DARK}
          style={{ marginLeft: -5 }}
        />
        <Text style={styles.communityCount}>+ {count}</Text>
      </View>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: RED },

  header: {
    backgroundColor: RED,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerSpacer: { width: 36, alignItems: "center" },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "bold" },

  scroll: { flex: 1, backgroundColor: CREAM },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },

  pageTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: DARK,
    marginBottom: 20,
  },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  sectionLabel: { fontSize: 16, color: DARK },
  rowRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  addCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: DARK,
    alignItems: "center",
    justifyContent: "center",
  },
  viewAll: { fontSize: 16, color: DARK },

  // Saved contact card
  card: {
    backgroundColor: "#fff",
    borderRadius: 10,
    height: 72,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  cardAvatar: { marginRight: 10 },
  cardInfo: { flex: 1 },
  contactName: { fontSize: 16, color: DARK },
  contactPhone: { fontSize: 14, color: "rgba(3,2,2,0.5)", marginTop: 2 },
  removeBtn: { padding: 6 },

  // Empty / loading states
  emptyState: {
    alignItems: "center",
    paddingVertical: 36,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    color: "rgba(3,2,2,0.4)",
    textAlign: "center",
    lineHeight: 21,
  },

  // Community cards
  communityGrid: { flexDirection: "row", gap: 8 },
  communityCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 14,
    minHeight: 154,
    justifyContent: "space-between",
  },
  communityEmoji: { fontSize: 28 },
  communityName: { fontSize: 16, color: DARK },
  communityFooter: { flexDirection: "row", alignItems: "center" },
  communityCount: { fontSize: 14, color: DARK, marginLeft: 6 },

  // Modal
  modalSafe: { flex: 1, backgroundColor: "#fff" },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  modalTitle: { fontSize: 16, fontWeight: "bold", color: DARK },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f2f2f2",
    borderRadius: 10,
    marginHorizontal: 16,
    marginVertical: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: DARK },
  modalList: { paddingHorizontal: 16, paddingBottom: 32 },

  // Phone contact row (inside modal)
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
});
