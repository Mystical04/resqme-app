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
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ScreenHeader } from "@/components/screen-header";
import { TourButton, useTour } from "@/components/tour";
import { Palette as P } from "@/constants/theme";
import { MAX_COMMUNITIES, MAX_EMERGENCY_CONTACTS } from "@/convex/limits";
import { userMessage } from "@/utils/errors";

const EMOJI_OPTIONS = [
  "👨‍👩‍👧‍👦","👨‍👩‍👦","👩‍👧‍👦","👪","🏠","🏢","🎓","⚽","🏋️","🥂",
  "🎸","🎨","💼","🚑","🛡️","💪","🤝","❤️","🌟","🎯",
  "🐶","🌳","🏖️","🎉","🔥","💡","🎵","🏥","🚗","✈️",
];

const CONTACTS_PREVIEW = 3;
const COMMUNITIES_PREVIEW = 4;

function initialsOf(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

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

  // Member list of a community the user joined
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

  const contactCount = storedContacts?.length ?? 0;
  const contactsFull = contactCount >= MAX_EMERGENCY_CONTACTS;
  const communityCount = communities?.length ?? 0;
  const communitiesFull = communityCount >= MAX_COMMUNITIES;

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
    if (contactsFull) {
      Alert.alert(
        "Contact limit reached",
        `You can have up to ${MAX_EMERGENCY_CONTACTS} emergency contacts. Remove one to add another.`,
      );
      return;
    }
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
    if (contactsFull) {
      Alert.alert(
        "Contact limit reached",
        `You can have up to ${MAX_EMERGENCY_CONTACTS} emergency contacts. Remove one to add another.`,
      );
      return;
    }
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
      "Remove contact",
      `Remove ${name} from your emergency contacts? They will also leave any community you added them to.`,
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
    if (communitiesFull) {
      Alert.alert(
        "Community limit reached",
        `You can have up to ${MAX_COMMUNITIES} communities. Delete one to create another.`,
      );
      return;
    }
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
      Alert.alert("Could not save community", userMessage(err, "Please check your connection and try again."));
    } finally {
      setSavingCommunity(false);
    }
  }

  function openManageMembers(id: Id<"communities">) {
    const community = (communities ?? []).find((c) => c._id === id);
    setPendingMembers(new Set(community?.memberIds ?? []));
    setMembersModalId(id);
  }

  function handleCommunityOptions(id: Id<"communities">, name: string, emoji: string) {
    Alert.alert(name, undefined, [
      { text: "Rename", onPress: () => openEditCommunity(id, name, emoji) },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          Alert.alert("Delete community", `Delete "${name}"? Members stop receiving SOS alerts shared with it. This cannot be undone.`, [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: () =>
                removeCommunity({ id }).catch((err) =>
                  Alert.alert("Could not delete community", userMessage(err, "Please try again.")),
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
      leaving ? "Leave community" : "Decline invitation",
      leaving
        ? `Leave "${communityName}"? You will stop receiving its SOS alerts.`
        : `Decline the invitation to "${communityName}"?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: leaving ? "Leave" : "Decline", style: "destructive", onPress: run },
      ],
    );
  }

  // ── Derived state ─────────────────────────────────────────────────────────

  const loadingContacts = storedContacts === undefined;
  const displayedContacts = showAllContacts
    ? (storedContacts ?? [])
    : (storedContacts ?? []).slice(0, CONTACTS_PREVIEW);
  const hasMoreContacts = contactCount > CONTACTS_PREVIEW;

  const filteredPhone = search
    ? phoneContacts.filter(
        (c) =>
          c.name?.toLowerCase().includes(search.toLowerCase()) ||
          c.phoneNumbers?.some((p) => p.number?.includes(search))
      )
    : phoneContacts;

  const displayedCommunities = showAllComm
    ? (communities ?? [])
    : (communities ?? []).slice(0, COMMUNITIES_PREVIEW);
  const hasMoreCommunities = communityCount > COMMUNITIES_PREVIEW;

  const pendingInvites = (myInvites ?? []).filter((i) => i.status === "pending");
  const joinedCommunities = (myInvites ?? []).filter((i) => i.status === "accepted");

  const membersCommunity = (communities ?? []).find((c) => c._id === membersModalId);

  // contactId → community name for contacts already in another community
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

  const tour = useTour([
    { key: "contacts", title: "My contacts", text: "People who are told when you send an SOS. Tap Add to pick from your phone (up to 10)." },
    { key: "contacts", title: "On ResQMe or SMS only", text: "On ResQMe contacts get an alert in the app. SMS only contacts get a text message with your location." },
    { key: "communities", title: "My communities", text: "Groups like family or housemates. You can send an SOS to a community only. Members must accept your invite first." },
    { title: "Invitations", text: "When someone adds you to their community, the invite appears at the top of this page. Accept it to get their SOS alerts." },
  ]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <ScreenHeader
        title="Emergency contacts"
        subtitle="Who gets your SOS"
        right={<TourButton onPress={tour.start} />}
      />

      <ScrollView
        {...tour.scrollProps}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Invitations waiting for an answer ───────────────────── */}
        {pendingInvites.length > 0 && (
          <>
            <SectionHeader title="Invitations" />
            {pendingInvites.map((inv) => (
              <View key={inv._id} style={[styles.card, styles.inviteCard]}>
                <View style={styles.row}>
                  <View style={styles.emojiTile}>
                    <Text style={styles.emojiTileText}>{inv.emoji}</Text>
                  </View>
                  <View style={styles.grow}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{inv.communityName}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>Invited by {inv.ownerName}</Text>
                  </View>
                </View>
                <View style={styles.inviteActions}>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnOutline]}
                    onPress={() => handleInvite(inv._id, false, inv.communityName, false)}
                  >
                    <Text style={styles.btnOutlineText}>Decline</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, styles.btnSolid]}
                    onPress={() => handleInvite(inv._id, true, inv.communityName, false)}
                  >
                    <Text style={styles.btnSolidText}>Accept</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </>
        )}

        {/* ── My contacts ─────────────────────────────────────────── */}
        <View ref={tour.target("contacts")} collapsable={false}>
        <SectionHeader
          title="My contacts"
          count={`${contactCount} of ${MAX_EMERGENCY_CONTACTS}`}
          action="Add"
          actionDisabled={contactsFull}
          onAction={openPicker}
        />

        {loadingContacts ? (
          <ActivityIndicator color={P.textTertiary} style={{ marginVertical: 20 }} />
        ) : contactCount === 0 ? (
          <EmptyCard
            icon="person-add-outline"
            text="No emergency contacts yet"
            action="Add contact"
            onAction={openPicker}
          />
        ) : (
          <View style={styles.listCard}>
            {displayedContacts.map((contact, index) => (
              <View key={contact._id} style={[styles.listRow, index > 0 && styles.rowBorder]}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initialsOf(contact.name)}</Text>
                </View>
                <View style={styles.grow}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{contact.name}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>{contact.phoneNumber}</Text>
                  {/* What happens when you send an SOS */}
                  <View style={styles.statusLine}>
                    <View style={[styles.dot, { backgroundColor: contact.onResQMe ? P.green : P.textTertiary }]} />
                    <Text style={[styles.statusText, contact.onResQMe && { color: P.green }]}>
                      {contact.onResQMe ? "On ResQMe" : "SMS only"}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => handleRemove(contact._id, contact.name)}
                  style={styles.iconBtn}
                  hitSlop={8}
                  accessibilityLabel={`Remove ${contact.name}`}
                >
                  <Ionicons name="trash-outline" size={18} color={P.textTertiary} />
                </TouchableOpacity>
              </View>
            ))}
            {hasMoreContacts && (
              <TouchableOpacity style={[styles.showMore, styles.rowBorder]} onPress={() => setShowAllContacts((v) => !v)}>
                <Text style={styles.showMoreText}>
                  {showAllContacts ? "Show less" : `Show all ${contactCount}`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
        </View>

        {/* ── My communities ──────────────────────────────────────── */}
        <View ref={tour.target("communities")} collapsable={false}>
        <SectionHeader
          title="My communities"
          count={`${communityCount} of ${MAX_COMMUNITIES}`}
          action="New"
          actionDisabled={communitiesFull}
          onAction={openCreateCommunity}
        />

        {communities === undefined ? (
          <ActivityIndicator color={P.textTertiary} style={{ marginVertical: 20 }} />
        ) : communityCount === 0 ? (
          <EmptyCard
            icon="people-outline"
            text="No communities yet"
            action="Create community"
            onAction={openCreateCommunity}
          />
        ) : (
          <View style={styles.listCard}>
            {displayedCommunities.map((c, index) => {
              const waiting = c.pendingMemberIds.length;
              const joined = c.memberIds.length - waiting;
              return (
                <View key={c._id} style={[styles.listRow, index > 0 && styles.rowBorder]}>
                  <View style={styles.emojiTile}>
                    <Text style={styles.emojiTileText}>{c.emoji}</Text>
                  </View>
                  <View style={styles.grow}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{c.name}</Text>
                    <Text style={styles.rowSub}>
                      {c.memberIds.length === 0
                        ? "No members yet"
                        : `${joined} joined${waiting > 0 ? ` · ${waiting} invited` : ""}`}
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.manageBtn} onPress={() => openManageMembers(c._id)}>
                    <Text style={styles.manageText}>Members</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => handleCommunityOptions(c._id, c.name, c.emoji)}
                    hitSlop={8}
                    accessibilityLabel={`More options for ${c.name}`}
                  >
                    <Ionicons name="ellipsis-horizontal" size={18} color={P.textSecondary} />
                  </TouchableOpacity>
                </View>
              );
            })}
            {hasMoreCommunities && (
              <TouchableOpacity style={[styles.showMore, styles.rowBorder]} onPress={() => setShowAllComm((v) => !v)}>
                <Text style={styles.showMoreText}>
                  {showAllComm ? "Show less" : `Show all ${communityCount}`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
        </View>

        {/* ── Communities I joined (other people's) ───────────────── */}
        {joinedCommunities.length > 0 && (
          <>
            <SectionHeader title="Communities I'm in" />
            <View style={styles.listCard}>
              {joinedCommunities.map((inv, index) => (
                <TouchableOpacity
                  key={inv._id}
                  style={[styles.listRow, index > 0 && styles.rowBorder]}
                  onPress={() => setViewCommunityId(inv.communityId)}
                  activeOpacity={0.7}
                >
                  <View style={styles.emojiTile}>
                    <Text style={styles.emojiTileText}>{inv.emoji}</Text>
                  </View>
                  <View style={styles.grow}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{inv.communityName}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>By {inv.ownerName}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.manageBtn}
                    onPress={() => handleInvite(inv._id, false, inv.communityName, true)}
                  >
                    <Text style={styles.manageText}>Leave</Text>
                  </TouchableOpacity>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      {/* ── Phone contacts picker modal ──────────────────────────── */}
      <Modal visible={pickerVisible} animationType="slide" onRequestClose={closePicker}>
        <View style={[styles.modalSafe, { paddingTop: insets.top }]}>
          <ModalHeader
            title="Add emergency contact"
            subtitle={`${contactCount} of ${MAX_EMERGENCY_CONTACTS} added`}
            onClose={closePicker}
          />

          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={18} color={P.textTertiary} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search by name or number..."
              placeholderTextColor={P.textTertiary}
              autoCorrect={false}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <Ionicons name="close-circle" size={18} color={P.textTertiary} />
              </TouchableOpacity>
            )}
          </View>

          {phoneContacts.length === 0 ? (
            <View style={styles.emptyState}>
              <ActivityIndicator color={P.textTertiary} />
              <Text style={styles.emptyText}>Loading phone contacts…</Text>
            </View>
          ) : filteredPhone.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="search-outline" size={36} color={P.border} />
              <Text style={styles.emptyText}>No contacts match &quot;{search}&quot;</Text>
            </View>
          ) : (
            <FlatList<Contacts.ExistingContact>
              data={filteredPhone}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.modalList}
              renderItem={({ item }) => {
                const added = isAdded(item.id);
                const phone = item.phoneNumbers?.[0]?.number ?? "";
                const loading = savingId === item.id;
                return (
                  <TouchableOpacity
                    style={styles.modalRow}
                    onPress={() => !added && !savingId && handleAdd(item)}
                    disabled={added || loading}
                    activeOpacity={added ? 1 : 0.6}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{initialsOf(item.name ?? "")}</Text>
                    </View>
                    <View style={styles.grow}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{item.name ?? "Unknown"}</Text>
                      <Text style={styles.rowSub} numberOfLines={1}>{phone}</Text>
                    </View>
                    {loading ? (
                      <ActivityIndicator size="small" color={P.textTertiary} />
                    ) : added ? (
                      <View style={styles.addedPill}>
                        <Ionicons name="checkmark" size={14} color={P.green} />
                        <Text style={styles.addedText}>Added</Text>
                      </View>
                    ) : (
                      <Ionicons
                        name="add-circle-outline"
                        size={24}
                        color={contactsFull ? P.border : P.ink}
                      />
                    )}
                  </TouchableOpacity>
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
          <ModalHeader
            title={communityModal === "create" ? "New community" : "Rename community"}
            onClose={closeCommunityModal}
            onSave={handleSaveCommunity}
            saveDisabled={!communityName.trim()}
            saving={savingCommunity}
          />

          <ScrollView contentContainerStyle={styles.communityFormContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.formLabel}>Name</Text>
            <TextInput
              style={styles.nameInput}
              value={communityName}
              onChangeText={setCommunityName}
              placeholder="e.g. Family, Housemates, Classmates…"
              placeholderTextColor={P.textTertiary}
              maxLength={50}
              autoFocus
            />

            <Text style={[styles.formLabel, { marginTop: 24 }]}>Icon</Text>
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
          <ModalHeader
            title={viewedCommunity ? `${viewedCommunity.emoji} ${viewedCommunity.name}` : "Members"}
            onClose={() => setViewCommunityId(null)}
          />

          {viewedCommunity === undefined ? (
            <ActivityIndicator color={P.textTertiary} style={{ marginVertical: 20 }} />
          ) : viewedCommunity === null ? (
            <View style={styles.emptyState}>
              <Ionicons name="people-outline" size={40} color={P.border} />
              <Text style={styles.emptyText}>You are no longer a member of this community.</Text>
            </View>
          ) : (
            <FlatList
              data={viewedCommunity.members}
              keyExtractor={(m) => m.userId}
              contentContainerStyle={styles.modalList}
              renderItem={({ item }) => (
                <View style={styles.modalRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initialsOf(item.name)}</Text>
                  </View>
                  <View style={styles.grow}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {item.name}{item.isYou ? " (You)" : ""}
                    </Text>
                    <Text style={styles.rowSub}>{item.isOwner ? "Owner" : "Member"}</Text>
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
          <ModalHeader
            title={membersCommunity ? `${membersCommunity.emoji} ${membersCommunity.name}` : "Members"}
            onClose={() => setMembersModalId(null)}
            onSave={handleSaveMembers}
            saving={savingCommunity}
          />

          {contactCount === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="person-add-outline" size={40} color={P.border} />
              <Text style={styles.emptyText}>
                Add emergency contacts first, then add them here.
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
                  ? `Already in "${lockedIn}"`
                  : !item.onResQMe
                    ? "Not on ResQMe"
                    : awaiting && selected
                      ? "Invited"
                      : selected
                        ? "Member"
                        : item.phoneNumber;
                const unavailable = !!lockedIn || (!item.onResQMe && !selected);
                return (
                  <TouchableOpacity
                    style={[styles.modalRow, unavailable && styles.rowUnavailable]}
                    onPress={() => !lockedIn && toggleMember(item._id)}
                    activeOpacity={lockedIn ? 1 : 0.7}
                  >
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{initialsOf(item.name)}</Text>
                    </View>
                    <View style={styles.grow}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{item.name}</Text>
                      <Text style={styles.rowSub} numberOfLines={1}>{subtitle}</Text>
                    </View>
                    {lockedIn ? (
                      <Ionicons name="lock-closed" size={18} color={P.textTertiary} />
                    ) : (
                      <Ionicons
                        name={selected ? "checkbox" : "square-outline"}
                        size={24}
                        color={selected ? P.ink : P.textTertiary}
                      />
                    )}
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </Modal>
      {tour.overlay}
    </View>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function SectionHeader({
  title,
  count,
  action,
  actionDisabled,
  onAction,
}: {
  title: string;
  count?: string;
  action?: string;
  actionDisabled?: boolean;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionLabel}>{title}</Text>
      {count ? <Text style={styles.sectionCount}>{count}</Text> : null}
      <View style={styles.grow} />
      {action && onAction ? (
        <TouchableOpacity
          style={[styles.addPill, actionDisabled && styles.addPillDisabled]}
          onPress={onAction}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={16} color={actionDisabled ? P.textTertiary : P.ink} />
          <Text style={[styles.addPillText, actionDisabled && { color: P.textTertiary }]}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function EmptyCard({
  icon,
  text,
  action,
  onAction,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  text: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <View style={[styles.card, styles.emptyCard]}>
      <Ionicons name={icon} size={28} color={P.textTertiary} />
      <Text style={styles.emptyText}>{text}</Text>
      <TouchableOpacity style={[styles.btn, styles.btnSolid, styles.emptyBtn]} onPress={onAction}>
        <Text style={styles.btnSolidText}>{action}</Text>
      </TouchableOpacity>
    </View>
  );
}

function ModalHeader({
  title,
  subtitle,
  onClose,
  onSave,
  saveDisabled,
  saving,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSave?: () => void;
  saveDisabled?: boolean;
  saving?: boolean;
}) {
  return (
    <View style={styles.modalHeader}>
      <TouchableOpacity onPress={onClose} style={styles.iconBtn} accessibilityLabel="Close">
        <Ionicons name="close" size={24} color={P.ink} />
      </TouchableOpacity>
      <View style={styles.modalTitleWrap}>
        <Text style={styles.modalTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.modalSubtitle}>{subtitle}</Text> : null}
      </View>
      {onSave ? (
        <TouchableOpacity onPress={onSave} disabled={saveDisabled || saving} style={styles.saveWrap}>
          {saving ? (
            <ActivityIndicator size="small" color={P.textTertiary} />
          ) : (
            <Text style={[styles.saveBtn, saveDisabled && styles.saveBtnDisabled]}>Save</Text>
          )}
        </TouchableOpacity>
      ) : (
        <View style={styles.saveWrap} />
      )}
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: P.background },
  grow: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },

  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 110 },

  // Section header
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 24, marginBottom: 10 },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: P.textTertiary,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  sectionCount: { fontSize: 12, color: P.textTertiary },
  addPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: P.surface,
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 999,
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 5,
  },
  addPillDisabled: { backgroundColor: P.background },
  addPillText: { fontSize: 13, fontWeight: "600", color: P.ink },

  // Cards and lists
  card: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    padding: 14,
    marginBottom: 10,
  },
  listCard: {
    backgroundColor: P.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: P.border,
    overflow: "hidden",
  },
  listRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 14, paddingRight: 6, paddingVertical: 12 },
  rowBorder: { borderTopWidth: 1, borderTopColor: P.border },
  rowTitle: { fontSize: 15, fontWeight: "600", color: P.ink },
  rowSub: { fontSize: 13, color: P.textSecondary, marginTop: 1, lineHeight: 18 },
  rowUnavailable: { opacity: 0.5 },

  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 14, fontWeight: "700", color: P.textSecondary },
  statusLine: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, color: P.textTertiary, fontWeight: "500" },

  emojiTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  emojiTileText: { fontSize: 22 },
  manageBtn: {
    borderWidth: 1,
    borderColor: P.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  manageText: { fontSize: 13, fontWeight: "600", color: P.ink },

  showMore: { alignItems: "center", paddingVertical: 12 },
  showMoreText: { fontSize: 13, fontWeight: "600", color: P.ink },

  // Invitations
  inviteCard: { gap: 12, borderColor: P.ink },
  inviteActions: { flexDirection: "row", gap: 8 },
  btn: { flex: 1, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  btnSolid: { backgroundColor: P.ink },
  btnSolidText: { color: P.surface, fontSize: 14, fontWeight: "700" },
  btnOutline: { borderWidth: 1, borderColor: P.border, backgroundColor: P.surface },
  btnOutlineText: { color: P.ink, fontSize: 14, fontWeight: "600" },

  // Empty states
  emptyCard: { alignItems: "center", gap: 10, paddingVertical: 22 },
  emptyBtn: { flex: 0, alignSelf: "stretch", marginTop: 4 },
  emptyState: { alignItems: "center", paddingVertical: 36, paddingHorizontal: 24, gap: 10 },
  emptyText: { fontSize: 13, color: P.textSecondary, textAlign: "center", lineHeight: 19 },

  // Modals
  modalSafe: { flex: 1, backgroundColor: P.surface },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: P.border,
  },
  modalTitleWrap: { flex: 1, alignItems: "center" },
  modalTitle: { fontSize: 17, fontWeight: "700", color: P.ink },
  modalSubtitle: { fontSize: 12, color: P.textTertiary, marginTop: 1 },
  saveWrap: { minWidth: 56, alignItems: "center" },
  saveBtn: { fontSize: 16, fontWeight: "700", color: P.ink },
  saveBtnDisabled: { color: P.textTertiary },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: P.background,
    borderRadius: 12,
    marginHorizontal: 16,
    marginVertical: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, color: P.ink },
  modalList: { paddingHorizontal: 16, paddingBottom: 32 },
  modalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: P.border,
  },
  addedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: P.greenTint,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  addedText: { fontSize: 12, fontWeight: "600", color: P.green },

  // Community create/edit form
  communityFormContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 },
  formLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: P.textTertiary,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  nameInput: {
    backgroundColor: P.background,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: P.ink,
  },
  emojiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  emojiCell: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: P.background,
    alignItems: "center",
    justifyContent: "center",
  },
  emojiCellSelected: { backgroundColor: P.surface, borderWidth: 2, borderColor: P.ink },
  emojiOption: { fontSize: 26 },
});
