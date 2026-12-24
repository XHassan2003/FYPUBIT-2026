import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, WebViewMessageEvent } from "react-native-webview";
import { BrandTile } from "@/components/BrandTile";
import { Chip } from "@/components/Chip";
import { HangerIcon } from "@/components/HangerIcon";
import { Screen } from "@/components/Screen";
import { colors, gradients, gutter, inkAlpha, paperAlpha, spacing, type } from "@/constants/theme";
import { Brand, brandFor, BRANDS, entrance, hostOf, SHOP_TAGS, ShopTag } from "@/data/brands";
import { pageKey, readPageScript, readProduct } from "@/data/product";
import { useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";

/**
 * Explore: a brand's own website inside the app, with a button that keeps the
 * product on screen.
 *
 * The shop is shown as it is. Saving takes the product's name, its page and the
 * *address* of its photograph, then hands them to Add Piece to be checked, so
 * no copy of a brand's picture is stored by Atelier.
 */

const HERO = require("@/assets/images/editorial/explore-hero.jpg");

/** A page that has not answered by now is not going to. */
const READ_TIMEOUT_MS = 5000;

const openSaved = () => router.dismissTo({ pathname: "/wardrobe", params: { brands: String(Date.now()) } });

function IconButton({
  name,
  label,
  onPress,
  disabled,
}: {
  name: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.icon, pressed && styles.pressed, disabled && styles.faded]}
    >
      <Ionicons name={name} size={19} color={colors.ink} />
    </Pressable>
  );
}

/** Two to a row, with an empty place kept beside a shop left on its own. */
function inPairs<T>(all: T[]): [T, T | undefined][] {
  return all.flatMap((first, at) => (at % 2 === 0 ? [[first, all[at + 1]] as [T, T | undefined]] : []));
}

function Shops({
  tag,
  onTag,
  onOpen,
}: {
  tag?: ShopTag;
  onTag: (tag?: ShopTag) => void;
  onOpen: (url: string) => void;
}) {
  const savedCount = useWardrobe((state) => state.items.filter((item) => item.wanted).length);
  const rows = inPairs(BRANDS.filter((brand) => entrance(brand, tag)));

  return (
    <Screen
      variant="modal"
      stickyHeaderIndices={[1]}
      header={
        <View style={styles.header}>
          <Text style={[type.eyebrow, styles.flex]}>Explore</Text>
          {savedCount > 0 ? (
            <Pressable
              onPress={openSaved}
              accessibilityRole="button"
              accessibilityLabel={`See your ${savedCount} saved ${savedCount === 1 ? "piece" : "pieces"}`}
              style={({ pressed }) => [styles.saved, pressed && styles.pressed]}
            >
              <Ionicons name="bookmark" size={12} color={colors.ember} />
              <Text style={type.caps}>{savedCount} saved</Text>
            </Pressable>
          ) : null}
          <IconButton name="close" label="Close" onPress={() => router.back()} />
        </View>
      }
    >
      <View style={styles.hero}>
        <Image source={HERO} style={styles.heroImage} contentFit="cover" transition={400} />
        <LinearGradient colors={gradients.captionShade} style={styles.heroShade} pointerEvents="none" />
        <View style={styles.heroWords}>
          <Text style={[type.hero, styles.onDark]}>Love it?</Text>
          <Text style={[type.heroItalic, styles.onDark]}>Try it on first.</Text>
          <Text style={[type.body, styles.heroNote]}>Open a brand, save what you like, see it on you.</Text>
        </View>
      </View>

      <View style={styles.filters}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Chip label="All brands" selected={!tag} onPress={() => onTag(undefined)} />
          {SHOP_TAGS.map((option) => (
            <Chip key={option} label={option} selected={tag === option} onPress={() => onTag(option)} />
          ))}
        </ScrollView>
      </View>

      <View style={styles.grid}>
        {rows.map(([left, right]) => (
          <View key={left.id} style={styles.row}>
            <BrandTile brand={left} onPress={() => onOpen(entrance(left, tag)!.url)} />
            {right ? (
              <BrandTile brand={right} onPress={() => onOpen(entrance(right, tag)!.url)} />
            ) : (
              <View style={styles.flex} />
            )}
          </View>
        ))}
      </View>

      <Text style={[type.footnote, styles.notice]}>
        Names and logos belong to their brands. Atelier is not connected with them: prices, orders and returns are
        between you and the shop.
      </Text>
    </Screen>
  );
}

