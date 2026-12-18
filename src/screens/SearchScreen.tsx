import { BookOpenText, ChevronRight, FileText, GraduationCap, Lock, Search, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { searchContent, type SearchPractice, type SearchType } from "../api/search";
import { useAsyncData } from "../hooks/useAsyncData";
import { useAuthStore } from "../store/authStore";
import { useQuizStore } from "../store/quizStore";
import TopBackButton from "../components/TopBackButton";
import ConfirmDialog from "../components/ConfirmDialog";
import { EmptyState, ErrorState, SkeletonList } from "../components/ui";
import Button from "../components/ui/Button";

const TABS = [{ type: "all", label: "All" }, { type: "courses", label: "Courses" }, { type: "resources", label: "Resources" }, { type: "practice", label: "Practice" }] as const;

export default function SearchScreen() {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const query = (params.get("q") ?? "").slice(0, 120);
    const type: SearchType = TABS.find((tab) => tab.type === params.get("type"))?.type ?? "all";
    const scope = params.get("scope") === "department" ? "department" : "all";
    const rawCourse = Number(params.get("course"));
    const courseId = Number.isSafeInteger(rawCourse) && rawCourse > 0 ? rawCourse : undefined;
    const page = Math.max(1, Math.min(10000, Math.floor(Number(params.get("page"))) || 1));
    const student = useAuthStore((state) => state.student);
    const [pendingPaper, setPendingPaper] = useState<SearchPractice | null>(null);
    const [debouncedQuery, setDebouncedQuery] = useState(query);
    useEffect(() => {
        const timeout = window.setTimeout(() => setDebouncedQuery(query), 300);
        return () => window.clearTimeout(timeout);
    }, [query]);
    const valid = query.trim().length >= 2 || Boolean(courseId);
    const waiting = query !== debouncedQuery;
    const results = useAsyncData(valid && !waiting ? JSON.stringify([debouncedQuery.trim(), type, scope, courseId, page]) : null,
        (signal) => searchContent({ q: debouncedQuery.trim(), type, scope, course_id: courseId, page }, { signal }));
    const data = results.data;
    const loading = valid && (waiting || results.loading);
    const total = data ? Object.values(data.counts).reduce((sum, count) => sum + count, 0) : 0;
    const visibleCount = data ? type === "all" ? total : data.counts[type] : 0;

    function update(values: Record<string, string | null>, replace = false) {
        const next = new URLSearchParams(params);
        next.delete("page");
        for (const [key, value] of Object.entries(values)) {
            if (value) next.set(key, value); else next.delete(key);
        }
        setParams(next, { replace });
    }
    function startPaper(paper: SearchPractice) {
        const store = useQuizStore.getState();
        store.resetAttempt();
        if (paper.course) {
            store.setCourseContext(paper.course.id, paper.course.name);
        } else {
            store.setCourseContext(null, null);
        }
        if (paper.exam_type === "quiz" || paper.exam_type === "final") {
            store.setPracticeContentType(paper.exam_type === "quiz" ? "quiz" : "past_exam");
            store.setSelectedQuiz(paper.id, paper.title);
            navigate(`/quiz/take/${paper.id}`);
        } else {
            navigate(`/simulate/${paper.id}`);
        }
        setPendingPaper(null);
    }
    function openPaper(paper: SearchPractice) {
        if (paper.is_locked) { navigate("/subscribe"); return; }
        const attempt = useQuizStore.getState();
        if (attempt.questions.length && !attempt.isComplete) setPendingPaper(paper);
        else startPaper(paper);
    }
    const section = (label: string, category: Exclude<SearchType, "all">, children: ReactNode) => (
        <section className="space-y-3" aria-label={label}>
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-ink">{label} <span className="font-normal text-subtle">({data?.counts[category]})</span></h2>
                {type === "all" && (data?.counts[category] ?? 0) > 4 && <button className="min-h-11 px-2 text-sm font-semibold text-accent" onClick={() => update({ type: category })}>View all</button>}
            </div>
            {children}
        </section>
    );
    return (
        <div className="app-screen">
            <div className="app-topbar">
                <TopBackButton label="Home" onClick={() => navigate("/home")} />
                <p className="app-section-label">Find your next step</p>
                <h1 className="app-title mt-2 text-[1.65rem] font-bold text-ink">Search UniPortal</h1>
                <p className="mt-2 text-sm text-subtle">Courses, study materials, and questions in one place.</p>
                <form role="search" className="relative mt-4" onSubmit={(event) => { event.preventDefault(); setDebouncedQuery(query); }}>
                    <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
                    <input autoFocus type="search" maxLength={120} aria-label="Search courses, resources, and questions" placeholder="Course, code, or topic…" value={query} onChange={(event) => update({ q: event.target.value }, true)} className="app-input" style={{ paddingInlineStart: "2.85rem", paddingInlineEnd: "3rem" }} />
                    {query && <button type="button" aria-label="Clear search" className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-subtle" onClick={() => update({ q: null }, true)}><X size={18} /></button>}
                </form>
            </div>
            <div className="app-scroll app-scroll-compact space-y-5">
                {courseId && <div className="app-sheet flex items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="app-section-label">Within this course</p><p className="mt-1 break-words font-semibold text-ink">{data?.course?.name ?? "Course materials & practice"}</p></div><button aria-label="Search all courses" className="flex h-11 w-11 shrink-0 items-center justify-center text-subtle" onClick={() => update({ course: null })}><X size={18} /></button></div>}
                <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Result types">
                    {TABS.map((tab) => <button key={tab.type} aria-pressed={type === tab.type} onClick={() => update({ type: tab.type })} className={`min-h-11 shrink-0 rounded-full border px-3 py-2 text-sm font-semibold ${type === tab.type ? "border-fill bg-fill text-white" : "border-line bg-card text-subtle"}`}>{tab.label}</button>)}
                </div>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-ink">
                    <input type="checkbox" checked={scope === "department"} disabled={!student?.preferred_department} onChange={(event) => update({ scope: event.target.checked ? "department" : null })} className="h-4 w-4 accent-accent" /> My department only
                </label>
                {!valid ? <div className="app-sheet p-5"><div className="app-icon-chip mb-4"><Search size={22} /></div><p className="mt-2 text-sm leading-relaxed text-subtle">Enter at least two characters. Try a course name, a code like CS301, or a topic like recursion.</p><div className="mt-4 flex flex-wrap gap-2">{["Data structures", "CS301", "recursion"].map((term) => <Button key={term} variant="ghost" size="sm" onClick={() => update({ q: term })}>{term}</Button>)}</div></div>
                    : loading ? <SkeletonList count={4} lines={3} label="Searching UniPortal" />
                    : results.error ? <ErrorState message="Search is unavailable right now. Please try again." onRetry={results.reload} />
                    : data && <>
                        <p role="status" className="text-sm text-subtle">{visibleCount} {visibleCount === 1 ? "result" : "results"}{query.trim() ? ` for “${query.trim()}”` : " in this course"}</p>
                        {visibleCount === 0 && <EmptyState title="No matches yet" description="Try a shorter phrase, a course code, or search across all departments." action={{ label: "Broaden search", onClick: () => update({ scope: null, type: "all", course: null }) }} />}
                        {data.courses.length > 0 && section("Courses", "courses", data.courses.map((course) => <ResultRow key={course.id} icon={<GraduationCap size={20} />} title={course.name} detail={`${course.code} · ${course.department_name}`} meta={`${course.resources_count} resources · ${course.practice_count} practice papers`} onClick={() => update({ course: String(course.id), q: null, type: "all" })} />))}
                        {data.resources.length > 0 && section("Resources", "resources", data.resources.map((resource) => <ResultRow key={resource.id} icon={<FileText size={20} />} title={resource.title} detail={resource.course_names.join(" · ")} meta={resource.file_extension?.toUpperCase() ?? "Study material"} locked={resource.is_locked} onClick={() => navigate(resource.is_locked ? "/subscribe" : `/resources/${resource.id}`)} />))}
                        {data.practice.length > 0 && section("Practice & questions", "practice", data.practice.map((paper) => <ResultRow key={paper.id} icon={<BookOpenText size={20} />} title={paper.title} detail={paper.course ? `${paper.course.code} · ${paper.course.name}` : "Department-level exam"} meta={`${paper.exam_type === "quiz" ? "Quiz" : paper.exam_type === "final" ? "Past paper" : "Timed exit exam"} · ${paper.total_questions} questions`} locked={paper.is_locked} onClick={() => openPaper(paper)} />))}
                        {type !== "all" && (page > 1 || data.has_more) && <div className="flex items-center justify-between gap-3"><Button variant="ghost" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</Button><span className="text-sm text-subtle">Page {page}</span><Button variant="ghost" disabled={!data.has_more} onClick={() => update({ page: String(page + 1) })}>Next</Button></div>}
                    </>}
            </div>
            <ConfirmDialog open={Boolean(pendingPaper)} title="Replace your unfinished attempt?" description="Starting this paper will replace the attempt saved on this device. You can return Home to resume it instead." confirmLabel="Start this paper" cancelLabel="Keep my attempt" onCancel={() => setPendingPaper(null)} onConfirm={() => { if (pendingPaper) startPaper(pendingPaper); }} />
        </div>
    );
}

function ResultRow({ title, detail, meta, icon, locked = false, onClick }: { title: string; detail: string; meta: string; icon: ReactNode; locked?: boolean; onClick: () => void }) {
    return <button onClick={onClick} className="app-list-item w-full text-left"><span className="app-icon-chip shrink-0" aria-hidden="true">{icon}</span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold text-ink">{title}</span><span className="mt-1 block break-words text-xs text-subtle">{detail}</span><span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-subtle">{meta}{locked && <span className="inline-flex items-center gap-1 rounded-full bg-gold-tint px-2 py-1 text-gold-ink"><Lock size={12} aria-hidden="true" />Premium</span>}</span></span><ChevronRight size={17} aria-hidden="true" className="shrink-0 text-faint" /></button>;
}
