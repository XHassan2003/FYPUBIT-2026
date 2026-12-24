import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import { ItemSheet } from "@/components/ItemSheet";
import { ItemTile } from "@/components/ItemTile";
import { PhotoCard } from "@/components/PhotoCard";
import { Screen } from "@/components/Screen";
import { colors, dna, fonts, gutter, inkAlpha, paperAlpha, shadow, spacing, type } from "@/constants/theme";
import { BRANDS } from "@/data/brands";
import { COLOR_SEASONS } from "@/data/colorSeasons";
import { matchSeason } from "@/data/seasonMatch";
import { CATEGORIES, Category, isOwned, WardrobeItem } from "@/data/wardrobe";
import { useWardrobe } from "@/store/useWardrobe";

const EMPTY_IMAGE = require("@/assets/images/editorial/wardrobe-empty.jpg");
const SHOP_IMAGE = require("@/assets/images/editorial/shop-sample.jpg");
const EXPLORE_IMAGE = require("@/assets/images/editorial/explore-hero.jpg");

// width ÷ height per tile position. Cycling through uneven ratios is what stops
// the two columns from lining up into a plain grid.
const RATIOS = [3 / 4, 4 / 5, 1, 3 / 4, 5 / 6, 4 / 5];

export default function WardrobeScreen() {
  const items = useWardrobe((state) => state.items);
  const removeItem = useWardrobe((state) => state.removeItem);
  const seasonId = useWardrobe((state) => state.profile.colorSeason);
  const season = seasonId ? COLOR_SEASONS[seasonId] : undefined;

  const [filter, setFilter] = useState<Category | "all" | "favourites" | "brands" | "mine">("all");
  const [activeItem, setActiveItem] = useState<WardrobeItem | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<WardrobeItem | null>(null);

  // Profile's "Loved" count opens straight onto the favourites, and Explore onto
  // what was saved there. The value is a time, only there to differ on each
  // visit, so the later of the two is the one just asked for.
  const { favourites = "", brands = "" } = useLocalSearchParams<{ favourites?: string; brands?: string }>();
  const asked = favourites > brands ? favourites : brands;
  const [opened, setOpened] = useState("");
  if (asked && asked !== opened) {
    setOpened(asked);
    setFilter(asked === favourites ? "favourites" : "brands");
  }

  const owned = useMemo(() => items.filter(isOwned), [items]);

  const filtered = useMemo(() => {
    if (filter === "all") return owned;
    if (filter === "favourites") return items.filter((item) => item.favorite);
    if (filter === "brands") return items.filter((item) => item.wanted);
    if (filter === "mine") {
      if (!season) return [];
      return items
        .map((item) => ({ item, match: matchSeason(item, season) }))
        .filter(({ match }) => match?.isMatch)
        .sort((a, b) => b.match!.score - a.match!.score)
        .map(({ item }) => item);
    }
    return owned.filter((item) => item.category === filter);
  }, [items, owned, filter, season]);

  // Alternate down the list so each column stays roughly the same height.
  const columns = useMemo(() => {
    const left: { item: WardrobeItem; index: number }[] = [];
    const right: { item: WardrobeItem; index: number }[] = [];
    filtered.forEach((item, index) => (index % 2 === 0 ? left : right).push({ item, index }));
    return { left, right };
  }, [filtered]);

  const renderColumn = (column: { item: WardrobeItem; index: number }[]) =>
    column.map(({ item, index }) => (
      <ItemTile
        key={item.id}
        item={item}
        index={index}
        ratio={RATIOS[index % RATIOS.length]}
        onPress={() => setActiveItem(item)}
        onLongPress={() => setPendingRemoval(item)}
      />
    ));

  return (
    <Screen
      stickyHeaderIndices={[1]}
      overlay={
        <>
          <ItemSheet item={activeItem} onClose={() => setActiveItem(null)} />

          {pendingRemoval ? (
            <View style={styles.confirmCard}>
              <Text style={type.h4}>Remove {pendingRemoval.name}?</Text>
              <Text style={[type.small, styles.confirmBody]}>
                This takes it out of your wardrobe and styling pool.
              </Text>
              <View style={styles.confirmActions}>
                <Pressable onPress={() => setPendingRemoval(null)} style={styles.keepButton}>
                  <Text style={type.caps}>Keep</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    removeItem(pendingRemoval.id);
                    setPendingRemoval(null);
                  }}
                  style={styles.removeButton}
                >
                  <Text style={[type.caps, styles.removeLabel]}>Remove</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </>
      }
    >
      <View>
        <View style={styles.header}>
          <View>
            <Text style={[type.eyebrow, styles.ash]}>{owned.length} pieces</Text>
            <Text style={[type.h1, styles.title]}>Wardrobe</Text>
          </View>
          <Pressable
            onPress={() => router.push("/add-item")}
            accessibilityRole="button"
            accessibilityLabel="Add a piece"
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          >
            <Ionicons name="add" size={20} color={colors.paper} />
          </Pressable>
        </View>

        <View style={styles.tiles}>
          <PhotoCard
            image={SHOP_IMAGE}
            title={
              <>
                Should I <Text style={styles.italic}>buy this?</Text>
              </>
            }
            note="Scan it first"
            label="Should I buy this? Scan an item before you buy it"
            onPress={() => router.push("/shop")}
            style={styles.tile}
          />
          <PhotoCard
            image={EXPLORE_IMAGE}
            focus={{ left: "75%" }}
            title={
              <>
                Explore <Text style={styles.italic}>brands</Text>
              </>
            }
            note={`${BRANDS.length} shops, try it on`}
            label="Explore brands and try their clothes on"
            onPress={() => router.push("/explore")}
            style={styles.tile}
          />
        </View>
      </View>

      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Chip label="All" selected={filter === "all"} onPress={() => setFilter("all")} />
          <Chip
            label="Favourites"
            selected={filter === "favourites"}
            onPress={() => setFilter("favourites")}
            icon={<Ionicons name="heart" size={11} color={filter === "favourites" ? colors.paper : colors.ember} />}
          />
          <Chip
            label="My colours"
            selected={filter === "mine"}
            onPress={() => setFilter("mine")}
            icon={
              <View style={styles.mineDots}>
                {(season?.pops.slice(0, 3).map(({ hex }) => hex) ?? dna.teaser).map((hex) => (
                  <View key={hex} style={[styles.mineDot, { backgroundColor: hex }]} />
                ))}
              </View>
            }
          />
          <Chip label="From brands" selected={filter === "brands"} onPress={() => setFilter("brands")} />
          {CATEGORIES.map((category) => (
            <Chip
              key={category}
              label={category}
              selected={filter === category}
              onPress={() => setFilter(category)}
            />
          ))}
        </ScrollView>
        <View style={styles.filterRule} />
      </View>

      {filtered.length === 0 && filter === "favourites" ? (
        <EmptyState
          style={styles.empty}
          image={EMPTY_IMAGE}
          title="No favourites yet"
          message="Tap the heart on a piece and it will be kept here."
          actionLabel="Show all pieces"
          onAction={() => setFilter("all")}
        />
      ) : filtered.length === 0 && filter === "mine" ? (
        <EmptyState
          style={styles.empty}
          image={EMPTY_IMAGE}
          title={season ? "None in your colours yet" : "Find your colours first"}
          message={
            season
              ? `Nothing here is ${season.vibe} yet. ${season.pops[0].name} would be a good start.`
              : "Take the Colour DNA quiz and every piece here gets a match score."
          }
          actionLabel={season ? "See my colours" : "Take the quiz"}
          onAction={() => router.push(season ? "/color-dna" : "/color-quiz")}
        />
      ) : filtered.length === 0 && filter === "brands" ? (
        <EmptyState
          style={styles.empty}
          image={EMPTY_IMAGE}
          title="Nothing saved yet"
          message="Browse a brand's website and keep what you like. It waits here until you buy it."
          actionLabel="Explore brands"
          onAction={() => router.push("/explore")}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          style={styles.empty}
          image={EMPTY_IMAGE}
          title={filter === "all" ? "An empty rail" : `No ${filter} yet`}
          message={
            filter === "all"
              ? "Add your first piece and the styling starts working from your own closet."
              : "Nothing catalogued in this category yet. Add a piece to fill the gap."
          }
          actionLabel="Add a piece"
          onAction={() => router.push("/add-item")}
        />
      ) : (
        <View style={styles.grid}>
          <View style={styles.column}>{renderColumn(columns.left)}</View>
          <View style={styles.column}>{renderColumn(columns.right)}</View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ash: { color: colors.ash },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xl,
  },
  title: { marginTop: 10 },
  addButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: colors.ink },
  pressed: { opacity: 0.85 },

  tiles: { flexDirection: "row", gap: 10, paddingHorizontal: gutter, paddingBottom: spacing.sm },
  tile: { flex: 1, height: 168 },
  italic: { fontFamily: fonts.displayItalic },

  filterBar: { backgroundColor: paperAlpha.a95 },
  filterRow: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: gutter, paddingVertical: spacing.md },
  mineDots: { flexDirection: "row", gap: 2 },
  mineDot: { width: 7, height: 7, borderRadius: 4 },
  filterRule: { height: 1, backgroundColor: inkAlpha.a8 },

  empty: { marginTop: spacing.xl },
  grid: { flexDirection: "row", gap: spacing.lg, paddingHorizontal: gutter, paddingTop: spacing.xl },
  column: { flex: 1 },

  confirmCard: {
    position: "absolute",
    left: gutter,
    right: gutter,
    bottom: spacing.xl,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: inkAlpha.a12,
    padding: spacing.xl,
    ...shadow.lift,
  },
  confirmBody: { marginTop: 6 },
  confirmActions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
  keepButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: inkAlpha.a20,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  removeButton: { flex: 1, backgroundColor: colors.ember, paddingVertical: spacing.md, alignItems: "center" },
  removeLabel: { color: colors.paper },
});
