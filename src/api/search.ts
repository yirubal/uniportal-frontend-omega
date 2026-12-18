import client from "./client";
import { withDevFallback, type ApiRequestOptions } from "./devFallback";

export type SearchType = "all" | "courses" | "resources" | "practice";
export interface SearchCourse {
    id: number;
    name: string;
    code: string;
    department_name: string;
    resources_count: number;
    practice_count: number;
}
export interface SearchResource {
    id: number;
    title: string;
    course_names: string[];
    file_extension: string | null;
    is_locked: boolean;
}
export interface SearchPractice {
    id: number;
    title: string;
    course: { id: number; name: string; code: string } | null;
    exam_type: "quiz" | "final" | "exit" | "exit_real" | "exit_model";
    total_questions: number;
    is_locked: boolean;
}
export interface SearchParams {
    q: string;
    type: SearchType;
    scope: "all" | "department";
    page: number;
    course_id?: number;
}
export interface SearchResponse {
    counts: Record<Exclude<SearchType, "all">, number>;
    courses: SearchCourse[];
    resources: SearchResource[];
    practice: SearchPractice[];
    course: SearchCourse | null;
    page: number;
    has_more: boolean;
}

export function searchContent(params: SearchParams, options?: ApiRequestOptions): Promise<SearchResponse> {
    return withDevFallback("search", async () => {
        const response = await client.get<SearchResponse>("/api/search/", {
            params, signal: options?.signal, skipGlobalLoader: true,
        });
        return response.data;
    }, async (mocks) => {
        const { searchMocks } = await import("./searchMocks");
        return searchMocks(mocks, params);
    });
}
