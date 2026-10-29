import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useRef, useState } from "react";
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
  type HostInstance,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";

import { Palette as P } from "@/constants/theme";

/** One stop of a screen tutorial. Without `key` the card is shown in the middle with no spotlight. */
export type TourStep = { key?: string; title: string; text: string };

type Rect = { x: number; y: number; width: number; height: number };
type Scrollable = {
  scrollTo?: (o: { y: number; animated?: boolean }) => void;
  scrollToOffset?: (o: { offset: number; animated?: boolean }) => void;
};

const PAD = 6;
const CARD_GAP = 12;

function measure(node: HostInstance): Promise<Rect | null> {
  return new Promise((resolve) =>
    node.measureInWindow((x, y, width, height) => resolve(width || height ? { x, y, width, height } : null)),
  );
}

/**
 * Step-by-step tutorial for a screen. Mark elements with `ref={tour.target("key")}`, spread
 * `tour.scrollProps` on the screen's ScrollView/FlatList so off-screen steps scroll into view,
 * render `tour.overlay`, and call `tour.start()` from the header's ? button.
 */
export function useTour(steps: TourStep[]) {
  const targets = useRef(new Map<string, HostInstance | null>());
  const scrollRef = useRef<Scrollable | null>(null);
  const scrollY = useRef(0);
  const showToken = useRef(0);
  const [index, setIndex] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const { height: screenH } = useWindowDimensions();

  const target = useCallback(
    (key: string) => (node: HostInstance | null) => {
      targets.current.set(key, node);
    },
    [],
  );

  const show = useCallback(
    async (i: number) => {
      const token = ++showToken.current;
      setIndex(i);
      setRect(null);
      const key = steps[i]?.key;
      const node = key ? targets.current.get(key) : null;
      if (!node) return;

      let r = await measure(node);
      // Bring the element into view first, leaving room for the explanation card
      const scroller = scrollRef.current;
      if (r && scroller && (r.y < 90 || r.y + Math.min(r.height, screenH * 0.35) > screenH - 240)) {
        const offset = Math.max(0, scrollY.current + r.y - screenH * 0.22);
        if (scroller.scrollToOffset) scroller.scrollToOffset({ offset, animated: true });
        else scroller.scrollTo?.({ y: offset, animated: true });
        await new Promise((res) => setTimeout(res, 380));
        r = await measure(node);
      }
      if (token === showToken.current) setRect(r);
    },
    [steps, screenH],
  );

  const close = useCallback(() => {
    showToken.current++;
    setIndex(null);
    setRect(null);
  }, []);

  const scrollProps = {
    ref: (node: Scrollable | null) => {
      scrollRef.current = node;
    },
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = e.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 32,
  };

  const overlay =
    index === null ? null : (
      <TourOverlay
        step={steps[index]}
        index={index}
        total={steps.length}
        rect={rect}
        onBack={() => show(index - 1)}
        onNext={() => (index + 1 < steps.length ? show(index + 1) : close())}
        onClose={close}
      />
    );

  return { target, scrollProps, overlay, start: () => show(0) };
}

/** The ? button that opens a screen's tutorial. */
export function TourButton({ onPress, color = P.ink }: { onPress: () => void; color?: string }) {
  return (
    <TouchableOpacity onPress={onPress} hitSlop={10} accessibilityLabel="Show tutorial" style={styles.helpBtn}>
      <Ionicons name="help-circle-outline" size={26} color={color} />
    </TouchableOpacity>
  );
}

function TourOverlay({
  step,
  index,
  total,
  rect,
  onBack,
  onNext,
  onClose,
}: {
  step: TourStep;
  index: number;
  total: number;
  rect: Rect | null;
  onBack: () => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const { width: W, height: H } = useWindowDimensions();
  const hole = rect && {
    x: Math.max(4, rect.x - PAD),
    y: Math.max(4, rect.y - PAD),
    w: Math.min(W - 8, rect.width + PAD * 2),
    h: rect.height + PAD * 2,
  };
  // Card goes below the spotlight when it sits in the top half, otherwise above
  const below = hole ? hole.y + hole.h / 2 < H / 2 : false;
  const cardPos = !hole
    ? { top: H * 0.35 }
    : below
      ? { top: Math.min(hole.y + hole.h + CARD_GAP, H - 220) }
      : { bottom: Math.min(H - hole.y + CARD_GAP, H - 220) };
  const isLast = index === total - 1;

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill}>
        {hole ? (
          <>
            <View style={[styles.dim, { left: 0, right: 0, top: 0, height: hole.y }]} />
            <View style={[styles.dim, { left: 0, right: 0, top: hole.y + hole.h, bottom: 0 }]} />
            <View style={[styles.dim, { left: 0, width: hole.x, top: hole.y, height: hole.h }]} />
            <View style={[styles.dim, { left: hole.x + hole.w, right: 0, top: hole.y, height: hole.h }]} />
            <View
              pointerEvents="none"
              style={[styles.spotlight, { left: hole.x, top: hole.y, width: hole.w, height: hole.h }]}
            />
          </>
        ) : (
          <View style={[styles.dim, StyleSheet.absoluteFill]} />
        )}

        <View style={[styles.card, cardPos]}>
          <View style={styles.cardTop}>
            <Text style={styles.counter}>
              {index + 1} of {total}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Text style={styles.skip}>Skip</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.text}>{step.text}</Text>
          <View style={styles.actions}>
            {index > 0 ? (
              <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.8}>
                <Text style={styles.backText}>Back</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={styles.nextBtn} onPress={onNext} activeOpacity={0.8}>
              <Text style={styles.nextText}>{isLast ? "Done" : "Next"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  helpBtn: { padding: 2 },
  dim: { position: "absolute", backgroundColor: "rgba(15,18,22,0.72)" },
  spotlight: {
    position: "absolute",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: P.surface,
  },
  card: {
    position: "absolute",
    left: 20,
    right: 20,
    backgroundColor: P.surface,
    borderRadius: 16,
    padding: 16,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  counter: { fontSize: 12, fontWeight: "700", color: P.textTertiary, letterSpacing: 0.5 },
  skip: { fontSize: 13, fontWeight: "600", color: P.textSecondary },
  title: { fontSize: 17, fontWeight: "700", color: P.ink, marginBottom: 4 },
  text: { fontSize: 14, color: P.textSecondary, lineHeight: 21 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 14 },
  backBtn: {
    paddingHorizontal: 18,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: P.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { fontSize: 14, fontWeight: "700", color: P.ink },
  nextBtn: {
    paddingHorizontal: 22,
    height: 40,
    borderRadius: 12,
    backgroundColor: P.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  nextText: { fontSize: 14, fontWeight: "700", color: P.surface },
});
