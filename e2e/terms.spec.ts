import { expect, test } from "./fixtures";
import { archiveCourses } from "./hotspot-helpers";
import { signIn } from "./sign-in";

const MEANING = "Trouble breathing when lying flat.";

// Source: Terms takes the new colors and type and otherwise reads as it did, each term's name in bold over its meaning.
test("on Terms a term's name stands out from its meaning", async ({ page }) => {
  await signIn(page);
  const response = await page.request.post("/api/imports", {
    data: {
      source: JSON.stringify({
        title: "Set 1: Breathing",
        desc: "Invented practice set.",
        terms: { orthopnea: ["Orthopnea", MEANING] },
        questions: [
          {
            id: "Q1",
            type: "single",
            topic: "Breathing",
            cj: "Take action",
            stem: "An adult wakes short of breath.",
            ask: "What comes first?",
            options: [
              { t: "Sit the client up", ok: true, why: "Sitting up eases the breathing." },
              { t: "Dim the lights", why: "Dim lights do not help." },
            ],
            rationale: "Fluid spreads when flat.",
            takeaway: "Sit up first.",
            terms: ["orthopnea"],
          },
        ],
      }),
      folderName: "Week 1",
      newCourse: { code: `C${Math.random().toString(36).slice(2, 8)}`.toUpperCase(), title: "Invented terms course", semesterNumber: 1 },
    },
  });
  expect(response.status()).toBe(201);
  const { courseId } = (await response.json()) as { courseId: string };
  try {
    await page.goto(`/course/${courseId}/terms`);
    const weight = (text: string) => page.getByText(text, { exact: true }).evaluate((line) => Number(getComputedStyle(line).fontWeight));
    expect(await weight("Orthopnea")).toBeGreaterThan(await weight(MEANING));
  } finally {
    await archiveCourses(page);
  }
});
