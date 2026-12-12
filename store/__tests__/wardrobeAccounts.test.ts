/**
 * The four ways sync once lost or mixed up wardrobes, against a fake server.
 */

jest.mock("@/constants/api", () => ({
  API_BASE_URL: "http://example.invalid:8000",
  WARDROBE_SYNC_TIMEOUT_MS: 5000,
  IMAGE_UPLOAD_TIMEOUT_MS: 5000,
}));

const mockUpload = jest.fn();

jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation(() => ({ name: "photo.jpg", upload: mockUpload })),
  UploadType: { BINARY_CONTENT: 0, MULTIPART: 1 },
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_PROFILE, useWardrobe, WardrobeBlob, WardrobeItem } from "@/store/useWardrobe";
import { activateAccount, syncWardrobe } from "@/store/wardrobeSync";

const item = (id: string, image?: string): WardrobeItem => ({
  id,
  name: id,
  category: "tops",
  color: "#FFFFFF",
  colorName: "white",
  occasions: [],
  ...(image ? { image } : {}),
});

let server: Record<string, WardrobeBlob>;
let online: boolean;

const state = () => useWardrobe.getState();
const localIds = () => state().items.map((entry) => entry.id);
const serverIds = (user: string) => server[user]?.items.map((entry) => entry.id);
const add = (...items: WardrobeItem[]) => useWardrobe.setState({ items: [...items, ...state().items] });
const remove = (id: string) => useWardrobe.setState({ items: state().items.filter((entry) => entry.id !== id) });

/** The token doubles as the account id. */
async function signInAndSync(user: string) {
  await activateAccount(user);
  await syncWardrobe(user, user);
}

beforeEach(async () => {
  server = {};
  online = true;
  mockUpload.mockReset();
  await AsyncStorage.clear();
  useWardrobe.setState({
    items: [],
    outfits: [],
    profile: DEFAULT_PROFILE,
    ownerId: undefined,
    syncBase: undefined,
  });
  jest.spyOn(console, "warn").mockImplementation(() => {});
  globalThis.fetch = jest.fn(async (_url: unknown, init: RequestInit = {}) => {
    if (!online) throw new Error("offline");
    const user = (init.headers as Record<string, string>).Authorization.replace("Bearer ", "");
    if (init.method === "PUT") {
      server[user] = JSON.parse(init.body as string);
      return { ok: true, status: 204 };
    }
    if (!server[user]) return { ok: false, status: 404 };
    return { ok: true, status: 200, json: async () => server[user] };
  }) as unknown as typeof fetch;
});

describe("accounts on one phone", () => {
  it("never shows or uploads one account's wardrobe to another", async () => {
    await activateAccount("a");
    add(item("a-shirt"));
    await syncWardrobe("a", "a");

    await activateAccount(null);
    expect(localIds()).toEqual([]);

    await signInAndSync("b");
    expect(localIds()).toEqual([]);
    expect(serverIds("b")).toEqual([]);
  });

  it("gives each account its own wardrobe back, unsynced changes included", async () => {
    await activateAccount("a");
    online = false;
    add(item("a-unsynced"));
    await activateAccount("b");
    add(item("b-shirt"));

    online = true;
    await signInAndSync("a");

    expect(localIds()).toEqual(["a-unsynced"]);
    expect(serverIds("a")).toEqual(["a-unsynced"]);
  });
});

describe("offline changes", () => {
  beforeEach(async () => {
    await activateAccount("a");
    add(item("one"), item("two"), item("three"));
    await syncWardrobe("a", "a");
  });

  it("keeps additions and deletions made while the service was off", async () => {
    online = false;
    add(item("new"));
    remove("two");
    await syncWardrobe("a", "a");

    online = true;
    await syncWardrobe("a", "a");

    expect(localIds()).toEqual(["new", "one", "three"]);
    expect(serverIds("a")).toEqual(["new", "one", "three"]);
  });

  it("never replaces the server record from a phone that has not seen it", async () => {
    // A second phone: nothing stored, and the first pull fails.
    await AsyncStorage.clear();
    useWardrobe.setState({ items: [], ownerId: "a", syncBase: undefined });
    online = false;
    await syncWardrobe("a", "a");

    online = true;
    add(item("from-new-phone"));
    await syncWardrobe("a", "a");

    expect(serverIds("a")).toEqual(["from-new-phone", "one", "two", "three"]);
  });

  it("takes in another device's additions and deletions", async () => {
    server.a = { ...server.a, items: [item("elsewhere"), ...server.a.items.filter((i) => i.id !== "one")] };

    await syncWardrobe("a", "a");

    expect(localIds()).toEqual(["elsewhere", "two", "three"]);
  });

  it("restores a server that has lost the record", async () => {
    delete server.a;

    await syncWardrobe("a", "a");

    expect(serverIds("a")).toEqual(["one", "two", "three"]);
  });
});

describe("changes during a photo upload", () => {
  it("keeps what was added, and does not bring back what was removed", async () => {
    await activateAccount("a");
    add(item("first", "file:///first.jpg"), item("doomed"));
    mockUpload.mockImplementation(async () => {
      add(item("second"));
      remove("doomed");
      return { status: 200, body: JSON.stringify({ url: "https://cdn.example.invalid/first.jpg" }) };
    });

    await syncWardrobe("a", "a");

    expect(localIds()).toEqual(["second", "first"]);
    expect(serverIds("a")).toEqual(["second", "first"]);
    expect(state().items[1].image).toBe("https://cdn.example.invalid/first.jpg");
  });
});
