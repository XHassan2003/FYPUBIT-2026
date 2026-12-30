import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/components/EmptyState";
import { PhotoViewer } from "@/components/PhotoViewer";
import { Screen } from "@/components/Screen";
import { colors, gutter, inkAlpha, paperAlpha, spacing, type } from "@/constants/theme";
import { saveToPhotos, shareLook } from "@/store/useTryOn";
import { HISTORY_LIMIT, historyUri, PastTryOn, useTryOnHistory } from "@/store/useTryOnHistory";
import { useWardrobe } from "@/store/useWardrobe";

const madeOn = (entry: PastTryOn) =>
  new Date(entry.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" }) +
  ", " +
  new Date(entry.createdAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export default function TryOnHistoryScreen() {
  const owner = useWardrobe((state) => state.ownerId);
  const entries = useTryOnHistory((state) => state.entries);
  const remove = useTryOnHistory((state) => state.remove);
  const mine = useMemo(() => entries.filter((entry) => entry.owner === owner), [entries, owner]);

  const [openId, setOpenId] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [problem, setProblem] = useState<string>();
  const open = mine.find((entry) => entry.id === openId);

  const show = (id?: string) => {
    setOpenId(id);
    setSaved(false);
    setProblem(undefined);
  };

  const onSave = async (entry: PastTryOn) => {
    const failed = await saveToPhotos(historyUri(entry));
    setProblem(failed);
    setSaved(!failed);
  };

  const onShare = async (entry: PastTryOn) => {
    setProblem(await shareLook(historyUri(entry), entry.mimeType));
  };

  const onDelete = (entry: PastTryOn) => {
    Alert.alert("Delete this picture?", "It cannot be brought back. Copies in your photos stay.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          show(undefined);
          remove(entry.id);
        },
      },
    ]);
  };

  return (
    <Screen
      variant="modal"
      header={
        <View style={styles.header}>
          <Text style={type.eyebrow}>Try-on history</Text>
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
      }
    >
      {mine.length === 0 ? (
        <EmptyState
          title="No try-ons yet"
          message="Every try-on you make is kept here, so you can save it later."
        />
      ) : (
        <>
          <Text style={[type.small, styles.note]}>
            Your newest {HISTORY_LIMIT} are kept on this phone. Tap one to save or share it.
          </Text>
          <View style={styles.grid}>
            {mine.map((entry) => (
              <Pressable
                key={entry.id}
                onPress={() => show(entry.id)}
                accessibilityRole="button"
                accessibilityLabel={`Try-on from ${madeOn(entry)}: ${entry.pieces.join(", ")}`}
                style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              >
                <Image source={{ uri: historyUri(entry) }} style={styles.picture} contentFit="cover" transition={200} />
                <Text style={[type.eyebrow, styles.date]}>{madeOn(entry)}</Text>
                <Text style={[type.small, styles.pieces]} numberOfLines={2}>
                  {entry.pieces.join(" + ")}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      {open ? (
        <PhotoViewer
          visible
          uri={historyUri(open)}
          onClose={() => show(undefined)}
          footer={
            <View style={styles.footer}>
              {problem ? <Text style={[type.small, styles.problem]}>{problem}</Text> : null}
              <View style={styles.actions}>
                <Action
                  icon={saved ? "checkmark" : "download-outline"}
                  label={saved ? "In your photos" : "To photos"}
                  onPress={() => onSave(open)}
                  disabled={saved}
                />
                <Action icon="share-outline" label="Share" onPress={() => onShare(open)} />
                <Action icon="trash-outline" label="Delete" onPress={() => onDelete(open)} />
              </View>
            </View>
          }
        />
      ) : null}
    </Screen>
  );
}

interface ActionProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

function Action({ icon, label, onPress, disabled }: ActionProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={18} color={paperAlpha.a85} />
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  note: { paddingHorizontal: gutter, paddingTop: spacing.xl, color: colors.ash },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.xl,
    paddingHorizontal: gutter,
    paddingTop: spacing.lg,
  },
  tile: { width: "48%" },
  picture: { width: "100%", aspectRatio: 3 / 4, backgroundColor: colors.sand },
  date: { marginTop: spacing.sm, color: colors.ash },
  pieces: { marginTop: spacing.xs },
  footer: { paddingHorizontal: gutter, paddingVertical: spacing.lg, gap: spacing.md },
  problem: { textAlign: "center", color: colors.paper },
  actions: { flexDirection: "row" },
  action: { flex: 1, alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  actionLabel: {
    fontFamily: type.caps.fontFamily,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: paperAlpha.a85,
  },
});
