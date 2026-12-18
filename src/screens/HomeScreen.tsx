import { ArrowRight, BookOpenText, Brain, ChartColumn, FolderOpen, Search, Sparkles, Target } from "lucide-react";
import Button from "../components/ui/Button";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { useSubscriptionStatus } from "../hooks/useSubscriptionStatus";
import { formatDaysRemaining } from "../utils/format";
import { getPeriodLabel, getProgramLabel } from "../utils/periods";
import { useEffect, useState } from "react";
import { fetchActiveTerm } from "../api/exams";
import ExamScheduleCard from "../components/ExamScheduleCard";
import type { ActiveTermResponse } from "../types/exams";
import ResumeAttemptCard from "../components/ResumeAttemptCard";
import ThemeSwitch from "../components/ThemeSwitch";
import ContinueReading from "../components/ContinueReading";

const QUICK_ACTIONS = [
    {
        path: "/resources",
        icon: FolderOpen,
        label: "Resource Library",
        desc: "Browse notes, worksheets, and exam papers by course.",
        meta: "Study materials",
        tint: "bg-accent-soft text-accent",
    },
    {
        path: "/quiz",
        icon: Brain,
        label: "Practice Hub",
        desc: "Choose quick quizzes or past exam papers from your current courses.",
        meta: "Quiz + past exam",
        tint: "bg-gold-tint text-gold-ink",
    },
    {
        path: "/exit-exam",
        icon: Target,
        label: "Exit Exams",
        desc: "Choose timed exit exams, past years papers, or model exam practice.",
        meta: "Timed mode",
        tint: "bg-success-tint text-success-ink",
    },
    {
        path: "/performance",
        icon: ChartColumn,
        label: "Performance",
        desc: "Review weak topics, progress, and score trends.",
        meta: "Premium insights",
        tint: "bg-purple-light text-purple",
    },
];

