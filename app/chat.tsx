import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chip } from "@/components/Chip";
import { GarmentThumb } from "@/components/GarmentThumb";
import { Screen } from "@/components/Screen";
import { colors, fonts, gutter, inkAlpha, spacing, type } from "@/constants/theme";
import { canTryOn, WardrobeItem } from "@/data/wardrobe";
import { ChatMessage, MAX_QUESTION, useChat } from "@/store/useChat";
import { useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";

const STARTERS = [
  "What should I wear to university?",
  "Outfit for a dawat",
  "Which colours suit me?",
  "What is my wardrobe missing?",
];

/** One side of the conversation, with any pieces an answer recommends. */
function Bubble({ message, items }: { message: ChatMessage; items: WardrobeItem[] }) {
  const wear = useTryOn((state) => state.wear);
  const mine = message.role === "user";
  // Looked up now rather than saved with the answer, so a removed piece drops out.
  const pieces = (message.itemIds ?? [])
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is WardrobeItem => item !== undefined);

  const tryOn = () => {
    wear(pieces);
    // The flow falls back to the photo step if there is no photo yet.
    router.push({ pathname: "/try-on", params: { step: "confirm" } });
  };

  return (
    <Animated.View entering={FadeInDown.duration(260)} style={mine ? styles.mineRow : styles.theirsRow}>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        <Text selectable style={[styles.bubbleText, mine && styles.mineText]}>
          {message.text}
        </Text>
      </View>

      {pieces.length > 0 ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pieces}>
            {pieces.map((piece) => (
              <View key={piece.id} style={styles.piece}>
                <GarmentThumb item={piece} style={styles.thumb} silhouetteSize={40} />
                <Text style={[type.small, styles.pieceName]} numberOfLines={1}>
                  {piece.name}
                </Text>
              </View>
            ))}
          </ScrollView>
          {pieces.some(canTryOn) ? (
            <Pressable
              onPress={tryOn}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [styles.tryOn, pressed && styles.pressed]}
            >
              <Text style={type.caps}>Try these on</Text>
              <Ionicons name="arrow-forward" size={12} color={colors.ink} />
            </Pressable>
          ) : null}
        </>
      ) : null}
    </Animated.View>
  );
}

export default function ChatScreen() {
  const messages = useChat((state) => state.messages);
  const sending = useChat((state) => state.sending);
  const error = useChat((state) => state.error);
  const send = useChat((state) => state.send);
  const retry = useChat((state) => state.retry);
  const reset = useChat((state) => state.reset);
  const items = useWardrobe((state) => state.items);

  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const [draft, setDraft] = useState("");

  const ready = draft.trim().length > 0 && !sending;

  const submit = (text: string) => {
    if (sending) return;
    setDraft("");
    void send(text);
  };

  return (
    // Android no longer resizes the window for the keyboard, so both platforms pad.
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <Screen
        variant="modal"
        scroll={false}
        assistant={false}
        header={
          <View style={styles.header}>
            <Text style={type.eyebrow}>Your stylist</Text>
            <View style={styles.headerActions}>
              {messages.length > 0 ? (
                <Pressable
                  onPress={reset}
                  accessibilityRole="button"
                  hitSlop={8}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Text style={[type.caps, styles.ash]}>New chat</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => router.back()}
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={8}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Ionicons name="close" size={20} color={inkAlpha.a70} />
              </Pressable>
            </View>
          </View>
        }
      >
        <ScrollView
          ref={scroll}
          style={styles.flex}
          contentContainerStyle={styles.thread}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        >
          {messages.length === 0 ? (
            <View>
              <Text style={type.h2}>Ask me what to wear.</Text>
              <Text style={[type.body, styles.intro]}>
                I answer from your own wardrobe, in English or Roman Urdu.
              </Text>
              <View style={styles.starters}>
                {STARTERS.map((starter) => (
                  <Chip key={starter} label={starter} selected={false} onPress={() => submit(starter)} />
                ))}
              </View>
              <Text style={[type.footnote, styles.notice]}>
                Your message and the list of your pieces, without photos, go to Google Gemini to be
                answered. It can be wrong.
              </Text>
            </View>
          ) : (
            messages.map((message) => <Bubble key={message.id} message={message} items={items} />)
          )}

          {sending ? (
            <Text accessibilityLiveRegion="polite" style={[type.small, styles.thinking]}>
              Thinking…
            </Text>
          ) : null}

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

        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Ask about an outfit"
            placeholderTextColor={colors.ash}
            accessibilityLabel="Your question"
            maxLength={MAX_QUESTION}
            multiline
            style={styles.input}
          />
          <Pressable
            onPress={() => submit(draft)}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityLabel="Send"
            accessibilityState={{ disabled: !ready }}
            style={({ pressed }) => [styles.send, !ready && styles.sendOff, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-up" size={18} color={colors.paper} />
          </Pressable>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ash: { color: colors.ash },
  pressed: { opacity: 0.6 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a10,
  },
  headerActions: { flexDirection: "row", alignItems: "center", gap: spacing.xl },

  thread: { paddingHorizontal: gutter, paddingVertical: spacing.xl, gap: spacing.lg },
  intro: { marginTop: spacing.md },
  starters: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xl },
  notice: { marginTop: spacing.xxl },

  mineRow: { alignItems: "flex-end" },
  theirsRow: { alignItems: "flex-start" },
  bubble: { maxWidth: "85%", paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  mine: { backgroundColor: colors.ink },
  theirs: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  bubbleText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.ink },
  mineText: { color: colors.paper },

  pieces: { gap: spacing.sm, paddingTop: spacing.sm },
  piece: { width: 88 },
  thumb: { width: 88, height: 112 },
  pieceName: { marginTop: spacing.xs },
  tryOn: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },

  thinking: { fontFamily: fonts.displayItalic },
  error: { backgroundColor: colors.sand, padding: spacing.lg, gap: spacing.md, alignItems: "flex-start" },
  errorText: { color: colors.ember },

  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.md,
    paddingHorizontal: gutter,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: inkAlpha.a10,
    backgroundColor: colors.paper,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: inkAlpha.a20,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: colors.ink,
  },
  send: { width: 40, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: colors.ink },
  sendOff: { backgroundColor: inkAlpha.a25 },
});
