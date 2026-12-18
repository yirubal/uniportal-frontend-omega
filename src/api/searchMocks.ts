import type * as Mocks from "./devMocks";
import type { SearchCourse, SearchParams, SearchResponse } from "./search";
import { useAuthStore } from "../store/authStore";
import { getSubscriptionAccess } from "../utils/subscription";

const normalize = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// One insertion, deletion or substitution; used only in the local preview.
function near(a: string, b: string): boolean {
    if (/\d/.test(a + b) || a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if (a[i] !== b[i]) {
            return a.length === b.length ? a.slice(i + 1) === b.slice(i + 1)
                : a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
        }
    }
    return true;
}

export function searchMocks(mocks: typeof Mocks, params: SearchParams): SearchResponse {
    const student = useAuthStore.getState().student;
    const premium = getSubscriptionAccess(student).isPremium;
    const query = normalize(params.q);
    const score = (title: string, extra: string) => {
        if (!query) return 1;
        const primary = normalize(title);
        const text = normalize(`${title} ${extra}`);
        const words = text.split(" ");
        if (!query.split(" ").every((token) => words.some((word) => word.startsWith(token) || near(token, word)))) return 0;
        return primary === query ? 100 : primary.startsWith(query) ? 80 : primary.includes(query) ? 60 : 20;
    };
    const courses = [...new Map(mocks.MOCK_COURSES.map((course) => [course.id, course])).values()];
    const allowed = courses.filter((course) => (!params.course_id || course.id === params.course_id) &&
        (params.scope !== "department" || course.department === student?.preferred_department));
    const resources = mocks.MOCK_RESOURCES.filter((resource) => resource.status === "published");
    const courseInfo = (id: number): SearchCourse => {
        const course = courses.find((item) => item.id === id)!;
        return { id, name: course.name, code: course.code,
            department_name: mocks.MOCK_DEPARTMENTS.find((item) => item.id === course.department)?.name ?? "",
            resources_count: resources.filter((item) => item.course_codes?.includes(course.code)).length,
            practice_count: mocks.MOCK_EXAM_PAPERS.filter((item) => item.course === id).length };
    };
    const rank = <T,>(items: T[], getScore: (item: T) => number) => items.map((item) => ({ item, score: getScore(item) }))
        .filter((item) => item.score > 0).sort((a, b) => b.score - a.score).map(({ item }) => item);
    const courseMatches = rank(allowed.map((item) => courseInfo(item.id)), (item) => {
        const relevance = score(`${item.name} ${item.code}`, item.department_name);
        const ownDepartment = courses.find((course) => course.id === item.id)?.department === student?.preferred_department;
        return relevance ? relevance + (ownDepartment ? 5 : 0) : 0;
    });
    const resourceMatches = rank(resources.filter((item) => allowed.some((course) => item.course_codes?.includes(course.code))),
        (item) => score(item.title, `${item.description ?? ""} ${item.tags?.join(" ") ?? ""} ${item.course_names?.join(" ")} ${item.course_codes?.join(" ")}`));
    const paperMatches = rank(mocks.MOCK_EXAM_PAPERS.filter((item) => allowed.some((course) => course.id === item.course)), (item) => {
        const course = courseInfo(item.course);
        return score(item.title, `${course.name} ${course.code} ${mocks.getMockExamQuestions(item.id).map((question) => `${question.text} ${question.topic ?? ""}`).join(" ")}`);
    });
    const counts = { courses: courseMatches.length, resources: resourceMatches.length, practice: paperMatches.length };
    const limit = params.type === "all" ? 4 : 20;
    const start = (params.page - 1) * limit;
    return {
        counts, course: params.course_id && courses.some((c) => c.id === params.course_id) ? courseInfo(params.course_id) : null,
        courses: params.type === "all" || params.type === "courses" ? courseMatches.slice(start, start + limit) : [],
        resources: params.type === "all" || params.type === "resources" ? resourceMatches.slice(start, start + limit).map((item) => ({
            id: item.id, title: item.title, course_names: item.course_names ?? [], file_extension: item.file_extension ?? null,
            is_locked: item.is_locked || (item.access_level === "premium" && !premium),
        })) : [],
        practice: params.type === "all" || params.type === "practice" ? paperMatches.slice(start, start + limit).map((item) => ({
            id: item.id, title: item.title, course: courseInfo(item.course), exam_type: item.exam_type,
            total_questions: item.total_questions, is_locked: item.access_level === "premium" && !premium,
        })) : [],
        page: params.page, has_more: params.type !== "all" && start + limit < counts[params.type],
    };
}
