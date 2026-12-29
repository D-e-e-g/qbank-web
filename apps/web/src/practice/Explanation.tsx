import type { ReactNode } from "react";
import { RationaleImages } from "./Exhibits";
import { hasRationale, hasText, type LoadedQuestion } from "./model";

/** What a question shows once it is checked: the rationale, its answers where they are told beside it, the takeaway and the terms. */
export function Explanation({ loaded, answers }: { loaded: LoadedQuestion; answers?: ReactNode }) {
  return (
    <div className="runner-feedback">
      {hasRationale(loaded) ? (
        <section>
          <h2 className="runner-kicker">Rationale</h2>
          {hasText(loaded.rationale) ? <p className="runner-prose">{loaded.rationale}</p> : null}
          <RationaleImages loaded={loaded} />
        </section>
      ) : null}
      {answers}
      {hasText(loaded.takeaway) ? (
        <section className="takeaway">
          <h2 className="runner-kicker">Key takeaway</h2>
          <p className="runner-prose">{loaded.takeaway}</p>
        </section>
      ) : null}
      {loaded.terms.length > 0 ? (
        <section>
          <h2 className="runner-kicker">Terms in this question</h2>
          <dl className="runner-terms">
            {loaded.terms.map((term) => (
              <div key={term.key}>
                <dt>{term.term}</dt>
                <dd>{term.meaning}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