function Shop({ start, onClose }: { start: string; onClose: () => void }) {
  const items = useWardrobe((state) => state.items);
  const insets = useSafeAreaInsets();

  const web = useRef<WebView<object>>(null);
  /** The save being waited on. Anything the page posts without it is ignored. */
  const request = useRef<string | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const [uri, setUri] = useState(start);
  const [page, setPage] = useState({ url: start, canGoBack: false });
  const [progress, setProgress] = useState(0);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState<string>();
  const [failed, setFailed] = useState(false);

  const brand: Brand | undefined = brandFor(page.url);
  const sections = (brand ?? brandFor(start))?.sections ?? [];
  const saved = items.find((item) => item.link && item.link === pageKey(page.url));

  useEffect(() => () => clearTimeout(timer.current), []);

  // Android's back button walks back through the shop before it leaves it. Only
  // while this screen is in front: Add Piece opens on top and needs its own.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
        if (page.canGoBack) web.current?.goBack();
        else onClose();
        return true;
      });
      return () => subscription.remove();
    }, [page.canGoBack, onClose])
  );

  const settle = (message?: string) => {
    clearTimeout(timer.current);
    request.current = undefined;
    setReading(false);
    setNote(message);
  };

  const save = () => {
    const id = String(Date.now());
    request.current = id;
    setNote(undefined);
    setReading(true);
    timer.current = setTimeout(() => settle("This page did not answer. Wait for it to load, then try again."), READ_TIMEOUT_MS);
    web.current?.injectJavaScript(readPageScript(id));
  };

  const receive = (event: WebViewMessageEvent) => {
    if (!request.current || !brandFor(event.nativeEvent.url)) return;
    const product = readProduct(event.nativeEvent.data, request.current);
    if (product === undefined) return;
    if (!product) {
      settle("Open one product first, then tap Save.");
      return;
    }
    settle();
    router.push({ pathname: "/add-item", params: { ...product } });
  };

  const tryOn = () => {
    if (!saved) return;
    useTryOn.getState().wear([saved]);
    router.push({ pathname: "/try-on", params: { step: "confirm" } });
  };

  return (
    <Screen
      variant="modal"
      scroll={false}
      header={
        <View>
          <View style={styles.bar}>
            <IconButton name="close" label="Close the shop" onPress={onClose} />
            {/* Always the real address, so it is clear whose page this is. */}
            <View style={styles.address}>
              {page.url.startsWith("https://") ? <Ionicons name="lock-closed" size={11} color={colors.smoke} /> : null}
              <Text numberOfLines={1} style={type.label}>
                {hostOf(page.url) ?? "Loading"}
              </Text>
            </View>
            <IconButton
              name="open-outline"
              label="Open in your browser"
              onPress={() => {
                Linking.openURL(page.url).catch(() => setNote("Could not open your browser."));
              }}
            />
          </View>
          <View style={styles.track}>
            {progress < 1 && !failed ? <View style={[styles.fill, { width: `${progress * 100}%` }]} /> : null}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sections}>
            {sections.map((section) => (
              <Chip
                key={section.url}
                label={section.label}
                selected={pageKey(section.url) === pageKey(page.url)}
                onPress={() => web.current?.injectJavaScript(`location.href = ${JSON.stringify(section.url)}; true;`)}
              />
            ))}
          </ScrollView>
        </View>
      }
      footer={
        <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          {note ? (
            <Text accessibilityLiveRegion="polite" style={[type.small, styles.note]}>
              {note}
            </Text>
          ) : saved ? (
            <Text style={[type.small, styles.note]}>
              {saved.wanted ? "Saved. It is in your wardrobe, under From brands." : "This one is already in your wardrobe."}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <IconButton
              name="chevron-back"
              label="Back a page"
              onPress={() => web.current?.goBack()}
              disabled={!page.canGoBack}
            />
            <IconButton name="refresh" label="Reload" onPress={() => web.current?.reload()} />
            <Pressable
              onPress={saved ? tryOn : save}
              disabled={reading || failed || (!brand && !saved)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.save,
                pressed && styles.pressed,
                (failed || (!brand && !saved)) && styles.faded,
              ]}
            >
              {reading ? (
                <ActivityIndicator size="small" color={colors.paper} />
              ) : saved ? (
                <HangerIcon size={15} color={colors.paper} />
              ) : (
                <Ionicons name="bookmark-outline" size={15} color={colors.paper} />
              )}
              <Text numberOfLines={1} style={[type.capsButton, styles.onDark]}>
                {reading ? "Reading" : saved ? "Try it on me" : "Save to Atelier"}
              </Text>
            </Pressable>
          </View>
        </View>
      }
    >
      <WebView<object>
        ref={web}
        source={{ uri }}
        style={styles.flex}
        onMessage={receive}
        // Everything reaches the check below rather than being handed to the
        // phone, so a page cannot open another app by itself.
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={({ url }) => /^(https?|about):/i.test(url)}
        // Links that ask for a new tab open here, there being no tabs.
        onOpenWindow={({ nativeEvent }) => {
          if (nativeEvent.targetUrl.startsWith("https://")) setUri(nativeEvent.targetUrl);
        }}
        onLoadStart={() => {
          setFailed(false);
          settle();
        }}
        onLoadProgress={({ nativeEvent }) => setProgress(nativeEvent.progress)}
        onNavigationStateChange={({ url, canGoBack }) => setPage({ url, canGoBack })}
        onError={() => {
          setFailed(true);
          settle();
        }}
        renderError={() => (
          <View style={styles.error}>
            <Text style={[type.h3, styles.centred]}>The shop did not open</Text>
            <Text style={[type.body, styles.centred]}>Check your internet connection, then reload.</Text>
          </View>
        )}
        allowsBackForwardNavigationGestures
      />
    </Screen>
  );
}

