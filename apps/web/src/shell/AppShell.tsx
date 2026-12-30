import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AGENTS_PATH } from "../agents/agents";
import { api } from "../api";
import { refreshCatalog, retryCatalogWhenOnline } from "../catalog";
import { ExamScreen } from "../exam/ExamScreen";
import { readExamPreset } from "../course/pages";
import { ExamSetupScreen } from "../exam/ExamSetupScreen";
import { TwinJobScreen } from "../exam/TwinJobScreen";
import { PracticeScreen } from "../practice/PracticeScreen";
import { practiceSource } from "../practice/source";
import { JobScreen } from "../make/JobScreen";
import { MakeScreen } from "../make/MakeScreen";
import { matchDetail, matchExam, matchMake, matchPractice, navigate, normalizePath, usePathname, useSearch } from "../router";
import { inSection, matchRoute, navigationFor } from "../routes";
import { useStudents } from "../students";
import { FrozenLine } from "../components/FrozenLine";
import { FrozenNote } from "../components/FrozenNote";
import { UndoToast } from "../components/UndoToast";
import { CourseScreen, PageAddress } from "../screens/CourseScreen";
import { DeletedScreen } from "../screens/DeletedScreen";
import { FolderScreen } from "../screens/FolderScreen";
import { NotFoundScreen } from "../screens/NotFoundScreen";
import { ReviewScreen } from "../screens/ReviewScreen";
import { TermsScreen } from "../screens/TermsScreen";
import type { Role } from "../session";
import { useCourseReads } from "../course/useCourse";
import { Icon } from "../components/Icon";
import { BrandMark } from "./BrandMark";
import { CourseOutline } from "./CourseOutline";
import { Sidebar, SidebarDrawer } from "./Sidebar";
import { ShellSlotsContext } from "./slots-context";
import { TabBar } from "./TabBar";
import { SIDEBAR_QUERY, useMediaQuery, useWide } from "./useMediaQuery";

