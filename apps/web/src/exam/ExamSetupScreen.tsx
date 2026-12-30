import { useCallback, useEffect, useState } from "react";
import {
  ApiError,
  api,
  type CourseDetail,
  type ExamLength,
  type ExamSetup,
  type ExamSetupFolder,
  type ExamSummary,
  type QuestionMakerStatus,
  type TwinJob,
} from "../api";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { Icon } from "../components/Icon";
import { Switch } from "../components/Switch";
import { useFrozen } from "../frozen";
import { navigate } from "../router";
import { Screen } from "../shell/Screen";
import { BottomBar } from "../shell/slots";
import { useWide } from "../shell/useMediaQuery";
import { folderLabel } from "../course/folders";
import { courseName, type ExamPreset } from "../course/pages";
import { useCourseVersion } from "../course/deletion";
import { useCourse, useCourseNaming } from "../course/useCourse";
import { when } from "../when";
import { ExamLengthField, ExamPlanFolders, ExamPlanLine } from "./ExamPlan";
import { defaultLength, lengthFrom, lengthKey } from "./length";
import { PastExamList } from "./PastExamList";
import { ReplaceExamSheet } from "./ReplaceExamSheet";
import { NOT_KNOWN, type RunningExam } from "./start";
import { foldersText, practiceFoldersText } from "./names";
import { minutesLeft, openExam } from "./status";
import { canTwin, courseTwinJobs, listsTwinJobs, twinJobMeta, twinJobPath, twinJobState, twinJobTitle } from "./twins";
import { useExamStart } from "./useExamStart";
import { useStatusClock } from "./useStatusClock";

/** How long the plan for new ticks may take before the last one is dimmed. */
const SLOW_PLAN_MS = 300;

