import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { ApiError } from "../api";
import { refreshCatalog } from "../catalog";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { showNext } from "../course/place";
import { loadCourse, reloadCourse, useOpenCourse } from "../course/store";
import { useFrozen } from "../frozen";
import { navigate } from "../router";
import { AnswerArea } from "./Answers";
import { Markable, MarkingProvider } from "./highlight/Markable";
import { HighlightPen, QuestionMeta } from "./highlight/QuestionMeta";
import { StemExhibits } from "./Exhibits";
import { Explanation } from "./Explanation";
import { FeedbackBanner } from "./FeedbackBanner";
import { scoreOf } from "./attempt";
import { GuessRow } from "./GuessRow";
import { FORMAT_LABELS, hasExplanation, hasText, toggleStrike, toResponse } from "./model";
import { NewRunNotice } from "./NewRunNotice";
import { openPractice } from "./open";
import { closeLabelIn, type PracticeSource } from "./source";
import { recordPracticeAnswer, type Feedback } from "./recordPracticeAnswer";
import { MeterList, ScoreSummary } from "./ResultCharts";
import { ResultQuestions } from "./ResultQuestions";
import { RunnerShell } from "./RunnerShell";
import { answerOnItsWay } from "./set-work";
import { answeredCount, nextIndex, progressStrip, practiceStep, type Session } from "./session";

export function PracticeScreen({ courseId, source, wide }: { courseId: string; source: PracticeSource; wide: boolean }) {
  const [opened, setOpened] = useState<{ session: Session; nth: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    void openPractice(courseId, source).then((opening) => {
      if (cancel) return;
      if ("error" in opening) {
        setError(opening.error);
        return;
      }
      setError(null);
      setOpened((last) => ({ session: opening.session, nth: (last?.nth ?? 0) + 1 }));
    });
    return () => {
      cancel = true;
    };
  }, [courseId, source]);

  // However the set is left, X, Back or a link, its row is in view when its folder shows again.
  const setId = source.folderId === null ? null : source.key;
  useEffect(() => {
    if (setId === null) return;
    return () => {
      showNext(setId);
    };
  }, [setId]);

  if (!opened) {
    return (
      <RunnerShell
        wide={wide}
        title="Practice"
        count=""
        onClose={() => {
          navigate(source.closeTo);
        }}
      >
        <p className="note">{error ?? (source.kind === "review" ? "Loading Review." : "Loading the set.")}</p>
      </RunnerShell>
    );
  }

  // Keyed, so a set read again begins a new runner, and a reply meant for the one before lands nowhere.
  return <PracticeRunner key={opened.nth} opened={opened.session} source={source} wide={wide} />;
}

