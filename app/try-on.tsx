import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ConfirmStep,
  ConfirmStepFooter,
  GeneratingStep,
  ItemStep,
  ItemStepFooter,
  PhotoStep,
  ResultStep,
  Step,
  Toast,
  TryOnError,
  TryOnHeader,
} from "@/components/TryOnSteps";
import { StylistButton } from "@/components/StylistButton";
import { colors, spacing } from "@/constants/theme";
import { canTryOn, Category, Occasion, WardrobeItem } from "@/data/wardrobe";
import { keepLook, useTryOn } from "@/store/useTryOn";
import { useWardrobe } from "@/store/useWardrobe";

/**
 * Virtual try-on: your photo, your look, a last look at both, the wait, and
 * the result.
 *
 * The drawing is in components/TryOnSteps.tsx and the work is in
 * store/useTryOn.ts. What lives here is the order things happen in, and the
 * rule that nothing is generated until the person has seen exactly what is
 * about to be sent.
 *
 * The state is a store rather than local because Home shares it: a photo
 * chosen there is already chosen by the time this screen opens.
 */

/**
 * How long each line of the generating copy holds. The web build ticked every
 * 700ms, which suits a mocked result — a real generation runs tens of seconds,
 * and four lines that finish in three of them leave the screen frozen for the
 * rest of the wait.
 */
const STAGE_MS = 7000;

/**
 * How many ticks before the wait is admitted to be a long one — about 45
 * seconds. A clean photograph comes back in roughly ten, so by here the model is
 * labouring over something it cannot read easily, and saying so beats a frozen
 * line of copy. The service logs the same judgement at 30s (SLOW_GENERATION_S);
 * this one is later because a user watching a spinner needs more patience than
 * a log file does.
 */
const SLOW_AFTER_TICKS = 7;

const TOAST_MS = 2400;

