/**
 * Every try-on is kept, so forgetting to save one does not lose it.
 */

const mockDeleted: string[] = [];
let mockFailCopy = false;

jest.mock("expo-file-system", () => {
  const join = (parts: any[]) => parts.map((part) => (typeof part === "string" ? part : part.uri)).join("/");
  class File {
    uri: string;
    exists = true;
    constructor(...parts: any[]) {
      this.uri = join(parts);
    }
    get name() {
      return this.uri.split("/").pop()!;
    }
    async copy() {
      if (mockFailCopy) throw new Error("no space");
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: any[]) {
      this.uri = join(parts);
    }
    create() {}
  }
  return { File, Directory, Paths: { document: "file://docs", cache: "file://cache" } };
});

import { HISTORY_LIMIT, historyUri, useTryOnHistory } from "@/store/useTryOnHistory";

const make = (name: string, owner = "a") =>
  useTryOnHistory.getState().add({ owner, uri: `file://cache/${name}.jpg`, mimeType: "image/jpeg", pieces: ["Shirt"] });

const files = () => useTryOnHistory.getState().entries.map((entry) => entry.file);

beforeEach(() => {
  useTryOnHistory.setState({ entries: [] });
  mockDeleted.length = 0;
  mockFailCopy = false;
});

it("keeps each result, newest first, outside the cache", async () => {
  await make("one");
  await make("two");

  expect(files()).toEqual(["two.jpg", "one.jpg"]);
  expect(historyUri(useTryOnHistory.getState().entries[0])).toBe("file://docs/try-on-history/two.jpg");
});

it("drops an account's oldest once it is full, and leaves other accounts alone", async () => {
  await make("theirs", "b");
  for (let n = 0; n <= HISTORY_LIMIT; n++) await make(`mine-${n}`);

  expect(files()).toHaveLength(HISTORY_LIMIT + 1);
  expect(files()).not.toContain("mine-0.jpg");
  expect(files()).toContain("theirs.jpg");
  expect(mockDeleted).toEqual(["file://docs/try-on-history/mine-0.jpg"]);
});

it("deletes the picture along with its entry", async () => {
  await make("one");
  useTryOnHistory.getState().remove("one.jpg");

  expect(files()).toEqual([]);
  expect(mockDeleted).toEqual(["file://docs/try-on-history/one.jpg"]);
});

it("does not fail a try-on when the copy cannot be made", async () => {
  mockFailCopy = true;
  await expect(make("one")).resolves.toBeUndefined();
  expect(files()).toEqual([]);
});
