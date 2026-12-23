import { ReactNode, useState } from "react";
import { ScrollView, StyleSheet, View, ViewStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Edge, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, spacing } from "@/constants/theme";
import { StylistButton } from "./StylistButton";

const TOP_ONLY: Edge[] = ["top"];

interface ScreenProps {
  children: ReactNode;
  /**
   * `tab` leaves room under the content for the tab bar; `modal` is presented
   * by the Stack, so it only needs its own bottom inset.
   */
  variant?: "tab" | "modal";
  /** Pinned above the scroll view — the sticky bars the web build used. */
  header?: ReactNode;
  /** Pinned below the scroll view. It pads its own bottom inset. */
  footer?: ReactNode;
  /** Rendered over the scroll view, e.g. the wardrobe's removal confirmation. */
  overlay?: ReactNode;
  scroll?: boolean;
  contentStyle?: ViewStyle;
  /** Indices of direct children that should pin to the top as they scroll past. */
  stickyHeaderIndices?: number[];
}

export function Screen({
  children,
  variant = "tab",
  header,
  footer,
  overlay,
  scroll = true,
  contentStyle,
  stickyHeaderIndices,
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = useState(0);

  return (
    // Bottom is left to the tab bar (tab screens) or the Stack's sheet (modals).
    <SafeAreaView style={styles.safe} edges={TOP_ONLY}>
      {/* Its own box, so the floating button cannot be dragged under the status bar. */}
      <View style={styles.flex}>
        <Animated.View entering={FadeIn.duration(320)} style={styles.flex}>
          {header}
          {scroll ? (
            <ScrollView
              style={styles.flex}
              contentContainerStyle={[variant === "tab" ? styles.tabContent : styles.modalContent, contentStyle]}
              showsVerticalScrollIndicator={false}
              stickyHeaderIndices={stickyHeaderIndices}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.flex, contentStyle]}>{children}</View>
          )}
          {footer ? (
            <View onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}>{footer}</View>
          ) : null}
        </Animated.View>
        {/* Before the overlay, so a confirmation card draws over the button. A
            modal runs to the bottom edge; a tab screen ends at the tab bar. */}
        <StylistButton bottomInset={footer ? footerHeight : variant === "modal" ? insets.bottom : 0} />
        {overlay}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  tabContent: { paddingBottom: spacing.xxxl * 2 },
  // Room to scroll the last control clear of the stylist button.
  modalContent: { paddingBottom: spacing.xxxl * 2 },
});
