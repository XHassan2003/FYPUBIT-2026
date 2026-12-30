import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, paperAlpha, spacing } from "@/constants/theme";

interface PhotoViewerProps {
  visible: boolean;
  uri: string;
  onClose: () => void;
  /** Shown opposite the close button, over the picture. */
  controls?: ReactNode;
  /** Shown under the picture, so it never covers it. */
  footer?: ReactNode;
}

/** One picture, whole and uncropped, on the full screen. */
export function PhotoViewer({ visible, uri, onClose, controls, footer }: PhotoViewerProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Pressable
          style={styles.fill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close full screen"
        >
          <Image source={{ uri }} style={styles.fill} contentFit="contain" transition={200} />
        </Pressable>
        {footer}

        <View style={[styles.bar, { top: insets.top + spacing.lg }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={10}
            style={styles.close}
          >
            <Ionicons name="close" size={20} color={paperAlpha.a85} />
          </Pressable>
          {controls}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ink },
  fill: { flex: 1 },
  bar: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  // A backing, so the button reads over a pale picture.
  close: { padding: spacing.sm, backgroundColor: colors.ink },
});