export default function TryOnScreen() {
  const params = useLocalSearchParams<{ step?: string; occasion?: string }>();

  const wardrobe = useWardrobe((state) => state.items);
  const saveOutfit = useWardrobe((state) => state.saveOutfit);

  // Shared with Home, so a photo or a piece chosen there is already chosen here.
  const photo = useTryOn((state) => state.photo);
  const photoConcern = useTryOn((state) => state.photoConcern);
  const itemIds = useTryOn((state) => state.itemIds);
  const candidate = useTryOn((state) => state.candidate);
  const result = useTryOn((state) => state.result);
  const error = useTryOn((state) => state.error);
  const clearError = useTryOn((state) => state.clearError);
  const pickPhoto = useTryOn((state) => state.pickPhoto);
  const useSamplePhoto = useTryOn((state) => state.useSamplePhoto);
  const toggleItem = useTryOn((state) => state.toggleItem);
  const generate = useTryOn((state) => state.generate);
  const share = useTryOn((state) => state.share);
  const saveToDevice = useTryOn((state) => state.saveToDevice);
  const changePhoto = useTryOn((state) => state.changePhoto);
  const usedUp = useTryOn((state) => state.usedUp);
  const checkAllowance = useTryOn((state) => state.checkAllowance);
  const clearUsedUp = useTryOn((state) => state.clearUsedUp);

  // Home opens the flow at whichever step is still unanswered, but never past
  // something that is actually missing — a deep link with a stale step should
  // not land on a confirmation with no photo in it.
  const [step, setStep] = useState<Step>(() => {
    const requested = params.step as Step | undefined;
    if (requested === "result" && useTryOn.getState().result) return "result";
    if (
      requested === "confirm" &&
      useTryOn.getState().photo &&
      useTryOn.getState().itemIds.length > 0
    )
      return "confirm";
    if (requested === "item" && useTryOn.getState().photo) return "item";
    return "photo";
  });
  const [filter, setFilter] = useState<Category | "all">("all");
  const [stage, setStage] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedToDevice, setSavedToDevice] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Only pieces the model can actually wear: it works from images, so a
  // silhouette tells it nothing. See `canTryOn`.
  const wearable = useMemo(
    () => (candidate ? [candidate, ...wardrobe] : wardrobe).filter(canTryOn),
    [candidate, wardrobe]
  );
  const filtered = useMemo(
    () => (filter === "all" ? wearable : wearable.filter((piece) => piece.category === filter)),
    [wearable, filter]
  );
  // Selection resolved back to items, and in the order it was chosen. Anything
  // whose id no longer matches a wearable piece drops out — the wardrobe can
  // change under a selection that Home made.
  const selected = useMemo(
    () =>
      itemIds
        .map((id) => wearable.find((piece) => piece.id === id))
        .filter((piece): piece is WardrobeItem => piece !== undefined),
    [wearable, itemIds]
  );

  useEffect(() => {
    if (step !== "generating") return;
    setStage(0);
    // No longer capped at the last stage: the count keeps rising so it can also
    // measure how long the wait has run. GeneratingStep clamps it back down for
    // the copy — see `slow` below.
    const id = setInterval(() => setStage((prev) => prev + 1), STAGE_MS);
    return () => clearInterval(id);
  }, [step]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  // Asked on the last step before spending, and again on the result, so the one
  // that used up the last try-on is known before "Generate again".
  useEffect(() => {
    if (step === "confirm" || step === "result") void checkAllowance();
  }, [step, checkAllowance]);

  const run = async () => {
    if (selected.length === 0) return;
    // None left: show the card that says so instead of a wait and a refusal.
    if (usedUp) {
      setStep("confirm");
      return;
    }
    setStep("generating");
    setSaved(false);
    setSavedToDevice(false);
    setShowOriginal(false);

    const uri = await generate(selected);
    // A failure drops back to the confirmation rather than a dead end, with
    // the photo and the pieces still chosen so it is one tap to try again.
    setStep(uri ? "result" : "confirm");
  };

  const onSave = async () => {
    if (!result || saved || selected.length === 0) return;
    // A saved look is a list of owned pieces; this one is still in the shop.
    if (selected.some((piece) => piece.id === candidate?.id)) {
      setToast("Not in your wardrobe yet. Use To photos to keep it");
      return;
    }
    // Marked first, so a second tap during the copy cannot save it twice.
    setSaved(true);
    const occasion = (params.occasion as Occasion) ?? selected[0].occasions[0] ?? "casual";
    saveOutfit(
      selected.map((piece) => piece.id),
      occasion,
      await keepLook(result)
    );
    setToast("Saved to your looks");
  };

  const onShare = async () => {
    await share();
    setToast("Opening share…");
  };

  const onSaveToDevice = async () => {
    // Only mark it done when it actually landed. A denied permission or a
    // failed write sets `error`, which the header already shows — claiming
    // success on top of that would be the app telling two different stories.
    if (await saveToDevice()) {
      setSavedToDevice(true);
      setToast("Saved to your photos");
    }
  };

  const onChangePhoto = () => {
    changePhoto();
    setSaved(false);
    setSavedToDevice(false);
    setStep("photo");
  };

  const back = () => {
    if (step === "photo") router.back();
    else if (step === "item") setStep("photo");
    else if (step === "confirm") setStep("item");
    else if (step === "result") setStep("confirm");
    else setStep("confirm");
  };

  // The result owns the whole screen — no header, no scroll, no padding.
  if (step === "result" && result) {
    return (
      <View style={styles.dark}>
        <SafeAreaView style={styles.flex} edges={["top", "bottom"]}>
          <View style={styles.flex}>
            <ResultStep
              image={result}
              photo={photo}
              showOriginal={showOriginal}
              onToggleOriginal={setShowOriginal}
              items={selected}
              saved={saved}
              savedToDevice={savedToDevice}
              onBack={back}
              onSave={onSave}
              onSaveToDevice={onSaveToDevice}
              onShare={onShare}
              onAnotherOutfit={() => {
                setSaved(false);
                setSavedToDevice(false);
                setStep("item");
              }}
              onChangePhoto={onChangePhoto}
              onRegenerate={run}
            />
            {/* Halfway up the picture: the bottom of this screen is all buttons. */}
            <StylistButton home={MIDDLE_RIGHT} />
          </View>
        </SafeAreaView>
        {toast ? <Toast message={toast} /> : null}
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <TryOnHeader step={step} onBack={back} onClose={() => router.back()} />

      {error ? <TryOnError message={error} onDismiss={clearError} /> : null}

      {/* The button sits in this area, so it never covers the pinned footers. */}
      <View style={styles.flex}>
        {step === "generating" ? (
          <GeneratingStep
            photo={photo}
            items={selected}
            stage={stage}
            slow={stage >= SLOW_AFTER_TICKS}
            onCancel={() => setStep("confirm")}
          />
        ) : (
          <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
            {step === "photo" ? (
              <PhotoStep
                photo={photo}
                onPick={pickPhoto}
                onUseSample={useSamplePhoto}
                onContinue={() => setStep("item")}
              />
            ) : null}

            {step === "item" ? (
              <ItemStep
                items={filtered}
                filter={filter}
                onFilter={setFilter}
                selected={selected}
                onSelect={(piece) => toggleItem(piece, selected)}
                onAddPiece={() => router.push("/add-item")}
              />
            ) : null}

            {step === "confirm" && photo && selected.length > 0 ? (
              <ConfirmStep
                photo={photo}
                items={selected}
                concern={photoConcern}
                onChangePhoto={onChangePhoto}
                usedUp={usedUp}
                onWaitOver={clearUsedUp}
              />
            ) : null}
          </ScrollView>
        )}
        {/* At the top on the photo step, where the bottom is the Camera and Gallery buttons. */}
        {step === "generating" ? null : (
          <StylistButton home={step === "photo" ? TOP_RIGHT : undefined} />
        )}
      </View>

      {/* Outside the scroll view, so the main button is always within reach. */}
      {step === "confirm" && photo && selected.length > 0 ? (
        <ConfirmStepFooter
          items={selected}
          disabled={!!usedUp}
          onGenerate={run}
          onChangePiece={() => setStep("item")}
        />
      ) : null}
      {step === "item" ? <ItemStepFooter selected={selected} onContinue={() => setStep("confirm")} /> : null}

      {toast ? <Toast message={toast} /> : null}
    </SafeAreaView>
  );
}

// Where the stylist button starts on the steps whose bottom corner is taken.
const TOP_RIGHT = { x: 1, y: 0 };
const MIDDLE_RIGHT = { x: 1, y: 0.45 };

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  dark: { flex: 1, backgroundColor: colors.ink },
  flex: { flex: 1 },
  scroll: { paddingBottom: spacing.xxxl * 2 },
});
