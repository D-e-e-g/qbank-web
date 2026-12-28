import { RationaleImages } from "./Exhibits";
import { hasRationale, hasText, type LoadedQuestion } from "./model";

/** What a question shows under its answer once it is checked: the rationale, the takeaway and its terms. */
export function Explanation({ loaded }: { loaded: LoadedQuestion }) {
  return (
    <div className="runner-feedback">
      {hasRationale(loaded) ? (
        <section>
          <h2 className="runner-kicker">Rationale</h2>
          {hasText(loaded.rationale) ? <p className="runner-prose">{loaded.rationale}</p> : null}
          <RationaleImages loaded={loaded} />
        </section>
      ) : null}
      {hasText(loaded.takeaway) ? (
        <section className="takeaway">
          <h2 className="runner-kicker">Key takeaway</h2>
          <p className="runner-prose">{loaded.takeaway}</p>
        </section>
      ) : null}
      {loaded.terms.length > 0 ? (
        <section>
          <h2 className="runner-kicker">Terms in this question</h2>
          {loaded.terms.map((term) => (
            <div key={term.key} className="runner-term">
              <div className="runner-term-name">{term.term}</div>
              <p className="runner-term-meaning">{term.meaning}</p>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