function PracticeRunner({ opened, source, wide }: { opened: Session; source: PracticeSource; wide: boolean }) {
  const { guard } = useFrozen();
  const [session, dispatch] = useReducer(practiceStep, opened);

  useEffect(() => {
    document.title = `${session.title} · Qbank`;
  }, [session.title]);

  const loaded = session.questions[session.index];
  const attempt = session.attempts[session.index];
  const score = attempt ? scoreOf(attempt) : null;

  // A wide screen gives up half its width to the explanation, which can wrap the question onto more
  // lines. The answers stay at the height they were checked at, so the one just picked is not lost.
  const answers = useRef<HTMLDivElement>(null);
  const checkedAt = useRef<number | null>(null);
  const checked = score !== null;
  useLayoutEffect(() => {
    const before = checkedAt.current;
    checkedAt.current = null;
    const area = answers.current;
    const scroller = area?.closest(".runner-scroll");
    if (!checked || before === null || !area || !scroller) return;
    scroller.scrollTop += area.getBoundingClientRect().top - before;
  }, [checked]);

  // The answer on its way: what was sent, never the answer area as it is now. Each of these stays the
  // same value for as long as the question is being checked, so the answer is posted once. Leaving
  // the runner does not stop its retries: the answer is still saved once the connection is back.
  const sent = attempt?.phase.phase === "checking" ? attempt.phase.sent : null;
  const questionId = loaded?.id;
  const clientAttemptId = attempt?.clientAttemptId;
  const guessed = attempt?.guessed;
  const layout = attempt?.layout;
  const fromReview = session.kind === "review";
  const setId = fromReview ? null : source.key;
  const { courseId } = session;
  // Home and the sidebar count answers too. Neither shows beside a question, so they are read again
  // when it closes, and once more for an answer that lands after that.
  const open = useRef(true);
  const uncounted = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
      if (uncounted.current) void refreshCatalog();
    };
  }, []);
  useEffect(() => {
    if (sent === null || questionId === undefined || clientAttemptId === undefined || guessed === undefined || layout === undefined) return;
    const answer = recordPracticeAnswer({ clientAttemptId, questionId, response: sent, guessed, layout, fromReview }, () => {
      dispatch({ type: "checkRetrying", clientAttemptId });
    });
    if (setId !== null) answerOnItsWay(setId, answer);
    void answer.then(
      (saved) => {
        uncounted.current = true;
        if (!open.current) {
          void refreshCatalog();
          void reloadCourse(courseId);
        }
        checkedAt.current = answers.current?.getBoundingClientRect().top ?? null;
        dispatch({ type: "checked", clientAttemptId, score: saved });
      },
      (caught: unknown) => {
        dispatch({ type: "checkFailed", clientAttemptId, message: caught instanceof ApiError ? caught.message : "Could not save that answer." });
      },
    );
  }, [sent, questionId, clientAttemptId, guessed, layout, fromReview, setId, courseId]);

  const close = () => {
    navigate(source.closeTo);
  };

  if (session.finishedAt !== null) {
    return <Results session={session} wide={wide} source={source} onClose={close} />;
  }

  if (!loaded || !attempt) {
    return (
      <RunnerShell wide={wide} title={session.title} count="" onClose={close}>
        <p className="note">{session.kind === "review" ? "Nothing to review here right now." : "This set has no questions."}</p>
      </RunnerShell>
    );
  }

  const { phase } = attempt;
  const revealed = phase.phase === "revealed";
  const answering = phase.phase === "open";
  const response = toResponse(attempt.draft);
  const last = nextIndex(session) === -1;

  return (
    <MarkingProvider
      marks={attempt.marks}
      onChange={(marks) => {
        dispatch({ type: "mark", marks });
      }}
    >
      <RunnerShell
        wide={wide}
        title={session.title}
        count={`${String(session.index + 1)} of ${String(session.questions.length)}`}
        progress={answeredCount(session) / session.questions.length}
        strip={progressStrip(session)}
        current={session.index}
        onClose={close}
        trailing={<HighlightPen />}
        layout={revealed && hasExplanation(loaded) ? "checked" : "question"}
        beside={
          revealed && hasExplanation(loaded) ? (
            <aside className="runner-beside" aria-label="Explanation">
              <Explanation loaded={loaded} />
            </aside>
          ) : null
        }
        footer={
          revealed ? (
            <>
              {score ? <FeedbackBanner score={score} guessed={attempt.guessed} /> : null}
              <Button
                onClick={() => {
                  dispatch({ type: "next" });
                }}
              >
                {last ? "See results" : "Next question"}
              </Button>
            </>
          ) : (
            <Button
              fullWidth
              disabled={response === null || !answering}
              onClick={guard(() => {
                dispatch({ type: "check" });
              })}
            >
              Check answer
            </Button>
          )
        }
      >
        <NewRunNotice session={session} />
        {session.error ? <p className="form-error">{session.error}</p> : null}
        {phase.phase === "checking" && phase.retrying ? (
          <p className="status-banner" role="status">
            <Icon name="clock" size={16} />
            <span>No connection. Your answer is saved as soon as you are back online.</span>
          </p>
        ) : null}
        <QuestionMeta format={FORMAT_LABELS[loaded.question.type]} topic={loaded.topic} pen={false} />
        {hasText(loaded.stem) ? (
          <p className="runner-stem">
            <Markable piece="stem" text={loaded.stem} />
          </p>
        ) : null}
        <StemExhibits loaded={loaded} />
        <p className="runner-ask">
          <Markable piece="ask" text={loaded.ask} />
        </p>
        <div ref={answers}>
          <AnswerArea
            loaded={loaded}
            layout={attempt.layout}
            draft={attempt.draft}
            struck={attempt.struck}
            revealed={revealed}
            onDraft={(draft) => {
              dispatch({ type: "edit", change: () => ({ draft }) });
            }}
            onStrike={
              revealed
                ? undefined
                : (option) => {
                    dispatch({ type: "edit", change: (entry) => toggleStrike(entry.draft, entry.struck, option) });
                  }
            }
          />
        </div>
        {revealed ? null : (
          <GuessRow
            checked={attempt.guessed}
            disabled={!answering}
            onChange={(guessed) => {
              dispatch({ type: "edit", change: () => ({ guessed }) });
            }}
          />
        )}
        {score?.ruleText ? <p className="answer-rule">{score.ruleText}</p> : null}
      </RunnerShell>
    </MarkingProvider>
  );
}

