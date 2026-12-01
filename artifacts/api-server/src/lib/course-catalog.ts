import { logger } from "./logger";
import { isSupabaseConfigured, supabaseRequest } from "./supabase-rest";
import { tncOptionalAuthRequest, tncProtectedRequest, tncPublicRequest } from "./tnc-session";
import fallbackCourses from "../data/courses-fallback.json";

export type CourseDataSource = "crm" | "mirror" | "snapshot";

export interface CourseCatalogResult {
  rows: Record<string, unknown>[];
  source: CourseDataSource;
}

const MIRROR_RESOURCE = "courses";
const MEMORY_CACHE_MS = 60_000;
const SNAPSHOT_ROWS = fallbackCourses as unknown as Record<string, unknown>[];

let memoryCache: { rows: Record<string, unknown>[]; source: CourseDataSource; cachedAt: number } | null = null;
let inFlight: Promise<CourseCatalogResult> | null = null;

function unwrap(value: unknown): unknown {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        return unwrap(JSON.parse(trimmed));
      } catch {
        return value;
      }
    }
    return value;
  }
  return value;
}

export function rowsFromPayload(value: unknown): Record<string, unknown>[] {
  const unwrapped = unwrap(value);
  if (Array.isArray(unwrapped)) {
    return unwrapped.filter((row): row is Record<string, unknown> =>
      Boolean(row) && typeof row === "object" && !Array.isArray(row),
    );
  }
  if (!unwrapped || typeof unwrapped !== "object") return [];
  const record = unwrapped as Record<string, unknown>;
  for (const key of ["data", "rows", "records", "result", "items"]) {
    const rows = rowsFromPayload(record[key]);
    if (rows.length) return rows;
  }
  return [];
}

/** Deduplicate by row_id and keep newest-first ordering. */
export function normalizeCourseRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  const seen = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const key = String(row.row_id ?? "").trim() || `idx-${seen.size}`;
    if (!seen.has(key)) seen.set(key, row);
  }
  return [...seen.values()].sort((a, b) => {
    const aTime = String(a.cr_on ?? "");
    const bTime = String(b.cr_on ?? "");
    return bTime.localeCompare(aTime);
  });
}

async function fromCrm(): Promise<Record<string, unknown>[]> {
  const attempts: Array<() => Promise<unknown>> = [
    () => tncProtectedRequest("fe_co"),
    () => tncProtectedRequest("fe", { json: "*" }, { sch: "t_co", cond: {}, limit: 1000 }),
    () => tncOptionalAuthRequest("fe_co"),
    () => tncPublicRequest("fe_co", {}),
  ];
  let lastError: unknown;
  for (const attempt of attempts) {
    try {
      const rows = rowsFromPayload(await attempt());
      if (rows.length) return rows;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) throw lastError;
  return [];
}

async function readMirror(): Promise<Record<string, unknown>[]> {
  if (!isSupabaseConfigured()) return [];
  try {
    const rows = await supabaseRequest<Array<{ payload: unknown }>>(
      `api_mirror?select=payload&resource=eq.${MIRROR_RESOURCE}&limit=1`,
    );
    return rows.length ? rowsFromPayload(rows[0].payload) : [];
  } catch {
    return [];
  }
}

async function writeMirror(rows: Record<string, unknown>[]): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const now = new Date().toISOString();
  try {
    await Promise.all([
      supabaseRequest<void>("api_mirror?on_conflict=resource", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify([{ resource: MIRROR_RESOURCE, source_table: "t_co", payload: rows, synced_at: now }]),
      }),
      supabaseRequest<void>("api_sync_state?on_conflict=resource", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify([{ resource: MIRROR_RESOURCE, row_count: rows.length, synced_at: now, error: null }]),
      }),
    ]);
  } catch (error) {
    logger.warn({ err: error }, "Could not persist course catalogue mirror");
  }
}

/**
 * Course catalogue with layered fallbacks: memory -> CRM -> Supabase mirror -> bundled snapshot.
 * Never throws; an unreachable CRM still yields the last known catalogue.
 */
export async function getCourseCatalog(options: { forceRefresh?: boolean } = {}): Promise<CourseCatalogResult> {
  if (!options.forceRefresh && memoryCache && Date.now() - memoryCache.cachedAt < MEMORY_CACHE_MS) {
    return { rows: memoryCache.rows, source: memoryCache.source };
  }
  if (inFlight) return inFlight;

  inFlight = (async (): Promise<CourseCatalogResult> => {
    try {
      const rows = normalizeCourseRows(await fromCrm());
      if (rows.length) {
        memoryCache = { rows, source: "crm", cachedAt: Date.now() };
        void writeMirror(rows);
        return { rows, source: "crm" };
      }
    } catch (error) {
      logger.warn({ err: error }, "Course catalogue fetch from CRM failed; using cached copy");
    }

    const mirrored = normalizeCourseRows(await readMirror());
    if (mirrored.length) {
      memoryCache = { rows: mirrored, source: "mirror", cachedAt: Date.now() };
      return { rows: mirrored, source: "mirror" };
    }

    const snapshot = normalizeCourseRows(SNAPSHOT_ROWS);
    memoryCache = { rows: snapshot, source: "snapshot", cachedAt: Date.now() };
    return { rows: snapshot, source: "snapshot" };
  })();

  try {
    return await inFlight;
  } finally {
    inFlight = null;
  }
}

/** Lightweight id/name list used by the admin batch selector. */
export async function listCourseCatalog(): Promise<Array<{ rowId: string; name: string }>> {
  const { rows } = await getCourseCatalog();
  return rows.map((row) => {
    const rawJson = row.json;
    let json: Record<string, unknown> = {};
    if (typeof rawJson === "string") {
      try {
        json = JSON.parse(rawJson) as Record<string, unknown>;
      } catch {
        json = {};
      }
    } else if (rawJson && typeof rawJson === "object") {
      json = rawJson as Record<string, unknown>;
    }
    return { rowId: String(row.row_id ?? ""), name: String(json._na ?? "") };
  }).filter((course) => course.rowId);
}
