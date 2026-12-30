import type { Ref } from "react";
import { Mark } from "../progress/Marks";
import type { Feedback } from "./recordPracticeAnswer";

/** How a check came out: the server's score for an account, the demo's own for its samples. */
export function FeedbackBanner({
  score,
  guessed,
  bannerRef,
}: {
  score: Feedback;
  guessed: boolean;
  bannerRef?: Ref<HTMLDivElement>;
}) {
  return (
    <div className={`feedback feedback-${score.status}`} role="status" ref={bannerRef}>
      <Mark outcome={score.status} large />
      <div className="feedback-copy">
        <p className="feedback-label">{score.label}</p>
        {score.pointsText ? <p className="feedback-detail">{score.pointsText}</p> : null}
        {score.ruleText ? <p className="feedback-detail feedback-rule">{score.ruleText}</p> : null}
        {guessed ? <p className="feedback-detail">Flagged as a guess</p> : null}
      </div>
    </div>
  );
}