export default function ExploreScreen() {
  // A saved piece opens straight onto its own page. Only ever a shop we list:
  // this screen can be reached by a link from outside the app.
  const { url } = useLocalSearchParams<{ url?: string }>();
  const linked = brandFor(url) ? url : undefined;
  const [page, setPage] = useState(linked);
  // Kept here so that leaving a shop comes back to the same choice of shops.
  const [tag, setTag] = useState<ShopTag>();

  const close = useCallback(() => {
    if (linked) router.back();
    else setPage(undefined);
  }, [linked]);

  return page ? <Shop start={page} onClose={close} /> : <Shops tag={tag} onTag={setTag} onOpen={setPage} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  faded: { opacity: 0.35 },
  onDark: { color: colors.paper },
  centred: { textAlign: "center" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingLeft: gutter,
    paddingRight: spacing.md,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: inkAlpha.a10,
  },
  saved: { flexDirection: "row", alignItems: "center", gap: 6, height: 44, paddingHorizontal: spacing.sm },

  hero: { height: 236, justifyContent: "flex-end", overflow: "hidden", backgroundColor: colors.ink },
  heroImage: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  heroShade: { position: "absolute", right: 0, bottom: 0, left: 0, height: "85%" },
  heroWords: { paddingHorizontal: gutter, paddingBottom: spacing.lg },
  heroNote: { marginTop: spacing.sm, color: paperAlpha.a85 },

  filters: { backgroundColor: colors.paper },
  filterRow: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: gutter, paddingVertical: spacing.md },

  grid: { gap: spacing.xl, paddingHorizontal: gutter, paddingTop: spacing.xs },
  row: { flexDirection: "row", gap: spacing.md },
  notice: { marginTop: spacing.xl, paddingHorizontal: gutter, textAlign: "center" },

  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.sm },
  address: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  sections: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  track: { height: 2, backgroundColor: inkAlpha.a10 },
  fill: { height: 2, backgroundColor: colors.ember },

  foot: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: inkAlpha.a10,
    backgroundColor: colors.paper,
  },
  note: { textAlign: "center", color: colors.ink, paddingBottom: spacing.sm },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  save: {
    flex: 1,
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: colors.ink,
  },
  error: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    padding: gutter,
    backgroundColor: colors.paper,
  },
});
