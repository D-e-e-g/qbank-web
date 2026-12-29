import { afterEach, describe, expect, it, vi } from "vitest";
import { currentCatalog, forgetCatalog, refreshCatalog } from "../catalog";
import { pickStudent } from "../students";
import { currentCourse, forgetCourse, loadCourse, reloadCourse } from "./store";

const LUNGS = "8d3c56f1-5f43-4c62-9d0e-7a3b1f2e4c55";
const HEART = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

function fakeApi() {
  const asked: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      asked.push(url);
      const body = url.startsWith("/api/courses/") ? { id: url.slice("/api/courses/".length) } : { students: [], viewingId: null, semesters: [], topics: [] };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    }),
  );
  return asked;
}

afterEach(() => {
  forgetCourse();
  vi.unstubAllGlobals();
});

// The outline and the page share one course. A save that ends late must not put its course in the
// place of the one opened since, which would then never load.
describe("the open course", () => {
  it("is read again after a change to it, and left alone by a change to another", async () => {
    const asked = fakeApi();
    await loadCourse(LUNGS);
    await loadCourse(HEART);
    await reloadCourse(LUNGS);
    expect(currentCourse().course?.id).toBe(HEART);
    await reloadCourse(HEART);
    expect(asked).toEqual([LUNGS, HEART, HEART].map((id) => `/api/courses/${id}`));
  });

  // Source: the frozen view never mixes two user accounts.
  it("is forgotten when the admin views another user account", async () => {
    fakeApi();
    await loadCourse(LUNGS);
    await pickStudent("someone-else");
    expect(currentCourse().course).toBeNull();
  });

  // Source: the frozen view never mixes two user accounts, however slow or broken the next read is.
  it("takes the last account's courses with it, even when the next account's cannot be read", async () => {
    const reads: ((response: Response) => void)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        url === "/api/semesters" ? new Promise<Response>((resolve) => reads.push(resolve)) : Promise.resolve(new Response(JSON.stringify({ students: [], viewingId: null }), { status: 200 })),
      ),
    );
    const theirs = () => new Response(JSON.stringify({ semesters: [], topics: [{ id: LUNGS, kind: "topic", title: "Lungs", archivedAt: null }] }), { status: 200 });
    const first = refreshCatalog();
    reads[0]?.(theirs());
    await first;
    expect(currentCatalog().status).toBe("ready");

    const late = refreshCatalog();
    const picked = pickStudent("someone-else");
    await vi.waitFor(() => {
      expect(reads).toHaveLength(3);
    });
    expect(currentCatalog()).toEqual({ status: "loading" });
    reads[1]?.(theirs());
    await late;
    expect(currentCatalog()).toEqual({ status: "loading" });
    reads[2]?.(new Response(JSON.stringify({ error: "server_error", message: "Try again in a moment." }), { status: 500 }));
    await picked;
    expect(currentCatalog()).toEqual({ status: "failed", message: "Try again in a moment." });
    forgetCatalog();
  });
});
