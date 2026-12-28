// The public demo's questions. Everything here is published with the page, answer key included, so
// each one was written, and its picture drawn, for the demo about invented numbers. Never put imported, commercial or
// course material here, or a rewording of any.

import type { LoadedQuestion, LoadedSet, Question, QuestionTable } from "../practice/model";
import { BARREL } from "./barrel";

interface Sample {
  id: string;
  topic: string;
  stem: string;
  table: QuestionTable | null;
  ask: string;
  question: Question;
  rationale: string;
  takeaway: string;
}

const SAMPLES: readonly Sample[] = [
  {
    id: "library-visitors",
    topic: "Adding across a table",
    stem: "A small library counts the people who come in each morning and each afternoon.",
    table: {
      caption: "Library visitors",
      head: ["Day", "Morning", "Afternoon"],
      rows: [
        ["Monday", "42", "35"],
        ["Tuesday", "28", "51"],
        ["Wednesday", "37", "44"],
        ["Thursday", "45", "30"],
      ],
    },
    ask: "Which day had the most visitors in total?",
    question: {
      type: "single",
      options: [
        { t: "Monday", why: "42 + 35 is 77, four fewer than Wednesday." },
        { t: "Tuesday", why: "Tuesday has the busiest afternoon, but its quiet morning brings the total to 79." },
        { t: "Wednesday", ok: true, why: "37 + 44 is 81, the highest total of the four days." },
        { t: "Thursday", why: "Thursday has the busiest morning, but 45 + 30 is 75, the lowest total." },
      ],
    },
    rationale: "The question asks about the whole day, so add the two columns for each row: 77, 79, 81 and 75. Wednesday is highest, although it leads neither column on its own.",
    takeaway: "Check whether a question asks about one column or the total before you compare.",
  },
  {
    id: "rooftop-garden",
    topic: "What a table can support",
    stem: "Every week, volunteers at a rooftop garden write down the rain, the water they added and the tomatoes they picked.",
    table: {
      caption: "Rooftop garden log",
      head: ["Week", "Rain (mm)", "Water (L)", "Tomatoes"],
      rows: [
        ["1", "12", "40", "18"],
        ["2", "5", "55", "22"],
        ["3", "20", "25", "22"],
        ["4", "8", "50", "31"],
      ],
    },
    ask: "Which statements does the log support? Select all that apply.",
    question: {
      type: "sata",
      options: [
        { t: "The week with the most rain had the least water added.", ok: true, why: "Week 3 had the most rain, 20 mm, and the least water added, 25 L." },
        { t: "The same number of tomatoes was picked in Weeks 2 and 3.", ok: true, why: "Both rows show 22." },
        { t: "More tomatoes were picked in Week 4 than in Week 1.", ok: true, why: "31 is more than 18." },
        { t: "The water added went down every week.", why: "It went up from 40 L to 55 L in Week 2, and up again in Week 4." },
        { t: "Adding more water made more tomatoes ripen.", why: "The log shows what happened, not why. Week 2 had the most water added, but not the most tomatoes." },
      ],
    },
    rationale: "Three statements can be read straight from the rows. One is contradicted by the numbers, and one claims a cause that a log of weekly counts cannot show.",
    takeaway: "Choose only what the numbers show. A pattern in a table is not proof of a cause.",
  },
  {
    id: "rain-barrel",
    topic: "Reading a graph",
    stem: "A gardener waters from a barrel that the rain fills. The graph shows how much water it held through one day.",
    table: null,
    ask: "Tap the part of the line where the barrel emptied fastest.",
    question: { type: "hotspot", ...BARREL },
    rationale: "The barrel lost 40 L twice. From 9 AM to 12 PM that took three hours, and from 2 PM to 3 PM only one. The same loss in less time draws a steeper line.",
    takeaway: "On a graph over time, steeper means faster. Look at the slope, not only at how far the line drops.",
  },
];

/** The samples as the set the practice runner's own steps work on. It belongs to no course and no account. */
export function demoSet(): LoadedSet {
  return { id: "demo", courseId: "", title: "Sample questions", weekLabel: "", sitting: null, run: null, questions: SAMPLES.map(loadedSample) };
}

function loadedSample(sample: Sample, position: number): LoadedQuestion {
  return { ...sample, publicId: sample.id, position, cj: null, terms: [], images: [] };
}