/** Exam setup. Opened from an exam page's Start exam, it arrives with that page's folders ticked (`preset`). */
export function ExamSetupScreen({ courseId, preset }: { courseId: string; preset: ExamPreset | null }) {
  const { guard } = useFrozen();
  const wide = useWide();
  // Her exam pages and folder order, to group the folders as she sees them.
  const { course: detail, error: detailError } = useCourse(courseId);
  const { title, words } = useCourseNaming(courseId, detail);
  const [loaded, setLoaded] = useState<{ path: string; setup: ExamSetup } | null>(null);
  const [slowPath, setSlowPath] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(preset?.folderIds ?? []));
  const [wrongOnly, setWrongOnly] = useState(false);
  // The length she picked; until she picks one, the server's default (ExamRules.maxQuestions).
  const [chosen, setChosen] = useState<ExamLength | null>(null);
  // Read again when starting finds an exam running that this setup did not show, so it shows.
  const [reread, setReread] = useState(0);
  const learnRunning = useCallback(() => {
    setReread((count) => count + 1);
  }, []);
  const examStart = useExamStart(learnRunning);
  const starting = examStart.starting;
  // The Twin option and her twin jobs over this course, for the one account that may make questions.
  const [maker, setMaker] = useState<QuestionMakerStatus | null>(null);
  const [twinJobs, setTwinJobs] = useState<TwinJob[] | null>(null);
  const [twinning, setTwinning] = useState(false);
  // A refusal is about the folders and pool it was asked for, so it shows only until she changes them.
  const [twinError, setTwinError] = useState<{ choice: string; message: string } | null>(null);
  const error = examStart.error ?? loadError;
  // A deleted past exam, or one brought back, changes the list and her Wrong questions, so the setup is read again.
  const version = useCourseVersion(courseId);
  // The server works out the exam over the ticked folders, so the setup is read again as she ticks.
  // The first read already asks for the folders the exam page ticked.
  const path = setupPath(courseId, ticked, wrongOnly, chosen);
  // Twins take the folders and pool, not the length, so a refusal stays while she changes the length.
  const twinChoice = setupPath(courseId, ticked, wrongOnly, null);
  const setup = loaded?.setup ?? null;
  const rules = setup?.rules ?? null;
  const length = chosen ?? (rules === null ? null : defaultLength(rules));
  // The length the plan on screen was worked out at, from the address it was read at, which lags the one picked until the next read.
  const planLength = loaded === null || rules === null ? null : lengthFrom(rules, new URLSearchParams(loaded.path.split("?")[1] ?? "").get("length"));
  // Whether an exam is running is known once a setup was read, from that read and its status since:
  // on a screen left open, an exam whose time is up is no longer the one in progress. The setup is
  // then read again, and the server lists that exam with its score.
  const now = useStatusClock(setup?.inProgress ?? null, learnRunning);
  const inProgress = setup === null ? null : openExam(setup.inProgress, now);
  const running: RunningExam = setup === null ? NOT_KNOWN : { known: true, exam: inProgress };
  // The last plan stays on screen until the next one arrives. When that takes a moment, it is
  // dimmed, so it is not read as the plan for the folders ticked now.
  const updating = slowPath === path && loaded?.path !== path;

  useEffect(() => {
    document.title = detail ? `${courseName(detail)} Exam · Qbank` : "Exam · Qbank";
  }, [detail]);

  useEffect(() => {
    let cancel = false;
    const slow = setTimeout(() => {
      setSlowPath(path);
    }, SLOW_PLAN_MS);
    void api<ExamSetup>(path)
      .then((body) => {
        if (cancel) return;
        setLoadError(null);
        setLoaded({ path, setup: body });
      })
      .catch((caught: unknown) => {
        if (!cancel) setLoadError(caught instanceof ApiError ? caught.message : "Could not load the exam setup.");
      });
    return () => {
      cancel = true;
      clearTimeout(slow);
    };
  }, [path, version, reread]);

  useEffect(() => {
    let cancel = false;
    void api<QuestionMakerStatus>("/api/question-maker")
      .then((status) => {
        if (cancel) return null;
        setMaker(status);
        return listsTwinJobs(status) ? api<{ jobs: TwinJob[] }>("/api/twin-jobs") : null;
      })
      .then((body) => {
        if (!cancel && body !== null) setTwinJobs(courseTwinJobs(body.jobs, courseId));
      })
      .catch((caught: unknown) => {
        console.error(caught);
      });
    return () => {
      cancel = true;
    };
  }, [courseId]);

  const folders = setup?.folders ?? [];
  // Grouped by exam page once the course is read, so a folder never shows under the wrong heading.
  const groups = detail === null && detailError === null ? null : groupByPage(folders, detail);
  // With Wrong questions only on, a folder with none cannot be ticked. Its tick comes back when the switch is off.
  const poolSize = (folder: ExamSetupFolder) => (wrongOnly ? folder.wrongCount : folder.questionCount);
  const picked = folders.filter((folder) => ticked.has(folder.id) && poolSize(folder) > 0);
  // The server's plan for the ticked folders. After a tick, the last plan shows until the new one arrives.
  const preview = picked.length > 0 ? (setup?.preview ?? null) : null;
  const drawnByFolder = new Map((preview?.folders ?? []).map((folder) => [folder.id, folder.drawn]));
  // Folders without an exam bank, named only once the course has one.
  const fallback = preview?.practiceWeeks ?? [];
  const noneWrong = folders.every((folder) => folder.wrongCount === 0);
  // The folders the exam page ticked that this course can still draw from.
  const presetCount = preset === null ? 0 : folders.filter((folder) => preset.folderIds.includes(folder.id) && folder.questionCount > 0).length;
  const label = (id: string, name: string) => (detail ? folderLabel(detail, id, name) : name);

  const start = () => {
    const choice = { folderIds: picked.map((folder) => folder.id), pool: wrongOnly ? ("wrong" as const) : ("all" as const) };
    examStart.start(courseId, length === null ? choice : { ...choice, length }, running);
  };

  // Instead of an exam on these questions, QBank writes exam twins of them; its page follows the job.
  const twin = () => {
    setTwinning(true);
    setTwinError(null);
    const json = { courseId, folderIds: picked.map((folder) => folder.id), pool: wrongOnly ? "wrong" : "all" };
    void api<TwinJob>("/api/twin-jobs", { method: "POST", json })
      .then((job) => {
        navigate(twinJobPath(courseId, job.id, length));
      })
      .catch((caught: unknown) => {
        setTwinning(false);
        setTwinError({ choice: twinChoice, message: caught instanceof ApiError ? caught.message : "Could not start the exam twins." });
      });
  };

  const ready = folders.length > 0;
  const hint = !wrongOnly ? "Tick at least one folder." : noneWrong ? `No wrong questions in this ${words.container} right now.` : "Tick at least one folder with wrong questions.";
  // The plan names each folder as its row does; two pages' folders of one name also say their page.
  const plan = preview === null ? null : { ...preview, folders: preview.folders.map((folder) => ({ ...folder, name: label(folder.id, folder.name) })) };
  const planLine = <ExamPlanLine preview={plan} hint={hint} />;
  const startButton = (
    <Button fullWidth disabled={picked.length === 0 || starting || twinning || !running.known} onClick={guard(start)}>
      Start exam
    </Button>
  );
  const note = <p className="group-footer">Feedback comes at the end. Leaving midway ends the exam and scores what you answered.</p>;
  // Its own list, so it shows when the setup could not be read, or has no folder to draw from.
  const jobs = twinJobs !== null && twinJobs.length > 0 ? <TwinJobs courseId={courseId} jobs={twinJobs} /> : null;
  const twins = canTwin(maker) ? (
    <section className="exam-twins">
      <p className="group-footer">
        Or QBank writes a new exam twin of each {wrongOnly ? "wrong question" : "question"} in the folders you tick, and you take the exam on the twins. Your
        questions stay as they are.
      </p>
      {twinError?.choice === twinChoice ? <p className="form-error">{twinError.message}</p> : null}
      <Button variant="secondary" fullWidth disabled={picked.length === 0 || starting || twinning} onClick={guard(twin)}>
        Write exam twins
      </Button>
    </section>
  ) : null;

  return (
    <Screen title="Exam" eyebrow={title ?? undefined} back={{ to: `/course/${courseId}`, label: title ?? words.Container }}>
      {error ? <p className="form-error">{error}</p> : null}
      {setup === null && error === null ? <p className="note">Loading the exam setup.</p> : null}
      {inProgress ? <RunningExam exam={inProgress} now={now} /> : null}
      {setup !== null && !ready ? (
        <div className="empty-card">
          <EmptyState icon="timer" message={`This ${words.container} has no questions yet. An exam draws from the folders your sets are in.`} />
        </div>
      ) : null}
      {ready ? (
        <div className="exam-setup">
          <div className="exam-setup-columns">
            <div className="exam-panel">
              {rules !== null && length !== null ? <ExamLengthField rules={rules} length={length} onLength={setChosen} /> : null}
              {rules !== null && length !== null && (wide || plan !== null) ? (
                <div className="exam-summary" aria-live="polite" aria-busy={updating || undefined}>
                  {wide ? planLine : null}
                  {plan === null ? null : <ExamPlanFolders preview={plan} rules={rules} planLength={planLength ?? length} />}
                  {fallback.length > 0 ? <p className="exam-plan-from">{practiceFoldersText(fallback, "before")}</p> : null}
                </div>
              ) : null}
              <label className="switch-row">
                <span className="review-copy">
                  <span className="review-topic">Wrong questions only</span>
                  <span className="review-meta">Last answer not fully right</span>
                </span>
                <Switch checked={wrongOnly} onChange={setWrongOnly} />
              </label>
              {wide ? (
                <>
                  {note}
                  {startButton}
                  {twins}
                </>
              ) : null}
            </div>
            <div className="exam-setup-main">
              <section className="group" aria-busy={updating || undefined}>
                <h2 className="group-header">Folders this exam covers</h2>
                {preset !== null && presetCount > 0 ? (
                  <p className="group-footer exam-preset">
                    {preset.name} · {presetCount} {presetCount === 1 ? "folder" : "folders"} ticked for you
                  </p>
                ) : null}
                {groups === null ? <p className="note">Loading the folders.</p> : null}
                {(groups ?? []).map((group) => (
                  <div key={group.key} className="exam-folder-group">
                    {group.title === null ? null : <h3 className="group-header">{group.title}</h3>}
                    <ul className="review-list" aria-label={group.title ?? "Folders"}>
                      {group.folders.map((folder) => {
                        const open = poolSize(folder) > 0;
                        const checked = open && ticked.has(folder.id);
                        const drawn = drawnByFolder.get(folder.id);
                        return (
                          <li key={folder.id}>
                            <label className={open ? "review-row tick-row" : "review-row tick-row tick-row-off"}>
                              <input
                                type="checkbox"
                                className="check"
                                checked={checked}
                                disabled={!open}
                                onChange={(event) => {
                                  const on = event.target.checked;
                                  setTicked((current) => {
                                    const next = new Set(current);
                                    if (on) next.add(folder.id);
                                    else next.delete(folder.id);
                                    return next;
                                  });
                                }}
                              />
                              <span className="review-copy">
                                <span className="review-topic">{folder.name}</span>
                                <span className="review-meta">{folderLine(folder, wrongOnly)}</span>
                              </span>
                              {checked && drawn !== undefined ? <span className="tick-drawn">{drawn} in exam</span> : null}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </section>
              {wide ? null : (
                <>
                  {note}
                  {twins}
                </>
              )}
              {jobs}
              <PastExamList
                courseId={courseId}
                exams={setup?.exams ?? []}
                pageName={(exam) => detail?.exams.find((page) => page.id === exam.courseExamId)?.name ?? null}
                title="Past exams"
                empty={
                  <div className="empty-card">
                    <EmptyState icon="timer" message="Exams you finish show up here with their scores." />
                  </div>
                }
              />
            </div>
          </div>
        </div>
      ) : (
        jobs
      )}
      {ready && !wide ? (
        <BottomBar label="Start the exam">
          <div className="exam-bar" aria-live="polite" aria-busy={updating || undefined}>
            {planLine}
          </div>
          {startButton}
        </BottomBar>
      ) : null}
      {examStart.asking ? <ReplaceExamSheet onConfirm={examStart.confirm} onCancel={examStart.dismiss} /> : null}
    </Screen>
  );
}

/** The user's open exam: running, or in its grace once its time has run out, when no time is left. */
function RunningExam({ exam, now }: { exam: ExamSummary; now: number }) {
  const answered = `${String(exam.answeredCount)} of ${String(exam.questionCount)} answered`;
  return (
    <ul className="review-list">
      <li>
        <button
          type="button"
          className="review-row"
          onClick={() => {
            navigate(`/course/${exam.courseId}/exam/${exam.id}`);
          }}
        >
          <span className="row-icon">
            <Icon name="timer" size={20} />
          </span>
          <span className="review-copy">
            <span className="review-topic">Exam in progress</span>
            <span className="review-meta">
              {foldersText(exam.weeks)}
              {exam.pool === "wrong" ? " · Wrong questions only" : ""} · {answered} · {minutesLeft(exam, now)} min left
            </span>
          </span>
          <span className="exam-resume">Resume</span>
          <span className="review-chevron">
            <Icon name="chevron-right" size={18} />
          </span>
        </button>
      </li>
    </ul>
  );
}

/** Her exam twins over this course, newest first, so a job is found again after she leaves its page. */
function TwinJobs({ courseId, jobs }: { courseId: string; jobs: readonly TwinJob[] }) {
  return (
    <section className="group">
      <h2 className="group-header">Exam twins</h2>
      <ul className="review-list" aria-label="Exam twins">
        {jobs.map((job) => (
          <li key={job.id}>
            <button
              type="button"
              className="review-row"
              onClick={() => {
                navigate(twinJobPath(courseId, job.id, null));
              }}
            >
              <span className="review-copy">
                <span className="review-topic">
                  {twinJobTitle(job)} · {when(job.createdAt)}
                </span>
                <span className="review-meta">{twinJobMeta(job)}</span>
              </span>
              <span className={`twin-state twin-state-${job.status}`}>{twinJobState(job)}</span>
              <span className="review-chevron">
                <Icon name="chevron-right" size={18} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The setup's address. With folders ticked it also asks for `preview`, the exam over them, from all
 * their questions or only the wrong ones, at the length she picked (the server's default until she
 * picks one). The order of the folders does not matter to the server.
 */
function setupPath(courseId: string, ticked: ReadonlySet<string>, wrongOnly: boolean, length: ExamLength | null): string {
  if (ticked.size === 0) return `/api/courses/${courseId}/exams`;
  const folders = [...ticked].sort().map((id): [string, string] => ["folderIds", id]);
  const picked: [string, string][] = length === null ? [] : [["length", lengthKey(length)]];
  const query = new URLSearchParams([...folders, ["pool", wrongOnly ? "wrong" : "all"], ...picked]);
  return `/api/courses/${courseId}/exams?${query.toString()}`;
}

/**
 * The folders by exam page, then the ones on no exam page, so same names on two pages stay apart.
 * The server sends them in the course's order, which each group keeps. Without the course (it
 * could not be read), the page names are unknown, so the folders are one list with no heading.
 */
function groupByPage(folders: readonly ExamSetupFolder[], course: CourseDetail | null): { key: string; title: string | null; folders: ExamSetupFolder[] }[] {
  if (course === null) return [{ key: "all", title: null, folders: [...folders] }];
  const pages = course.exams;
  const groups: { key: string; title: string | null; folders: ExamSetupFolder[] }[] = pages.map((page) => ({
    key: page.id,
    title: page.name,
    folders: folders.filter((folder) => folder.examPageId === page.id),
  }));
  const known = new Set(pages.map((page) => page.id));
  groups.push({
    key: "loose",
    title: "On no page",
    folders: folders.filter((folder) => folder.examPageId === null || !known.has(folder.examPageId)),
  });
  return groups.filter((group) => group.folders.length > 0);
}

/** "27 questions", or "7 wrong of 20" with Wrong questions only on, and "· exam bank" when the folder has one. */
function folderLine(folder: ExamSetupFolder, wrongOnly: boolean): string {
  const count = wrongOnly
    ? `${String(folder.wrongCount)} wrong of ${String(folder.questionCount)}`
    : `${String(folder.questionCount)} ${folder.questionCount === 1 ? "question" : "questions"}`;
  return folder.source === "exam" ? `${count} · exam bank` : count;
}
