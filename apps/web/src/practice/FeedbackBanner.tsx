import type { Ref } from "react";
import { Icon, type IconName } from "../components/Icon";
import type { Feedback } from "./recordPracticeAnswer";

function statusIcon(status: Feedback["status"]): IconName {
  if (status === "correct") return "circle-check";
  if (status === "partial") return "circle-minus";
  return "circle-x";
}

/** The banner an answer's score fills in: the server's for an account, the demo's own for its samples. */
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
      <p className="feedback-label">
        <Icon name={statusIcon(score.status)} />
        {score.label}
      </p>
      {score.pointsText ? <p className="feedback-detail">{score.pointsText}</p> : null}
      {score.ruleText ? <p className="feedback-detail">{score.ruleText}</p> : null}
      {guessed ? <p className="feedback-detail">Flagged as a guess</p> : null}
    </div>
  );
}
