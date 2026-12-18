# UniPortal unified search — backend handoff

Status: frontend implemented on `dev`; local preview uses mock data. The live endpoint below must be built before enabling real search. No backend or database changes are included in this frontend work.

## Student experience

A student types a course name, code, or topic into Home search. They land on a dedicated results screen without choosing department/program/year/period first.

- **All:** up to four courses, four resources, and four practice papers, grouped by category. “View all” opens a category with more results.
- **Courses / Resources / Practice:** paginated results for that category.
- **My department only:** narrows discovery to the student's saved department; otherwise all departments are searchable.
- A course opens a course-specific view containing its resources and practice papers. Students can type again to search inside that course.
- Resource results open the existing resource detail page. Practice results open an existing quiz/past-paper attempt or timed exit-exam introduction. Locked results lead to Subscribe.
- An unfinished attempt is protected by confirmation before another practice paper replaces it.
- Question text is searchable, but results are **papers containing matching questions**, not standalone question/answer previews. Existing question loading and submission APIs remain in use.

Example: “recursion” may return a worksheet mentioning recursion and a quiz containing recursion questions, even when that word is absent from the quiz title.

## Endpoint and authentication

`GET /api/search/`

Use the existing Bearer authentication and student identity. Return JSON using the exact field names below. The frontend client is `src/api/search.ts`; shared TypeScript interfaces there define the response contract.

| Parameter | Values / default | Meaning |
| --- | --- | --- |
| `q` | string, max 120 characters | Trim before searching. Require at least two characters unless `course_id` is present. Empty is allowed with `course_id` to browse course contents. |
| `type` | `all` (default), `courses`, `resources`, `practice` | Select which arrays contain results. |
| `scope` | `all` (default), `department` | With `department`, derive the department from the authenticated student's saved profile. Never trust a supplied student ID. |
| `course_id` | optional positive integer | Restrict every category to this course. Includes course metadata in `course`. |
| `page` | positive integer, default 1 | Category pagination. Fixed page size of 20. With `type=all`, only page 1 is supported. |

Frontend typing is debounced by 300 ms. Changed queries cancel earlier requests, and stale responses are ignored. Search requests do not trigger the app-wide loading overlay; the results area has its own loading state.

If scope is `department` but no saved department exists, return `400` with a useful message. An unknown or undiscoverable `course_id` returns `404`.

## Response contract

Example response to `q=CS301&type=all&scope=all&page=1`:

```json
{
  "counts": { "courses": 1, "resources": 2, "practice": 1 },
  "courses": [
    {
      "id": 1,
      "name": "Data Structures & Algorithms",
      "code": "CS301",
      "department_name": "Computer Science & Engineering",
      "resources_count": 2,
      "practice_count": 1
    }
  ],
  "resources": [
    {
      "id": 101,
      "title": "Recursion revision notes",
      "course_names": ["Data Structures & Algorithms"],
      "file_extension": "pdf",
      "is_locked": false
    },
    {
      "id": 102,
      "title": "Trees and graphs worksheet",
      "course_names": ["Data Structures & Algorithms"],
      "file_extension": "docx",
      "is_locked": true
    }
  ],
  "practice": [
    {
      "id": 201,
      "title": "DSA Quiz Set A",
      "course": { "id": 1, "name": "Data Structures & Algorithms", "code": "CS301" },
      "exam_type": "quiz",
      "total_questions": 6,
      "is_locked": false
    }
  ],
  "course": null,
  "page": 1,
  "has_more": false
}
```

The example IDs are illustrative; production must return existing entity IDs compatible with the existing detail/question endpoints.

Rules:

1. Always return all three arrays and all count fields, including empty arrays and zero counts. Return `200` with empty arrays when nothing matches.
2. Counts are exact distinct-entity totals **before pagination**, after the query, scope, publication and course restrictions. Counts remain available for all categories, even when `type` requests only one.
3. `type=all`: independently rank and return the first four entries per category. `has_more` is false; the frontend uses category counts to offer “View all”.
4. A category request returns at most 20 entries in that category and empty arrays for the other two. `has_more` indicates whether that category has another page. Echo the requested `page`. Pages past the end return an empty array and `has_more=false`.
5. `course` is null without `course_id`. Otherwise return the full SearchCourse object, regardless of the text query. Its resource/practice counts describe the available course catalog, not just current text matches.
6. Course counts describe distinct published resource records and distinct practice papers. A shared resource may belong to several courses; show all of its course names but return that resource once per search result set.
7. Course IDs identify canonical courses, not department/course-offering mapping IDs. Do not duplicate courses for regular, extension and distance offerings. When shared between departments, `department_name` can be a readable joined label of the associated departments.
8. `exam_type` must be one of `quiz`, `final`, `exit`, `exit_real`, `exit_model`, matching the existing exam API. Counts and IDs must reference papers actually available through the existing APIs.
9. A practice result’s `course` is nullable. Department-level exit exams return `course: null`; the frontend labels them “Department-level exam” and clears previous course context before opening the simulation. Include them in unrestricted and matching department searches, but exclude them when `course_id` is supplied. Regular course quizzes continue to return a course object.
10. `file_extension` is a string without a leading dot, or null when unknown. Never invent file metadata.

