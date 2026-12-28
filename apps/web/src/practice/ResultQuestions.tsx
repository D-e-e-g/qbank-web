import { scoreOf } from "./attempt";
import { RationaleImages, StemExhibits } from "./Exhibits";
import { FORMAT_LABELS, hasText, questionTitle } from "./model";
import type { Feedback } from "./recordPracticeAnswer";
import type { Session } from "./session";

/** The results' list of questions: each one's score, opening to its text and explanation. */
export function ResultQuestions({ session }: { session: Session }) {
  return (
    <section className="result-section">
      <h2 className="result-heading">Questions</h2>
      <div className="result-list">
        {session.questions.map((question, index) => {
          const attempt = session.attempts[index];
          const score = attempt ? scoreOf(attempt) : null;
          const guessed = attempt?.guessed === true;
          return (
            <details key={question.id} className="result-question">
              <summary>
                <span className="order-pos">{index + 1}</span>
                <span className="result-question-copy">
                  <span className="choice-text question-title">{questionTitle(question)}</span>
                  <span className="course-meta">
                    {FORMAT_LABELS[question.question.type]}
                    {score ? ` · ${String(score.points)} of ${String(score.maxPoints)}` : ""}
                  </span>
                </span>
                <span className={score ? `result-mark result-mark-${guessed ? "guessed" : score.status}` : "result-mark"}>
                  {score ? markText(score, guessed) : "Not answered"}
                </span>
              </summary>
              <div className="result-detail">
                {hasText(question.stem) ? <p className="runner-prose">{question.stem}</p> : null}
                <StemExhibits loaded={question} />
                <p className="runner-prose">
                  <strong>{question.ask}</strong>
                </p>
                {hasText(question.rationale) ? <p className="runner-prose">{question.rationale}</p> : null}
                <RationaleImages loaded={question} />
                {hasText(question.takeaway) ? <p className="takeaway runner-prose">{question.takeaway}</p> : null}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

function markText(score: Feedback, guessed: boolean): string {
  return guessed ? `Guessed - ${score.label}` : score.label;
}
