import { scoreOf } from "./attempt";
import { RationaleImages, StemExhibits } from "./Exhibits";
import { hasText } from "./model";
import { QuestionResult } from "./QuestionResult";
import type { Session } from "./session";

/** The results' list of questions: each one's score, opening to its text and explanation. */
export function ResultQuestions({ session }: { session: Session }) {
  return (
    <section className="result-section">
      <h2 className="group-header">Questions</h2>
      <div className="result-list">
        {session.questions.map((question, index) => {
          const attempt = session.attempts[index];
          const score = attempt ? scoreOf(attempt) : null;
          return (
            <QuestionResult
              key={question.id}
              question={question}
              position={index + 1}
              outcome={score?.status ?? "none"}
              label={score?.label ?? "Not answered"}
              points={score && { got: score.points, max: score.maxPoints }}
              guessed={score !== null && attempt?.guessed === true}
            >
              {hasText(question.stem) ? <p className="runner-prose">{question.stem}</p> : null}
              <StemExhibits loaded={question} />
              <p className="runner-prose">
                <strong>{question.ask}</strong>
              </p>
              {hasText(question.rationale) ? <p className="runner-prose">{question.rationale}</p> : null}
              <RationaleImages loaded={question} />
              {hasText(question.takeaway) ? <p className="takeaway runner-prose">{question.takeaway}</p> : null}
            </QuestionResult>
          );
        })}
      </div>
    </section>
  );
}