## Matching and relevance

Apply the same matching rules across categories:

- Courses: course name, code and department name.
- Resources: title, description, tags, linked course names and codes.
- Practice: paper title, linked course name/code, question text and question topic/chapter labels. A paper matches if a question matches. Do not search correct-answer fields or explanations.
- Match course names/codes to their resources and papers so “CS301” returns useful content, not only the course entry.
- For multiword queries, require all terms within the same searchable entity document; one question's searchable text can contribute to its paper's document.
- Normalize case, Unicode and whitespace; handle punctuation and code spacing consistently. Use parameterized database queries. Preserve non-Latin letters rather than stripping them.
- Rank exact course code/title matches first, then title prefixes, whole terms, related metadata, and question-body matches. Boost the student's department only as a tie breaker or small boost; do not hide stronger matches in other departments.
- Add limited spelling tolerance for longer natural-language words. Avoid fuzzy correction of numeric course codes: CS301 must not match CS305 merely because one digit differs.
- Use deterministic final ordering, such as descending relevance then ascending entity ID, so pagination does not reshuffle equal scores.

The frontend's development mock demonstrates simple prefix and one-edit spelling matching. It is not the production ranking implementation and does not index document contents or perform OCR.

## Suggested Django/PostgreSQL implementation

Start with PostgreSQL full-text search and `pg_trgm`, if available in your backend environment; a separate search service is not required for a first version.

1. Add a DRF view/serializer validating the parameters above; use existing auth and permissions.
2. Build searchable text for canonical courses, published resources and published practice papers. For papers, include searchable question text/topics but never answer keys. Update search documents whenever content is edited, published, reassigned or removed.
3. Use weighted search vectors plus trigram fallback for eligible words. Index vectors with GIN; index normalized course codes for exact/prefix lookup. Keep course/department relationship joins indexed.
4. Filter publication/discovery permissions before ranking/counting. Use distinct IDs or precomputed documents to prevent join duplicates.
5. Fetch only requested top/page rows. Batch related course names and counts to avoid a query per result. Do not load every course or question into the browser to search it.
6. If caching, include user entitlement/profile scope and all request parameters in the key. Invalidate on publication, permissions and subscription changes. Do not share locked/unlocked flags across students.
7. Measure representative search latency and database query plans with realistic catalog size. Add per-user request throttling and bounded query length/page values. The existing frontend request timeout is 15 seconds.

## Publication and access rules

Only searchable, published content may appear. Exclude drafts, pending/rejected uploads, removed files and unpublished papers from results and counts.

Free students may discover Premium titles if permitted by your product rules; set `is_locked=true`. Determine access from the current authenticated student's actual entitlement, including subscription expiry and any per-item restriction. The frontend uses that flag for navigation, but existing detail/download/question APIs must enforce access independently.

Never include signed file URLs, download URLs, answer options, correct answers, explanations, Telegram login data or student details in search responses. A question match returns only the parent paper metadata. Apply course visibility rules consistently across search and existing resource/practice APIs.

## Integration and acceptance checks

1. Implement the endpoint above in the separate backend repository. Keep existing resource, quiz, subscription and timed-exam endpoints compatible.
2. Run the frontend with `VITE_FORCE_DEV_MOCKS=false` and configure the existing `VITE_API_BASE_URL` to the backend origin. Allow the local frontend origin in CORS. No new frontend environment variables are required.
3. Validate name, exact code, prefix, multiword and question-topic searches; use terms that appear only in question text to confirm question indexing works.
4. Verify typo tolerance without fuzzy numeric-code matches; ordering must remain stable across pages.
5. Verify unrestricted discovery, department-only results and course browsing with an empty query. Confirm shared courses/resources are deduplicated.
6. Confirm category counts, four-per-group overview limits, 20-item pages, empty results and page-past-end behavior.
7. Confirm drafts are absent from counts and results. Test Free, expired and active Premium accounts. Direct requests to protected content must still be rejected independently of search.
8. Check resource opening, quiz/past-exam attempts and exit-exam start pages using IDs from search. Confirm the unfinished-attempt prompt.
9. Test `400`, `401`, `404`, `429`, network and server errors; the frontend must show the error/retry state without substituting mocks for HTTP errors.

No filename or PDF/Word body indexing is promised by this version. That can be a later backend capability while keeping the response shape stable.
