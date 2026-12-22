/**
 * The stylist chat: what is sent, what a failure leaves behind, and that one
 * account's conversation never reaches the next.
 */

jest.mock("@/constants/api", () => ({
  ...jest.requireActual("@/constants/api"),
  API_BASE_URL: "http://service.test",
}));

import { setTokenGetter } from "@/store/authToken";
import { useChat } from "@/store/useChat";
import { useWardrobe } from "@/store/useWardrobe";

const shirt = {
  id: "a1",
  name: "White Kurta",
  category: "tops" as const,
  color: "#FFFFFF",
  colorName: "white",
  occasions: [],
  image: "file://me-holding-a-kurta.jpg",
};

const answers = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body } as Response);

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  jest.spyOn(console, "warn").mockImplementation(() => {});
  useChat.getState().reset();
  useWardrobe.setState({ ownerId: "a", items: [shirt] });
});

afterEach(() => jest.restoreAllMocks());

it("sends the wardrobe as words, without photographs, and keeps the answer", async () => {
  fetchMock.mockReturnValue(answers({ reply: "Wear the kurta.", itemIds: ["a1"] }));

  await useChat.getState().send("  What should I wear?  ");

  const [url, options] = fetchMock.mock.calls[0];
  const sent = JSON.parse(options.body);
  expect(url).toBe("http://service.test/chat");
  expect(sent.messages).toEqual([{ role: "user", text: "What should I wear?" }]);
  expect(sent.wardrobe[0].name).toBe("White Kurta");
  expect(options.body).not.toContain("me-holding-a-kurta");
  expect(useChat.getState().messages.map((m) => [m.role, m.text])).toEqual([
    ["user", "What should I wear?"],
    ["assistant", "Wear the kurta."],
  ]);
  expect(useChat.getState().messages[1].itemIds).toEqual(["a1"]);
});

it("ignores an empty message", async () => {
  await useChat.getState().send("   ");

  expect(fetchMock).not.toHaveBeenCalled();
  expect(useChat.getState().messages).toEqual([]);
});

it("keeps the question after a failure and answers it on retry", async () => {
  fetchMock.mockReturnValueOnce(answers({}, 429)).mockReturnValueOnce(answers({ reply: "Jeans.", itemIds: [] }));

  await useChat.getState().send("Which bottoms?");

  expect(useChat.getState().error).toMatch(/busy/);
  expect(useChat.getState().messages).toHaveLength(1);

  await useChat.getState().retry();

  expect(useChat.getState().error).toBeNull();
  expect(useChat.getState().messages.map((m) => m.text)).toEqual(["Which bottoms?", "Jeans."]);
});

it("says it cannot reach the service when the request itself fails", async () => {
  fetchMock.mockRejectedValue(new TypeError("Network request failed"));

  await useChat.getState().send("Hello");

  expect(useChat.getState().error).toMatch(/same Wi-Fi/);
});

it("does not blame the network for a fault before anything is sent", async () => {
  setTokenGetter(async () => {
    throw new Error("No session token");
  });

  await useChat.getState().send("Hello");
  setTokenGetter(async () => null);

  expect(fetchMock).not.toHaveBeenCalled();
  expect(useChat.getState().error).toBe("Something went wrong in the app: No session token");
});

it("forgets the conversation, and an answer still on its way, when the account changes", async () => {
  let deliver: (response: Response) => void = () => {};
  fetchMock.mockReturnValue(new Promise<Response>((resolve) => (deliver = resolve)));

  const asking = useChat.getState().send("What should I wear?");
  // Signing out while the answer is still coming.
  useWardrobe.setState({ ownerId: undefined });
  deliver(await answers({ reply: "The kurta.", itemIds: ["a1"] }));
  await asking;

  expect(useChat.getState().messages).toEqual([]);
  expect(useChat.getState().sending).toBe(false);
});
