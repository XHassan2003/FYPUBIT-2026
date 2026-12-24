import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";
import { create } from "zustand";

/**
 * The face that colours are held up to. Kept in memory only: it is never saved,
 * synced or sent anywhere, and is gone when the app closes.
 */
interface SelfieState {
  uri?: string;
  /** The tone picked in the quiz, which stands in when there is no photo. */
  tone?: string;
  setTone: (tone: string) => void;
  choose: () => void;
}

export const useSelfie = create<SelfieState>((set, get) => {
  const pick = async (source: "camera" | "library") => {
    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission needed", `Atelier needs access to your ${source === "camera" ? "camera" : "photos"}.`);
        return;
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        cameraType: ImagePicker.CameraType.front,
      };
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (!result.canceled) set({ uri: result.assets[0].uri });
    } catch (error) {
      console.warn("[stylist] could not get a selfie:", error);
      Alert.alert("That did not work", "Try choosing a photo from your library instead.");
    }
  };

  return {
    setTone: (tone) => set({ tone }),
    choose: () =>
      Alert.alert("Your selfie", "Face a window, no filter. It stays on your phone.", [
        { text: "Take a selfie", onPress: () => void pick("camera") },
        { text: "Choose from library", onPress: () => void pick("library") },
        get().uri
          ? { text: "Remove it", style: "destructive", onPress: () => set({ uri: undefined }) }
          : { text: "Cancel", style: "cancel" },
      ]),
  };
});
