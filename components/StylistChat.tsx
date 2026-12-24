import { router } from "expo-router";
import { ArrowUp, Bookmark, Check, RotateCcw, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, ScrollViewInstance, StyleSheet, Text, TextInput, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { chatRadii, colors, fonts, inkAlpha, spacing, type } from "@/constants/theme";
import { bodySlot, canTryOn, toggleInOutfit, WardrobeItem } from "@/data/wardrobe";
import { useDisplayName } from "@/hooks/useDisplayName";
import { ChatMessage, MAX_QUESTION, useChat } from "@/store/useChat";
import { useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";
import { FitName } from "./FitName";
import { GarmentThumb } from "./GarmentThumb";
import { HangerIcon } from "./HangerIcon";
import { StylistMark } from "./StylistMark";

const PROMPTS = [
  { title: "Eid dinner with family", sub: "Something festive, not too loud" },
  { title: "Office on Monday", sub: "Sharp but comfortable" },
  { title: "First date this weekend", sub: "Effortless, clearly considered" },
  { title: "Which colours suit me?", sub: "From your colour DNA" },
];

const QUICK = ["Make it more casual", "Something for a wedding", "Gym tomorrow", "What colours suit me?"];

/** One suggested outfit: its pieces, with try-on and save. */
function LookCard({ pieces }: { pieces: WardrobeItem[] }) {
  const wear = useTryOn((state) => state.wear);
  const outfits = useWardrobe((state) => state.outfits);
  const saveOutfit = useWardrobe((state) => state.saveOutfit);

  // An answer may offer two tops to choose between; a saved look keeps one.
  const look = pieces.reduce<WardrobeItem[]>(
    (chosen, piece) => (bodySlot(piece) ? toggleInOutfit(chosen, piece) : [...chosen, piece]),
    []
  );
  const saved = outfits.some(
    (outfit) => outfit.itemIds.length === look.length && look.every((piece) => outfit.itemIds.includes(piece.id))
  );

  const wearable = pieces.some(canTryOn);
  const tryOn = () => {
    wear(pieces);
    // Takes the chat's place. The flow falls back to the photo step if there is none yet.
    router.replace({ pathname: "/try-on", params: { step: "confirm" } });
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={[type.eyebrow, styles.ash]}>Your look</Text>
        <View style={styles.dots}>
          {pieces.map((piece) => (
            <View key={piece.id} style={[styles.dot, { backgroundColor: piece.color }]} />
          ))}
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pieces}>
        {pieces.map((piece) => (
          <View key={piece.id} style={styles.piece}>
            <GarmentThumb item={piece} style={styles.thumb} silhouetteSize={36} />
            <Text numberOfLines={1} style={styles.pieceName}>
              {piece.name}
            </Text>
            <Text numberOfLines={1} style={styles.pieceKind}>
              {piece.category}
            </Text>
          </View>
        ))}
      </ScrollView>

      <View style={styles.cardActions}>
        {wearable ? (
          <Pressable
            onPress={tryOn}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tryOn, pressed && styles.pressed]}
          >
            <HangerIcon size={14} color={colors.paper} />
            <Text style={[type.caps, styles.onInk]}>Try it on</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => saveOutfit(look.map((piece) => piece.id), look[0].occasions[0] ?? "casual")}
          disabled={saved}
          accessibilityRole="button"
          accessibilityState={{ selected: saved, disabled: saved }}
          style={({ pressed }) => [styles.save, !wearable && styles.flex, saved && styles.saved, pressed && styles.pressed]}
        >
          {saved ? <Check size={14} color={colors.paper} /> : <Bookmark size={14} color={colors.ink} />}
          <Text style={[type.caps, saved && styles.onInk]}>{saved ? "Saved" : "Save"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Message({ message, items }: { message: ChatMessage; items: WardrobeItem[] }) {
  if (message.role === "user") {
    return (
      <Animated.View entering={FadeInDown.duration(220)} style={styles.mineRow}>
        <View style={styles.mine}>
          <Text selectable style={styles.mineText}>
            {message.text}
          </Text>
        </View>
      </Animated.View>
    );
  }

  // Looked up now rather than saved with the answer, so a removed piece drops out.
  const pieces = (message.itemIds ?? [])
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is WardrobeItem => item !== undefined);

  return (
    <Animated.View entering={FadeInDown.duration(260)} style={styles.theirsRow}>
      <StylistMark size={28} />
      <View style={styles.flex}>
        <Text selectable style={styles.theirsText}>
          {message.text}
        </Text>
        {pieces.length > 0 ? <LookCard pieces={pieces} /> : null}
      </View>
    </Animated.View>
  );
}

function PulsingDot({ index }: { index: number }) {
  const opacity = useSharedValue(0.25);
  useEffect(() => {
    opacity.value = withDelay(
      index * 150,
      withRepeat(withSequence(withTiming(1, { duration: 500 }), withTiming(0.25, { duration: 500 })), -1, false)
    );
  }, [index, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.thinkingDot, style]} />;
}

function Thinking() {
  return (
    <View accessibilityLiveRegion="polite" style={styles.thinking}>
      <StylistMark size={28} />
      <View style={styles.thinkingDots}>
        {[0, 1, 2].map((index) => (
          <PulsingDot key={index} index={index} />
        ))}
      </View>
      <Text style={[type.small, styles.thinkingText]}>Pulling pieces from your wardrobe</Text>
    </View>
  );
}

interface StylistChatProps {
  onClose: () => void;
  /** Dragging the top of the sheet down closes it. */
  drag: ReturnType<typeof Gesture.Pan>;
}

/** The stylist conversation, inside the sheet drawn by app/chat.tsx. */
export function StylistChat({ onClose, drag }: StylistChatProps) {
  const messages = useChat((state) => state.messages);
  const sending = useChat((state) => state.sending);
  const error = useChat((state) => state.error);
  const send = useChat((state) => state.send);
  const retry = useChat((state) => state.retry);
  const reset = useChat((state) => state.reset);
  const items = useWardrobe((state) => state.items);
  const name = useDisplayName().split(" ")[0];

  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const [draft, setDraft] = useState("");

  const empty = messages.length === 0;
  const ready = draft.trim().length > 0 && !sending;

  const submit = (text: string) => {
    if (sending) return;
    setDraft("");
    void send(text);
  };

  return (
    <View style={styles.flex}>
      <GestureDetector gesture={drag}>
        <View style={styles.top}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <StylistMark size={38} />
            <View style={styles.flex}>
              <Text style={[type.h4, styles.title]}>Your stylist</Text>
              <View style={styles.statusRow}>
                <View style={styles.statusDot} />
                <Text style={type.small}>Styling from your wardrobe</Text>
              </View>
            </View>
            {!empty ? (
              <Pressable
                onPress={reset}
                accessibilityRole="button"
                accessibilityLabel="Start a new conversation"
                style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
              >
                <RotateCcw size={16} strokeWidth={1.5} color={inkAlpha.a70} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close stylist"
              style={({ pressed }) => [styles.headerButton, styles.close, pressed && styles.pressed]}
            >
              <X size={17} strokeWidth={1.5} color={colors.ink} />
            </Pressable>
          </View>
        </View>
      </GestureDetector>

      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={empty ? styles.welcome : styles.thread}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (!empty) scroll.current?.scrollToEnd({ animated: true });
        }}
      >
        {empty ? (
          <>
            <FitName size={type.h2.fontSize} style={[type.h2, styles.hello]}>{`Hello ${name}.`}</FitName>
            <Text style={[type.h2, styles.hello, styles.italic]}>What are we wearing?</Text>
            <Text style={[type.body, styles.intro]}>
              Tell me where you are going, the weather, or the mood, and I will style it from pieces you already
              own. English or Roman Urdu.
            </Text>
            <Text style={[type.eyebrow, styles.ash, styles.tryAsking]}>Try asking</Text>
            {PROMPTS.map((prompt, index) => (
              <Animated.View key={prompt.title} entering={FadeInDown.duration(300).delay(80 + index * 40)}>
                <Pressable
                  onPress={() => submit(prompt.title)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.prompt, pressed && styles.pressed]}
                >
                  <View style={styles.flex}>
                    <Text style={styles.promptTitle}>{prompt.title}</Text>
                    <Text style={[type.small, styles.promptSub]}>{prompt.sub}</Text>
                  </View>
                  <View style={styles.promptArrow}>
                    <ArrowUp size={15} strokeWidth={1.5} color={colors.ash} />
                  </View>
                </Pressable>
              </Animated.View>
            ))}
            <Text style={[type.footnote, styles.notice]}>
              Your message and the list of your pieces, without photos, go to Google Gemini to be answered. It can
              be wrong.
            </Text>
          </>
        ) : (
          messages.map((message) => <Message key={message.id} message={message} items={items} />)
        )}

        {sending ? <Thinking /> : null}

        {error ? (
          <View style={styles.error}>
            <Text style={[type.small, styles.errorText]}>{error}</Text>
            <Pressable
              onPress={() => void retry()}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Text style={type.caps}>Retry</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        {!empty ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.quickRow}
            style={styles.quick}
          >
            {QUICK.map((question) => (
              <Pressable
                key={question}
                onPress={() => submit(question)}
                disabled={sending}
                accessibilityRole="button"
                style={({ pressed }) => [styles.chip, sending && styles.dim, pressed && styles.pressed]}
              >
                <Text style={[type.small, styles.chipText]}>{question}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <View style={styles.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => submit(draft)}
            placeholder="Ask about an outfit, occasion or colour…"
            placeholderTextColor={colors.ash}
            accessibilityLabel="Ask your stylist"
            returnKeyType="send"
            maxLength={MAX_QUESTION}
            style={styles.input}
          />
          <Pressable
            onPress={() => submit(draft)}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !ready }}
            style={({ pressed }) => [styles.send, !ready && styles.dim, pressed && styles.pressed]}
          >
            <ArrowUp size={18} strokeWidth={1.6} color={colors.paper} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ash: { color: colors.ash },
  onInk: { color: colors.paper },
  pressed: { opacity: 0.7 },
  dim: { opacity: 0.35 },

  top: { borderBottomWidth: 1, borderBottomColor: inkAlpha.a8 },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: 10,
    marginBottom: spacing.md,
    backgroundColor: inkAlpha.a15,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: 14,
  },
  title: { lineHeight: 23 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.forest },
  headerButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  close: { backgroundColor: colors.sand },

  welcome: { paddingHorizontal: spacing.xl, paddingTop: 28, paddingBottom: spacing.xl },
  hello: { fontSize: 32, lineHeight: 35 },
  italic: { fontFamily: fonts.displayItalic },
  intro: { marginTop: spacing.md, maxWidth: 300 },
  tryAsking: { marginTop: 28, marginBottom: spacing.sm },
  prompt: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a10,
  },
  promptTitle: { fontFamily: fonts.display, fontSize: 17, lineHeight: 23, color: colors.ink },
  promptSub: { marginTop: 2 },
  promptArrow: { transform: [{ rotate: "45deg" }] },
  notice: { marginTop: spacing.xl },

  thread: { paddingHorizontal: 20, paddingVertical: 20, gap: spacing.xl },
  mineRow: { alignItems: "flex-end" },
  mine: {
    maxWidth: "78%",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: chatRadii.bubble,
    borderBottomRightRadius: chatRadii.tail,
    backgroundColor: colors.ink,
  },
  mineText: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 21, color: colors.paper },
  theirsRow: { flexDirection: "row", gap: spacing.md },
  theirsText: { fontFamily: fonts.display, fontSize: 16, lineHeight: 23, color: colors.ink },

  card: {
    marginTop: spacing.lg,
    padding: 10,
    borderRadius: chatRadii.card,
    borderWidth: 1,
    borderColor: inkAlpha.a8,
    backgroundColor: colors.card,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xs,
    paddingBottom: 10,
  },
  dots: { flexDirection: "row", gap: spacing.xs },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: inkAlpha.a15 },
  pieces: { gap: spacing.sm },
  piece: { width: 92 },
  thumb: { width: 92, height: 123, borderRadius: chatRadii.thumb },
  pieceName: { marginTop: 6, fontFamily: fonts.regular, fontSize: 11, color: colors.ink },
  pieceKind: { fontFamily: fonts.light, fontSize: 10, color: colors.smoke, textTransform: "capitalize" },
  cardActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  tryOn: {
    flex: 1,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderRadius: chatRadii.pill,
    backgroundColor: colors.ink,
  },
  save: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: chatRadii.pill,
    borderWidth: 1,
    borderColor: inkAlpha.a15,
  },
  saved: { borderColor: colors.forest, backgroundColor: colors.forest },

  thinking: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  thinkingDots: { flexDirection: "row", gap: spacing.xs },
  thinkingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink },
  thinkingText: { fontStyle: "italic" },
  error: {
    marginTop: spacing.sm,
    padding: spacing.lg,
    gap: spacing.md,
    alignItems: "flex-start",
    borderRadius: chatRadii.card,
    backgroundColor: colors.sand,
  },
  errorText: { color: colors.ember },

  composer: { paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: inkAlpha.a8, backgroundColor: colors.paper },
  quick: { flexGrow: 0, marginBottom: spacing.md },
  quickRow: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: spacing.sm,
    borderRadius: chatRadii.pill,
    borderWidth: 1,
    borderColor: inkAlpha.a15,
    backgroundColor: colors.card,
  },
  chipText: { color: inkAlpha.a80 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg },
  input: {
    flex: 1,
    height: 50,
    paddingHorizontal: 20,
    borderRadius: chatRadii.pill,
    borderWidth: 1,
    borderColor: inkAlpha.a12,
    backgroundColor: colors.card,
    fontFamily: fonts.regular,
    fontSize: 13.5,
    color: colors.ink,
  },
  send: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
});