function Results({ session, wide, source, onClose }: { session: Session; wide: boolean; source: PracticeSource; onClose: () => void }) {
  const { courseId } = session;
  // The counts moved, and a set opened by its address has not read the course that names its folder.
  useEffect(() => {
    void loadCourse(courseId);
  }, [courseId]);
  const { course } = useOpenCourse();

  const scores = session.attempts.map(scoreOf).filter((score) => score !== null);
  const count = (status: Feedback["status"]) => scores.filter((score) => score.status === status).length;
  const guessed = session.attempts.filter((attempt) => attempt.guessed && scoreOf(attempt) !== null).length;
  const points = scores.reduce((sum, score) => sum + score.points, 0);
  const maxPoints = scores.reduce((sum, score) => sum + score.maxPoints, 0);
  const elapsed = (session.finishedAt ?? session.startedAt) - session.startedAt;

  return (
    <RunnerShell
      wide={wide}
      title={session.title}
      count="Results"
      onClose={onClose}
      layout="summary"
      beside={<ResultQuestions session={session} />}
      footer={<Button onClick={onClose}>{closeLabelIn(source, course)}</Button>}
    >
      <header>
        <p className="eyebrow">
          {session.kind === "review" ? "Review finished" : "Set finished"}
          {/* The clock of one opening says nothing about a sitting that took several. */}
          {session.pickedUp ? "" : ` · ${durationText(elapsed)}`}
        </p>
        <h1 className="screen-title">
          {count("correct")} of {session.questions.length} fully right
        </h1>
        <p className="screen-lead">
          {points} of {maxPoints} points
        </p>
      </header>
      <ScoreSummary right={count("correct")} partial={count("partial")} missed={count("incorrect")} guessed={guessed} />
      <section className="result-section">
        <h2 className="group-header">By clinical judgment step</h2>
        <MeterList label="By clinical judgment step" rows={judgmentRows(session)} />
      </section>
    </RunnerShell>
  );
}

function judgmentRows(session: Session): { label: string; right: number; total: number }[] {
  const groups = new Map<string, { right: number; total: number }>();
  session.questions.forEach((question, index) => {
    const label = question.cj && question.cj.length > 0 ? question.cj : "Not labeled";
    const group = groups.get(label) ?? { right: 0, total: 0 };
    group.total += 1;
    const attempt = session.attempts[index];
    if (attempt && scoreOf(attempt)?.status === "correct") group.right += 1;
    groups.set(label, group);
  });
  return [...groups.entries()].map(([label, group]) => ({ label, right: group.right, total: group.total }));
}

function durationText(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${String(seconds)} sec`;
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes === 1 ? "1 min" : `${String(minutes)} min`;
}
