import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInRight, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Face } from "@/components/Face";
import { Screen } from "@/components/Screen";
import { colors, dna, fonts, gutter, inkAlpha, paperAlpha, spacing, type } from "@/constants/theme";
import { COLOR_QUIZ, computeSeason, QuizOption } from "@/data/colorSeasons";
import { isLight } from "@/data/harmony";
import { useSelfie } from "@/store/useSelfie";
import { useWardrobe } from "@/store/useWardrobe";

export default function ColorQuizScreen() {
  const setColorSeason = useWardrobe((state) => state.setColorSeason);
  const { uri, setTone, choose: chooseSelfie } = useSelfie();

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<QuizOption[]>([]);
  const question = COLOR_QUIZ[step];

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(((step + 1) / COLOR_QUIZ.length) * 100, { duration: 500 });
  }, [step, progress]);
  const progressStyle = useAnimatedStyle(() => ({ width: `${progress.value}%` }));

  const choose = (option: QuizOption) => {
    Haptics.selectionAsync().catch(() => {});
    if (question.kind === "skin") setTone(option.drape![0]);

    const next = [...answers.slice(0, step), option];
    setAnswers(next);
    if (step + 1 < COLOR_QUIZ.length) {
      setStep(step + 1);
      return;
    }
    setColorSeason(computeSeason(next));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.replace("/color-dna");
  };

  return (
    <Screen
      variant="modal"
      header={
        <View style={styles.header}>
          <Pressable
            onPress={() => (step === 0 ? router.back() : setStep(step - 1))}
            accessibilityRole="button"
            accessibilityLabel={step === 0 ? "Close" : "Previous question"}
            hitSlop={10}
          >
            <Ionicons name={step === 0 ? "close" : "arrow-back"} size={22} color={colors.ink} />
          </Pressable>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, progressStyle]}>
              <LinearGradient colors={dna.teaser} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.fillColor} />
            </Animated.View>
          </View>
          <Text style={styles.count}>
            {step + 1}/{COLOR_QUIZ.length}
          </Text>
        </View>
      }
    >
      <Animated.View key={question.id} entering={FadeInRight.duration(350)} style={styles.body}>
        <Text style={styles.question}>{question.question}</Text>
        <Text style={styles.hint}>{question.hint}</Text>

        {question.kind === "skin" ? (
          <View style={styles.tones}>
            {question.options.map((option) => (
              <Pressable
                key={option.label}
                onPress={() => choose(option)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.tone, pressed && styles.pressed]}
              >
                <View style={[styles.toneDot, { backgroundColor: option.drape![0] }]} />
                <Text style={styles.toneLabel}>{option.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {question.kind === "drape" ? (
          <>
            <View style={styles.drapes}>
              {question.options.map((option) => (
                <Pressable
                  key={option.label}
                  onPress={() => choose(option)}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.drape, pressed && styles.drapePressed]}
                >
                  <LinearGradient
                    colors={
                      option.drape!.length > 1
                        ? (option.drape as [string, string, ...string[]])
                        : [option.drape![0], option.drape![0]]
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.drapeFill}
                  >
                    <Face size={112} />
                    <Text
                      style={[styles.drapeLabel, { color: isLight(option.drape![0]) ? colors.ink : colors.paper }]}
                    >
                      {option.label}
                    </Text>
                  </LinearGradient>
                </Pressable>
              ))}
            </View>
            <Pressable
              onPress={chooseSelfie}
              accessibilityRole="button"
              style={({ pressed }) => [styles.selfie, pressed && styles.pressed]}
            >
              <Ionicons name="camera-outline" size={18} color={colors.ink} />
              <View style={styles.selfieText}>
                <Text style={styles.selfieTitle}>{uri ? "Change selfie" : "Add a selfie to see it on you"}</Text>
                <Text style={type.small}>Stays on your phone. Never uploaded.</Text>
              </View>
            </Pressable>
          </>
        ) : null}

        {question.kind === "list" ? (
          <View style={styles.list}>
            {question.options.map((option) => (
              <Pressable
                key={option.label}
                onPress={() => choose(option)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
              >
                <View style={styles.selfieText}>
                  <Text style={styles.optionLabel}>{option.label}</Text>
                  {option.hint ? <Text style={type.small}>{option.hint}</Text> : null}
                </View>
                <Ionicons name="arrow-forward" size={16} color={colors.smoke} />
              </Pressable>
            ))}
          </View>
        ) : null}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.7 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    paddingHorizontal: gutter,
    paddingVertical: spacing.lg,
    backgroundColor: paperAlpha.a95,
  },
  track: { flex: 1, height: 8, borderRadius: dna.pill, overflow: "hidden", backgroundColor: inkAlpha.a8 },
  fill: { height: "100%", borderRadius: dna.pill, overflow: "hidden" },
  fillColor: { flex: 1 },
  count: { fontFamily: fonts.medium, fontSize: 13, color: colors.smoke },

  body: { paddingHorizontal: gutter, paddingTop: spacing.xl },
  question: { fontFamily: fonts.display, fontSize: 36, lineHeight: 41, color: colors.ink },
  hint: { marginTop: spacing.md, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.smoke },

  tones: { flexDirection: "row", flexWrap: "wrap", rowGap: spacing.xl, marginTop: spacing.xxl },
  tone: { width: "33.33%", alignItems: "center" },
  toneDot: { width: 88, height: 88, borderRadius: 44 },
  toneLabel: { marginTop: spacing.md, fontFamily: fonts.medium, fontSize: 14, color: colors.ink },

  drapes: { flexDirection: "row", gap: spacing.md, marginTop: spacing.xxl },
  drape: { flex: 1, height: 300, borderRadius: dna.radius, overflow: "hidden", borderWidth: 1, borderColor: inkAlpha.a10 },
  drapePressed: { transform: [{ scale: 0.97 }] },
  drapeFill: { flex: 1, alignItems: "center", justifyContent: "space-between", paddingTop: 56, paddingBottom: spacing.xl },
  drapeLabel: { fontFamily: fonts.semibold, fontSize: 17 },

  selfie: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.lg,
    paddingHorizontal: 20,
    paddingVertical: spacing.lg,
    borderRadius: dna.radius,
    backgroundColor: colors.sand,
  },
  selfieText: { flex: 1 },
  selfieTitle: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink },

  list: { gap: spacing.md, marginTop: spacing.xxl },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 72,
    paddingHorizontal: 20,
    paddingVertical: spacing.lg,
    borderRadius: dna.radius,
    backgroundColor: colors.card,
  },
  optionPressed: { backgroundColor: colors.sand },
  optionLabel: { fontFamily: fonts.medium, fontSize: 17, lineHeight: 23, color: colors.ink },
});
