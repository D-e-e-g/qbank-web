// The demo's scores. An account's answers are scored by the server and nowhere else; the demo has
// no server behind it, so it scores its own samples here, by the server's rules and in its words
// (qbank-server packages/questions/src/score.ts).

import { foundBy, readMark } from "../practice/hotspot";
import type { Answer, Question } from "../practice/model";
import type { Feedback } from "../practice/recordPracticeAnswer";

/** The score of an answer to a sample, or null for a format the demo does not have. */
export function gradeSample(question: Question, answer: Answer): Feedback | null {
  if (question.type === "single" && answer.type === "single") {
    return feedback(question.options[answer.choice]?.ok === true ? 1 : 0, 1, null);
  }
  if (question.type === "sata" && answer.type === "sata") {
    const right = answer.picks.filter((index) => question.options[index]?.ok === true).length;
    const wrong = answer.picks.length - right;
    const most = question.options.filter((option) => option.ok === true).length;
    return feedback(Math.max(0, right - wrong), most, "+1 for each correct choice, -1 for each wrong one");
  }
  if (question.type === "hotspot" && answer.type === "hotspot") {
    const { spots } = question;
    // Marks past the number of places never count, so marking everywhere earns nothing.
    const found = foundBy(spots, answer.marks.slice(0, spots.length).map(readMark)).filter((mark) => mark !== null).length;
    return feedback(found, spots.length, spots.length > 1 ? "+1 for each place found" : null);
  }
  return null;
}

/** `ruleText` is the rule of a question worth several points. One worth a single point shows neither line. */
function feedback(points: number, maxPoints: number, ruleText: string | null): Feedback {
  const status = points === maxPoints ? "correct" : points > 0 ? "partial" : "incorrect";
  const label = { correct: "Correct", partial: "Partly correct", incorrect: "Not correct" }[status];
  return { status, points, maxPoints, label, pointsText: ruleText === null ? null : `${String(points)} of ${String(maxPoints)} points`, ruleText };
}