export function AppShell({ role }: { role: Role }) {
  const pathname = usePathname();
  const wide = useWide();
  const roomy = useMediaQuery(SIDEBAR_QUERY);
  const [drawer, setDrawer] = useState(false);
  const brand = useRef<HTMLButtonElement>(null);
  const closeDrawer = useCallback(() => {
    setDrawer(false);
  }, []);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [toast, setToast] = useState<HTMLElement | null>(null);
  const slots = useMemo(() => ({ bar, toast, setToast }), [bar, toast]);
  const route = matchRoute(pathname);
  const detail = useMemo(() => matchDetail(pathname), [pathname]);
  const search = useSearch();
  const practice = useMemo(() => matchPractice(pathname), [pathname]);
  const source = useMemo(() => (practice ? practiceSource(practice, search) : null), [practice, search]);
  const exam = useMemo(() => matchExam(pathname), [pathname]);
  const make = useMemo(() => matchMake(pathname), [pathname]);
  const preset = useMemo(() => readExamPreset(search), [search]);
  // The runner fills the screen: no tab bar, and the screen does not scroll behind it.
  const runner = practice !== null || exam !== null;
  const ScreenBody = route?.Screen ?? NotFoundScreen;
  // Admin and Settings are the admin's own. Every other screen is the account being viewed, frozen,
  // and has the user's navigation: the line's Accounts goes to Admin. With no account to view, the
  // line goes and the navigation keeps Admin. Until the list is read the line holds its place.
  const students = useStudents(role === "admin");
  const viewing = students?.viewingId !== null;
  const frozenScreen = role === "admin" && viewing && !inSection(pathname, "/admin") && !inSection(pathname, "/settings");
  const items = navigationFor(frozenScreen ? "student" : role);

  // The one read every screen shares. If it fails, it is tried again when the device is back online.
  useEffect(() => {
    void refreshCatalog();
    return retryCatalogWhenOnline();
  }, []);

  // She lands on the course she used last. Home stays one tap back.
  useEffect(() => {
    if (role !== "student") return;
    let cancel = false;
    void api<{ courseId: string | null }>("/api/me/place")
      .then((place) => {
        if (cancel || place.courseId === null) return;
        if (normalizePath(window.location.pathname) !== "/") return;
        navigate(`/course/${place.courseId}`);
      })
      .catch((caught: unknown) => {
        console.error(caught);
      });
    return () => {
      cancel = true;
    };
  }, [role]);

  useEffect(() => {
    if (runner || make) return;
    document.title = `${detail?.label ?? route?.label ?? "Not found"} · Qbank`;
  }, [detail, route, runner, make]);

  // A practice question has the whole window; a timed exam keeps the sidebar it has always had.
  const bare = practice !== null;
  // The button and the drawer it opens go together, and the drawer does not wait to come back with it.
  const tucked = wide && !roomy && !bare;
  if (drawer && !tucked) setDrawer(false);
  // A phone opens a folder in place on the course's page, so the course is read once for both.
  const inPlace = !wide && (detail?.kind === "course" || detail?.kind === "folder");
  useCourseReads(detail?.courseId ?? null, detail === null ? null : inPlace ? "course" : pathname);
  const folderId = detail?.kind === "folder" ? detail.folderId : null;

  return (
    <ShellSlotsContext value={slots}>
      <div className={`${wide ? "shell shell-wide" : "shell shell-phone"}${frozenScreen ? " shell-frozen" : ""}`}>
        {frozenScreen ? <FrozenLine /> : null}
        {wide && roomy && !bare ? <Sidebar items={items} pathname={pathname} /> : null}
        <div className="shell-column">
          {tucked ? (
            <div className="shell-top">
              <button ref={brand} type="button" className="brand" aria-haspopup="dialog" aria-expanded={drawer} aria-label="Open the sidebar" onClick={() => { setDrawer(true); }}>
                <BrandMark />
                <span>Qbank</span>
                <Icon name="panel-left" size={18} />
              </button>
            </div>
          ) : null}
          <div className="shell-row">
            {wide && detail !== null ? <CourseOutline courseId={detail.courseId} pathname={pathname} /> : null}
            <div className="shell-main">
              <div className="screen-area">
                <main className={runner ? "screen screen-practice" : "screen"}>
                  {exam ? (
                    <ExamScreen key={exam.examId} courseId={exam.courseId} examId={exam.examId} wide={wide} />
                  ) : practice && source ? (
                    <PracticeScreen key={source.key} courseId={practice.courseId} source={source} wide={wide} />
                  ) : (
                    <div className="screen-body">
                      {/* Keyed, so another course or folder starts fresh: out of Select. */}
                      {make?.jobId ? (
                        <JobScreen key={make.jobId} jobId={make.jobId} />
                      ) : make ? (
                        <MakeScreen key={search} />
                      ) : detail?.kind === "course" || (detail?.kind === "folder" && !wide) ? (
                        <CourseScreen key={detail.courseId} courseId={detail.courseId} folderId={folderId} />
                      ) : detail?.kind === "exam-page" ? (
                        <PageAddress courseId={detail.courseId} examPageId={detail.examPageId} />
                      ) : detail?.kind === "folder" ? (
                        <FolderScreen key={detail.folderId} courseId={detail.courseId} folderId={detail.folderId} />
                      ) : detail?.kind === "terms" ? (
                        <TermsScreen courseId={detail.courseId} />
                      ) : detail?.kind === "deleted" ? (
                        <DeletedScreen key={detail.courseId} courseId={detail.courseId} />
                      ) : detail?.kind === "review" ? (
                        <ReviewScreen courseId={detail.courseId} />
                      ) : detail?.kind === "exam" ? (
                        <ExamSetupScreen key={search} courseId={detail.courseId} preset={preset} />
                      ) : detail?.kind === "twins" ? (
                        <TwinJobScreen key={detail.jobId} courseId={detail.courseId} jobId={detail.jobId} askedLength={new URLSearchParams(search).get("length")} />
                      ) : (
                        // Keyed by the query, so Import opened from a folder ("Import here") starts with that folder picked.
                        // Connect an agent drops the ?code= it opened with once it has read it, which must not start it over.
                        <ScreenBody key={route?.path === AGENTS_PATH ? AGENTS_PATH : search} />
                      )}
                    </div>
                  )}
                </main>
                {runner ? null : <div ref={setToast} />}
              </div>
              <div ref={setBar} className="shell-bar" />
            </div>
          </div>
        </div>
        {drawer ? <SidebarDrawer items={items} pathname={pathname} opener={brand} onClose={closeDrawer} /> : null}
        {/* Undo after a delete stays while the screen changes, as a deleted folder's screen goes back. */}
        {runner ? null : <UndoToast />}
        {role === "admin" ? <FrozenNote /> : null}
        {wide || runner ? null : <TabBar items={items} pathname={pathname} />}
      </div>
    </ShellSlotsContext>
  );
}
