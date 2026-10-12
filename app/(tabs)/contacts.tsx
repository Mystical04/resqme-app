import * as Contacts from "expo-contacts/legacy";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useMutation, useQuery } from "convex/react";
import React, { useEffect, useMemo, useState } from "react";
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
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { userMessage } from "@/utils/errors";

const RED = "#DE2B2B";
const CREAM = "#FFEDED";
const DARK = "#070707";

const EMOJI_OPTIONS = [
  "👨‍👩‍👧‍👦","👨‍👩‍👦","👩‍👧‍👦","👪","🏠","🏢","🎓","⚽","🏋️","🥂",
  "🎸","🎨","💼","🚑","🛡️","💪","🤝","❤️","🌟","🎯",
  "🐶","🌳","🏖️","🎉","🔥","💡","🎵","🏥","🚗","✈️",
];

export default function ContactsScreen() {
  const insets = useSafeAreaInsets();

  // ── Emergency contacts ────────────────────────────────────────────────────
  const storedContacts = useQuery(api.emergencyContacts.list);
  const addContact    = useMutation(api.emergencyContacts.add);
  const removeContact = useMutation(api.emergencyContacts.remove);

  const [permStatus, setPermStatus]     = useState<string | null>(null);
  const [phoneContacts, setPhoneContacts] = useState<Contacts.ExistingContact[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [search, setSearch]              = useState("");
  const [savingId, setSavingId]          = useState<string | null>(null);
  const [showAllContacts, setShowAllContacts] = useState(false);

  // ── Communities ───────────────────────────────────────────────────────────
  const communities      = useQuery(api.communities.list);
  const createCommunity  = useMutation(api.communities.create);
  const renameCommunity  = useMutation(api.communities.rename);
  const removeCommunity  = useMutation(api.communities.remove);
  const setMembers       = useMutation(api.communities.setMembers);
  const myInvites        = useQuery(api.communities.listMyInvites);
  const respondToInvite  = useMutation(api.communities.respondToInvite);

  // Member list of a community the user joined (opened from Community Invitations)
  const [viewCommunityId, setViewCommunityId] = useState<Id<"communities"> | null>(null);
  const viewedCommunity = useQuery(
    api.communities.getMembers,
    viewCommunityId ? { communityId: viewCommunityId } : "skip",
  );

  type CommunityModal = "create" | "edit" | null;
  const [communityModal, setCommunityModal]   = useState<CommunityModal>(null);
  const [editingId, setEditingId]             = useState<Id<"communities"> | null>(null);
  const [communityName, setCommunityName]     = useState("");
  const [communityEmoji, setCommunityEmoji]   = useState(EMOJI_OPTIONS[0]);
  const [membersModalId, setMembersModalId]   = useState<Id<"communities"> | null>(null);
  const [pendingMembers, setPendingMembers]   = useState<Set<Id<"emergencyContacts">>>(new Set());
  const [showAllComm, setShowAllComm]         = useState(false);
  const [savingCommunity, setSavingCommunity] = useState(false);

  useEffect(() => {
    Contacts.getPermissionsAsync().then(({ status }) => setPermStatus(status));
  }, []);

  // ── Phone contact picker ──────────────────────────────────────────────────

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
    setPickerVisible(true);
  }

  function closePicker() {
    setPickerVisible(false);
    setSearch("");
  }

  function isAdded(phoneContactId?: string) {
    if (!phoneContactId || !storedContacts) return false;
    return storedContacts.some((c) => c.phoneContactId === phoneContactId);
  }

  async function handleAdd(contact: Contacts.ExistingContact) {
    const phone = contact.phoneNumbers?.[0]?.number ?? "";
    if (!phone) return;
    setSavingId(contact.id);
    try {
      await addContact({
        name:           contact.name ?? "Unknown",
        phoneNumber:    phone,
        phoneContactId: contact.id,
      });
    } catch (err) {
      Alert.alert("Could not add contact", userMessage(err, "Please check your connection and try again."));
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
          onPress: () =>
            removeContact({ id: docId }).catch((err) =>
              Alert.alert("Could not remove contact", userMessage(err, "Please try again.")),
            ),
        },
      ]
    );
  }

  // ── Community CRUD ────────────────────────────────────────────────────────

  function openCreateCommunity() {
    setCommunityName("");
    setCommunityEmoji(EMOJI_OPTIONS[0]);
    setEditingId(null);
    setCommunityModal("create");
  }

  function openEditCommunity(id: Id<"communities">, name: string, emoji: string) {
    setCommunityName(name);
    setCommunityEmoji(emoji);
    setEditingId(id);
    setCommunityModal("edit");
  }

  function closeCommunityModal() {
    setCommunityModal(null);
    setEditingId(null);
  }

  async function handleSaveCommunity() {
    const name = communityName.trim();
    if (!name) return;
    setSavingCommunity(true);
    try {
      if (communityModal === "create") {
        await createCommunity({ name, emoji: communityEmoji });
      } else if (communityModal === "edit" && editingId) {
        await renameCommunity({ id: editingId, name, emoji: communityEmoji });
      }
      closeCommunityModal();
    } catch (err) {
      Alert.alert("Could not save group", userMessage(err, "Please check your connection and try again."));
    } finally {
      setSavingCommunity(false);
    }
  }

  function handleCommunityCardPress(id: Id<"communities">, name: string, emoji: string) {
    const community = (communities ?? []).find((c) => c._id === id);
    Alert.alert(name, undefined, [
      {
        text: "Manage Members",
        onPress: () => {
          setPendingMembers(new Set(community?.memberIds ?? []));
          setMembersModalId(id);
        },
      },
      { text: "Rename", onPress: () => openEditCommunity(id, name, emoji) },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          Alert.alert("Delete Group", `Delete "${name}"? This cannot be undone.`, [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: () =>
                removeCommunity({ id }).catch((err) =>
                  Alert.alert("Could not delete group", userMessage(err, "Please try again.")),
                ),
            },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function handleSaveMembers() {
    if (!membersModalId) return;
    setSavingCommunity(true);
    try {
      await setMembers({ id: membersModalId, memberIds: Array.from(pendingMembers) });
      setMembersModalId(null);
    } catch (err) {
      Alert.alert("Could not save members", userMessage(err, "Please try again."));
    } finally {
      setSavingCommunity(false);
    }
  }

  function toggleMember(id: Id<"emergencyContacts">) {
    const contact = storedContacts?.find((c) => c._id === id);
    if (contact && !contact.onResQMe && !pendingMembers.has(id)) {
      Alert.alert(
        "Not on ResQMe",
        `${contact.name} is not on ResQMe yet, so they can't be added to a community. Ask them to sign up with this phone number first.`,
      );
      return;
    }
    setPendingMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleInvite(inviteId: Id<"communityInvites">, accept: boolean, communityName: string, leaving: boolean) {
    const run = () =>
      respondToInvite({ inviteId, accept }).catch(() =>
        Alert.alert("Error", "Could not update the invitation. Please try again."),
      );
    if (accept) return run();
    Alert.alert(
      leaving ? "Leave Community" : "Reject Invitation",
      leaving
        ? `Leave "${communityName}"? You will stop receiving its SOS alerts.`
        : `Reject the invitation to "${communityName}"?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: leaving ? "Leave" : "Reject", style: "destructive", onPress: run },
      ],
    );
  }

  // ── Derived state ─────────────────────────────────────────────────────────

  const loadingContacts = storedContacts === undefined;
  const displayedContacts = showAllContacts
    ? (storedContacts ?? [])
    : (storedContacts ?? []).slice(0, 3);
  const hasMoreContacts = (storedContacts?.length ?? 0) > 3;

  const filteredPhone = search
    ? phoneContacts.filter(
        (c) =>
          c.name?.toLowerCase().includes(search.toLowerCase()) ||
          c.phoneNumbers?.some((p) => p.number?.includes(search))
      )
    : phoneContacts;

  const displayedCommunities = showAllComm
    ? (communities ?? [])
    : (communities ?? []).slice(0, 4);
  const hasMoreCommunities = (communities?.length ?? 0) > 4;

  const membersCommunity = (communities ?? []).find((c) => c._id === membersModalId);

  // contactId → group name for contacts already in another group
  const lockedContacts = useMemo(() => {
    const map = new Map<Id<"emergencyContacts">, string>();
    for (const c of communities ?? []) {
      if (c._id === membersModalId) continue;
      for (const mid of c.memberIds) {
        map.set(mid, c.name);
      }
    }
    return map;
  }, [communities, membersModalId]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <StatusBar style="light" />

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

        {/* ── Community invitations ───────────────────────────────── */}
        {(myInvites?.length ?? 0) > 0 && (
          <>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionLabel}>Community Invitations</Text>
            </View>
            {(myInvites ?? []).map((inv) => (
              <TouchableOpacity
                key={inv._id}
                style={styles.card}
                disabled={inv.status === "pending"}
                onPress={() => setViewCommunityId(inv.communityId)}
                activeOpacity={0.7}
              >
                <Text style={styles.inviteEmoji}>{inv.emoji}</Text>
                <View style={styles.cardInfo}>
                  <Text style={styles.contactName} numberOfLines={1}>{inv.communityName}</Text>
                  <Text style={styles.contactPhone} numberOfLines={1}>
                    {inv.status === "pending" ? `Invited by ${inv.ownerName}` : "Member · Tap to see members"}
                  </Text>
                </View>
                {inv.status === "pending" ? (
                  <View style={styles.inviteActions}>
                    <TouchableOpacity
                      style={styles.rejectBtn}
                      onPress={() => handleInvite(inv._id, false, inv.communityName, false)}
                    >
                      <Text style={styles.rejectText}>Reject</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.acceptBtn}
                      onPress={() => handleInvite(inv._id, true, inv.communityName, false)}
                    >
                      <Text style={styles.acceptText}>Accept</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.rejectBtn}
                    onPress={() => handleInvite(inv._id, false, inv.communityName, true)}
                  >
                    <Text style={styles.rejectText}>Leave</Text>
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            ))}
            <View style={{ height: 20 }} />
          </>
        )}

        {/* ── My Contacts ─────────────────────────────────────────── */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionLabel}>My Contacts</Text>
          <View style={styles.rowRight}>
            <TouchableOpacity style={styles.addCircle} onPress={openPicker}>
              <Ionicons name="add" size={14} color="#fff" />
            </TouchableOpacity>
            {hasMoreContacts && (
              <TouchableOpacity onPress={() => setShowAllContacts((v) => !v)}>
                <Text style={styles.viewAll}>
                  {showAllContacts ? "Show Less" : "View All"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {loadingContacts ? (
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
              onResQMe={contact.onResQMe}
              onRemove={() => handleRemove(contact._id, contact.name)}
            />
          ))
        )}

        {/* ── My Communities ──────────────────────────────────────── */}
        <View style={[styles.sectionRow, { marginTop: 28 }]}>
          <Text style={styles.sectionLabel}>My Communities</Text>
          <View style={styles.rowRight}>
            <TouchableOpacity style={styles.addCircle} onPress={openCreateCommunity}>
              <Ionicons name="add" size={14} color="#fff" />
            </TouchableOpacity>
            {hasMoreCommunities && (
              <TouchableOpacity onPress={() => setShowAllComm((v) => !v)}>
                <Text style={styles.viewAll}>
                  {showAllComm ? "Show Less" : "View All"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {communities === undefined ? (
          <ActivityIndicator color={RED} style={{ marginVertical: 20 }} />
        ) : communities.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={40} color="rgba(3,2,2,0.15)" />
            <Text style={styles.emptyText}>
              No groups yet.{"\n"}Tap + to create your first group.
            </Text>
          </View>
        ) : (
          <View style={styles.communityGrid}>
            {displayedCommunities.map((c) => (
              <CommunityCard
                key={c._id}
                emoji={c.emoji}
                name={c.name}
                count={c.memberIds.length}
                onPress={() => handleCommunityCardPress(c._id, c.name, c.emoji)}
              />
            ))}
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* ── Phone contacts picker modal ──────────────────────────── */}
      <Modal visible={pickerVisible} animationType="slide" onRequestClose={closePicker}>
        <View style={[styles.modalSafe, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={closePicker}>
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
        </View>
      </Modal>

      {/* ── Create / Rename community modal ─────────────────────── */}
      <Modal
        visible={communityModal !== null}
        animationType="slide"
        onRequestClose={closeCommunityModal}
      >
        <View style={[styles.modalSafe, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={closeCommunityModal}>
              <Ionicons name="close" size={24} color={DARK} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>
              {communityModal === "create" ? "New Group" : "Rename Group"}
            </Text>
            <TouchableOpacity onPress={handleSaveCommunity} disabled={!communityName.trim() || savingCommunity}>
              {savingCommunity ? (
                <ActivityIndicator size="small" color={RED} />
              ) : (
                <Text style={[styles.saveBtn, !communityName.trim() && styles.saveBtnDisabled]}>
                  Save
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.communityFormContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.formLabel}>Group Name</Text>
            <TextInput
              style={styles.nameInput}
              value={communityName}
              onChangeText={setCommunityName}
              placeholder="e.g. Family, BFF, Workmates…"
              placeholderTextColor="rgba(3,2,2,0.3)"
              maxLength={50}
              autoFocus
            />

            <Text style={[styles.formLabel, { marginTop: 24 }]}>Choose Emoji</Text>
            <View style={styles.emojiGrid}>
              {EMOJI_OPTIONS.map((em) => (
                <TouchableOpacity
                  key={em}
                  style={[
                    styles.emojiCell,
                    communityEmoji === em && styles.emojiCellSelected,
                  ]}
                  onPress={() => setCommunityEmoji(em)}
                >
                  <Text style={styles.emojiOption}>{em}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ── Joined community members modal ──────────────────────── */}
      <Modal
        visible={viewCommunityId !== null}
        animationType="slide"
        onRequestClose={() => setViewCommunityId(null)}
      >
        <View style={[styles.modalSafe, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setViewCommunityId(null)}>
              <Ionicons name="close" size={24} color={DARK} />
            </TouchableOpacity>
            <Text style={styles.modalTitle} numberOfLines={1}>
              {viewedCommunity ? `${viewedCommunity.emoji} ${viewedCommunity.name}` : "Members"}
            </Text>
            <View style={{ width: 24 }} />
          </View>

          {viewedCommunity === undefined ? (
            <ActivityIndicator color={RED} style={{ marginVertical: 20 }} />
          ) : viewedCommunity === null ? (
            <View style={styles.emptyState}>
              <Ionicons name="people-outline" size={40} color="rgba(3,2,2,0.15)" />
              <Text style={styles.emptyText}>You are no longer a member of this community.</Text>
            </View>
          ) : (
            <FlatList
              data={viewedCommunity.members}
              keyExtractor={(m) => m.userId}
              contentContainerStyle={styles.modalList}
              renderItem={({ item }) => (
                <View style={styles.memberRow}>
                  <Ionicons name="person-circle-outline" size={42} color={RED} style={styles.cardAvatar} />
                  <View style={styles.cardInfo}>
                    <Text style={styles.contactName} numberOfLines={1}>
                      {item.name}{item.isYou ? " (You)" : ""}
                    </Text>
                    <Text style={styles.contactPhone}>{item.isOwner ? "Group owner" : "Member"}</Text>
                  </View>
                </View>
              )}
            />
          )}
        </View>
      </Modal>

      {/* ── Manage members modal ─────────────────────────────────── */}
      <Modal
        visible={membersModalId !== null}
        animationType="slide"
        onRequestClose={() => setMembersModalId(null)}
      >
        <View style={[styles.modalSafe, { paddingTop: insets.top }]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setMembersModalId(null)}>
              <Ionicons name="close" size={24} color={DARK} />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Manage Members</Text>
            <TouchableOpacity onPress={handleSaveMembers} disabled={savingCommunity}>
              {savingCommunity ? (
                <ActivityIndicator size="small" color={RED} />
              ) : (
                <Text style={styles.saveBtn}>Save</Text>
              )}
            </TouchableOpacity>
          </View>

          {(storedContacts?.length ?? 0) === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="person-add-outline" size={40} color="rgba(3,2,2,0.15)" />
              <Text style={styles.emptyText}>
                Add emergency contacts first before creating a group.
              </Text>
            </View>
          ) : (
            <FlatList
              data={storedContacts ?? []}
              keyExtractor={(item) => item._id}
              contentContainerStyle={styles.modalList}
              renderItem={({ item }) => {
                const selected = pendingMembers.has(item._id);
                const lockedIn = lockedContacts.get(item._id);
                const awaiting = membersCommunity?.pendingMemberIds.includes(item._id);
                const subtitle = lockedIn
                  ? `In "${lockedIn}"`
                  : !item.onResQMe
                    ? "Not on ResQMe"
                    : awaiting && selected
                      ? "Pending invite"
                      : item.phoneNumber;
                return (
                  <TouchableOpacity
                    style={[styles.memberRow, lockedIn ? styles.memberRowLocked : null]}
                    onPress={() => !lockedIn && toggleMember(item._id)}
                    activeOpacity={lockedIn ? 1 : 0.7}
                  >
                    <Ionicons
                      name="person-circle-outline"
                      size={42}
                      color={lockedIn ? "rgba(3,2,2,0.1)" : "rgba(3,2,2,0.2)"}
                      style={styles.cardAvatar}
                    />
                    <View style={styles.cardInfo}>
                      <Text style={[styles.contactName, lockedIn && styles.lockedText]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.contactPhone} numberOfLines={1}>
                        {subtitle}
                      </Text>
                    </View>
                    {lockedIn ? (
                      <Ionicons name="lock-closed" size={18} color="rgba(3,2,2,0.2)" />
                    ) : (
                      <Ionicons
                        name={selected ? "checkbox" : "square-outline"}
                        size={24}
                        color={selected ? RED : "rgba(3,2,2,0.25)"}
                      />
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function ContactCard({
  name,
  phone,
  onResQMe,
  onRemove,
}: {
  name: string;
  phone: string;
  onResQMe: boolean;
  onRemove: () => void;
}) {
  return (
    <View style={styles.card}>
      <Ionicons name="person-circle-outline" size={44} color={RED} style={styles.cardAvatar} />
      <View style={styles.cardInfo}>
        <View style={styles.nameRow}>
          <Text style={[styles.contactName, styles.nameShrink]} numberOfLines={1}>{name}</Text>
          {/* Number matches a registered account, so shared SOS alerts reach them */}
          {onResQMe && (
            <View style={styles.resqmeBadge}>
              <Text style={styles.resqmeBadgeText}>On ResQMe</Text>
            </View>
          )}
        </View>
        <Text style={styles.contactPhone} numberOfLines={1}>{phone}</Text>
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
        <Text style={styles.contactName} numberOfLines={1}>{contact.name ?? "Unknown"}</Text>
        <Text style={styles.contactPhone} numberOfLines={1}>{phone}</Text>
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
  onPress,
}: {
  emoji: string;
  name: string;
  count: number;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={styles.communityCard} onPress={onPress} activeOpacity={0.75}>
      <Text style={styles.communityEmoji}>{emoji}</Text>
      <Text style={styles.communityName} numberOfLines={1}>{name}</Text>
      <View style={styles.communityFooter}>
        <Ionicons name="people-outline" size={16} color={DARK} />
        <Text style={styles.communityCount}>{count} member{count !== 1 ? "s" : ""}</Text>
      </View>
    </TouchableOpacity>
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

  pageTitle: { fontSize: 24, fontWeight: "bold", color: DARK, marginBottom: 20 },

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
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  nameShrink: { flexShrink: 1 },
  resqmeBadge: { backgroundColor: CREAM, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  resqmeBadgeText: { fontSize: 11, color: RED, fontWeight: "600" },
  removeBtn: { padding: 6 },

  inviteEmoji: { fontSize: 30, marginRight: 12 },
  inviteActions: { flexDirection: "row", gap: 6 },
  acceptBtn: { backgroundColor: RED, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  acceptText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  rejectBtn: { borderColor: RED, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 5 },
  rejectText: { color: RED, fontSize: 13, fontWeight: "600" },

  emptyState: { alignItems: "center", paddingVertical: 36, gap: 10 },
  emptyText: { fontSize: 14, color: "rgba(3,2,2,0.4)", textAlign: "center", lineHeight: 21 },

  communityGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  communityCard: {
    width: "48%",
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 14,
    minHeight: 120,
    justifyContent: "space-between",
  },
  communityEmoji: { fontSize: 28 },
  communityName: { fontSize: 16, color: DARK, marginTop: 6 },
  communityFooter: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 },
  communityCount: { fontSize: 13, color: "rgba(3,2,2,0.5)" },

  // Shared modal container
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
  saveBtn: { fontSize: 16, fontWeight: "600", color: RED },
  saveBtnDisabled: { color: "rgba(3,2,2,0.25)" },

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

  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },

  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  memberRowLocked: { opacity: 0.5 },
  lockedText: { color: "rgba(3,2,2,0.35)" },

  // Community create/edit form
  communityFormContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 },
  formLabel: { fontSize: 13, fontWeight: "600", color: "rgba(3,2,2,0.5)", marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 },
  nameInput: {
    backgroundColor: "#f2f2f2",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: DARK,
  },
  emojiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  emojiCell: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#f2f2f2",
    alignItems: "center",
    justifyContent: "center",
  },
  emojiCellSelected: { backgroundColor: "#FFD6D6", borderWidth: 2, borderColor: RED },
  emojiOption: { fontSize: 26 },
});