export default function HomeScreen() {
    const navigate = useNavigate();
    const student = useAuthStore((state) => state.student);
    // Re-syncs premium status when the student returns to the app (e.g. after paying).
    const {
        refresh: refreshSubscription,
        isPremium: displayIsPremium,
        daysRemaining,
        requestStatus: currentRequestStatus,
        hasPendingRequest: hasPendingSubscriptionRequest,
    } = useSubscriptionStatus({ syncOnFocus: true });
    const [activeTerm, setActiveTerm] = useState<ActiveTermResponse | null>(null);

    const greeting = "Selam";
    const statusBadgeLabel = displayIsPremium ? "Premium" : "Free";
    const statusBadgeClass = displayIsPremium ? "tone-green" : "tone-gold";
    const profileBadges = [
        getProgramLabel(student?.preferred_program),
        `Year ${student?.preferred_year ?? "?"}`,
        getPeriodLabel(student?.preferred_period, student?.preferred_program),
    ];

    useEffect(() => {
        void refreshSubscription();
    }, [refreshSubscription]);

    useEffect(() => {
        let active = true;

        fetchActiveTerm({ skipGlobalLoader: true, skipAuthClear: true })
            .then((term) => {
                if (active) {
                    setActiveTerm(term);
                }
            })
            .catch(() => {
                if (active) {
                    setActiveTerm(null);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    return (
        <div className="app-screen">
            <div className="app-topbar">
                <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-faint">
                            {greeting}
                        </p>
                        <h1 className="app-title mt-1 text-[1.55rem] font-bold text-ink">
                            {student?.first_name ?? student?.name ?? "Student"}
                        </h1>
                        <p className="mt-1 text-sm text-subtle">
                            Unity University student portal
                        </p>
                    </div>

                    <div className={`rounded-full px-3 py-2 text-xs font-bold ${statusBadgeClass}`}>
                        {statusBadgeLabel}
                    </div>
                </div>
            </div>

            <div className="app-scroll app-scroll-compact">
                <form role="search" className="app-sheet mb-5 p-4" onSubmit={(event) => {
                    event.preventDefault();
                    const query = String(new FormData(event.currentTarget).get("q") ?? "").trim();
                    navigate(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
                }}>
                    <label htmlFor="home-search" className="text-sm font-bold text-ink">What are you studying?</label>
                    <div className="relative mt-3">
                        <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint" />
                        <input id="home-search" name="q" type="search" maxLength={120} placeholder="Search courses, resources, questions…" className="app-input" style={{ paddingInlineStart: "2.85rem", paddingInlineEnd: "3rem" }} />
                        <button type="submit" aria-label="Search UniPortal" className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-fill text-white"><ArrowRight size={18} /></button>
                    </div>
                    <p className="mt-2 text-xs text-subtle">Find a course or topic across all departments.</p>
                </form>
                <ResumeAttemptCard />
                <ContinueReading />
                <div className="app-sheet p-4">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                            <p className="app-section-label">Current profile</p>
                            <p className="mt-1 text-sm text-subtle">
                                Department-based content and exam prep
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {profileBadges.map((badge) => (
                                    <span
                                        key={badge}
                                        className="inline-flex items-center justify-center rounded-full bg-mist px-3 py-2 text-xs font-semibold text-ink"
                                    >
                                        {badge}
                                    </span>
                                ))}
                            </div>
                        </div>
                        <div className="shrink-0 rounded-full bg-mist px-3 py-2 text-xs font-semibold text-subtle">
                            {hasPendingSubscriptionRequest ? "Payment request under review" : currentRequestStatus === "rejected" ? "Payment not confirmed" : displayIsPremium ? formatDaysRemaining(daysRemaining) : "Upgrade available"}
                        </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-3">
                        {!displayIsPremium && (
                            <button
                                onClick={() => navigate("/subscribe")}
                                className="inline-flex items-center gap-2 rounded-full bg-fill !px-4 py-3 text-sm font-semibold text-white sm:!px-12"
                                style={{ paddingInline: "2.5rem" }}
                            >
                                {hasPendingSubscriptionRequest ? "View request status" : "Unlock premium tools"}
                            </button>
                        )}
                        <Button
                            variant="ghost"
                            size="md"
                            onClick={() => navigate("/subscription")}
                            className="rounded-full"
                        >
                            <Sparkles size={16} />
                            Subscription
                        </Button>
                        <Button
                            variant="ghost"
                            size="md"
                            onClick={() => navigate("/onboarding")}
                            className="rounded-full"
                        >
                            <BookOpenText size={16} />
                            Update setup
                        </Button>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                        <p className="text-sm font-semibold text-ink">Appearance</p>
                        <ThemeSwitch />
                    </div>
                </div>

                <div className="mt-5">
                    <div className="mb-3 px-1">
                        <p className="app-section-label">Quick access</p>
                        <h2 className="mt-2 text-lg font-bold text-ink">
                            Continue where you need to work
                        </h2>
                    </div>

                    <div className="space-y-3">
                        <ExamScheduleCard
                            term={activeTerm?.active ? activeTerm : null}
                            onClick={() => navigate("/exam-schedule")}
                        />
                        {QUICK_ACTIONS.map((action) => {
                            const Icon = action.icon;

                            return (
                                <button
                                    key={action.path}
                                    onClick={() => navigate(action.path)}
                                    className="app-list-item"
                                >
                                    <div className={`app-icon-chip ${action.tint}`}>
                                        <Icon size={20} strokeWidth={2.2} />
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="truncate text-sm font-semibold text-ink">
                                                {action.label}
                                            </p>
                                            <span className="inline-flex items-center justify-center rounded-full bg-mist px-2.5 py-1 text-center text-[11px] font-bold uppercase tracking-[0.12em] text-faint">
                                                {action.meta}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-sm leading-relaxed text-subtle">
                                            {action.desc}
                                        </p>
                                    </div>

                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mist text-ink">
                                        <ArrowRight size={16} />
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="mt-5 app-sheet p-4">
                    <p className="app-section-label">This week</p>
                    <div className="mt-3 grid gap-3">
                        <div className="rounded-[20px] bg-mist px-4 py-3">
                            <p className="text-sm font-semibold text-ink">
                                Keep resource browsing course-first
                            </p>
                            <p className="mt-1 text-sm text-subtle">
                                Library and quizzes work best after department, program, year, and period are selected.
                            </p>
                        </div>
                        <div className="rounded-[20px] bg-mist px-4 py-3">
                            <p className="text-sm font-semibold text-ink">
                                Use practice for speed, simulations for pressure
                            </p>
                            <p className="mt-1 text-sm text-subtle">
                                Quizzes give instant feedback; timed exit exams build exam-day pacing.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
