import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { Button } from "../components/Button";
import { AnswerArea } from "../practice/Answers";
import { scoreOf } from "../practice/attempt";
import { StemExhibits } from "../practice/Exhibits";
import { Explanation } from "../practice/Explanation";
import { FeedbackBanner } from "../practice/FeedbackBanner";
import { QuestionMeta } from "../practice/highlight/QuestionMeta";
import { FORMAT_LABELS, toggleStrike, toResponse } from "../practice/model";
import { ScoreSummary } from "../practice/ResultCharts";
import { ResultQuestions } from "../practice/ResultQuestions";
import { RunnerShell } from "../practice/RunnerShell";
import { answeredCount, beginSession, nextIndex, practiceStep, progressStrip, type Session } from "../practice/session";
import { navigate } from "../router";
import { useMediaQuery, WIDE_LAYOUT_QUERY } from "../shell/useMediaQuery";
import { DEFAULT_PALETTE } from "../theme";
import { gradeSample } from "./grade";
import { demoSet } from "./questions";

/**
 * Three sample questions for anyone, signed in or not. It stands outside the signed-in app: it asks
 * the server nothing, knows no account, and keeps the answers in this component alone, so a reload
 * or Start over forgets them. What practice does with an account is left out on purpose: the guess
 * box (it feeds Review) and the highlighter (it keeps its color on the device).
 */
export function DemoScreen() {
  const wide = useMediaQuery(WIDE_LAYOUT_QUERY);
  const [run, setRun] = useState(0);

  // Always the default colors, and only on the page: an account's color scheme is remembered on the
  // device, and the demo neither reads nor clears it.
  useLayoutEffect(() => {
    document.documentElement.dataset.palette = DEFAULT_PALETTE;
  }, []);

  useEffect(() => {
    document.title = "Sample questions · Qbank";
  }, []);

  return (
    <div className={wide ? "shell shell-wide" : "shell shell-phone"}>
      <div className="shell-main">
        <main className="screen screen-practice">
          <DemoRun
            key={run}
            wide={wide}
            again={run > 0}
            onStartOver={() => {
              setRun((last) => last + 1);
            }}
          />
        </main>
      </div>
    </div>
  );
}

function leave(): void {
  navigate("/");
}

function DemoRun({ wide, again, onStartOver }: { wide: boolean; again: boolean; onStartOver: () => void }) {
  const [session, dispatch] = useReducer(practiceStep, null, () => beginSession(demoSet(), "set"));
  const { index } = session;
  const loaded = session.questions[index];
  const attempt = session.attempts[index];
  const score = attempt ? scoreOf(attempt) : null;

  // The button that was pressed is turned off or gone once the question changes, which would leave
  // the keyboard past the end of the page. The new question takes the focus instead.
  const question = useRef<HTMLDivElement>(null);
  const moved = again || index > 0;
  useEffect(() => {
    if (moved) question.current?.focus({ preventScroll: true });
  }, [moved, index]);

  const banner = useRef<HTMLDivElement>(null);
  const checked = score !== null;
  useEffect(() => {
    if (checked) banner.current?.scrollIntoView({ block: "nearest" });
  }, [checked, index]);

  if (session.finishedAt !== null) return <DemoResults session={session} wide={wide} onStartOver={onStartOver} />;
  if (!loaded || !attempt) return null;

  const response = toResponse(attempt.draft);
  const check = () => {
    const graded = response === null ? null : gradeSample(loaded.question, response);
    if (graded === null) return;
    dispatch({ type: "check" });
    dispatch({ type: "checked", clientAttemptId: attempt.clientAttemptId, score: graded });
  };

  return (
    <RunnerShell
      wide={wide}
      title={session.title}
      count={`${String(index + 1)} of ${String(session.questions.length)}`}
      progress={answeredCount(session) / session.questions.length}
      strip={progressStrip(session)}
      onClose={leave}
      footer={
        checked ? (
          <Button
            fullWidth
            onClick={() => {
              dispatch({ type: "next" });
            }}
          >
            {nextIndex(session) === -1 ? "See results" : "Next question"}
          </Button>
        ) : (
          <Button fullWidth disabled={response === null} onClick={check}>
            Check answer
          </Button>
        )
      }
    >
      <div className="demo-question" ref={question} tabIndex={-1}>
        {index === 0 ? <p className="demo-note">Three sample questions about reading tables and a graph. No account needed, and nothing is saved.</p> : null}
        <QuestionMeta format={FORMAT_LABELS[loaded.question.type]} topic={loaded.topic} />
        <p className="runner-stem">{loaded.stem}</p>
        <StemExhibits loaded={loaded} />
        <p className="runner-ask">{loaded.ask}</p>
        {score ? <FeedbackBanner score={score} guessed={false} bannerRef={banner} /> : null}
        <AnswerArea
          loaded={loaded}
          layout={attempt.layout}
          draft={attempt.draft}
          struck={attempt.struck}
          revealed={checked}
          onDraft={(draft) => {
            dispatch({ type: "edit", change: () => ({ draft }) });
          }}
          onStrike={(option) => {
            dispatch({ type: "edit", change: (entry) => toggleStrike(entry.draft, entry.struck, option) });
          }}
        />
        {checked ? <Explanation loaded={loaded} /> : null}
      </div>
    </RunnerShell>
  );
}

function DemoResults({ session, wide, onStartOver }: { session: Session; wide: boolean; onStartOver: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);

  const scores = session.attempts.map(scoreOf).filter((score) => score !== null);
  const count = (status: "correct" | "partial" | "incorrect") => scores.filter((score) => score.status === status).length;
  const points = scores.reduce((sum, score) => sum + score.points, 0);
  const maxPoints = scores.reduce((sum, score) => sum + score.maxPoints, 0);

  return (
    <div className={wide ? "runner runner-wide runner-results" : "runner runner-results"}>
      <div className="runner-scroll">
        <div className="runner-column result-column">
          <div className="result-head">
            <p className="runner-kicker">{session.title}</p>
            <h1 className="result-title demo-result-title" ref={title} tabIndex={-1}>
              {count("correct")} of {session.questions.length} fully right
            </h1>
            <p className="result-sub">
              {points} of {maxPoints} points
            </p>
          </div>
          <ScoreSummary right={count("correct")} partial={count("partial")} missed={count("incorrect")} />
          <ResultQuestions session={session} />
          <div className="demo-actions">
            <Button fullWidth onClick={onStartOver}>
              Start over
            </Button>
            <Button fullWidth variant="plain" onClick={leave}>
              Leave the demo
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
