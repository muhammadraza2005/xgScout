import type {
  HealthResponse,
  KnowledgeChunk,
  PlayerComparisonResponse,
  PlayerProfile,
  PlayersMetadata,
  SSEEventPayload,
  SessionDetailResponse,
  SessionSummary,
  SquadSummary,
  SquadTacticalProfile,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000/api/v1";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    let code: string | undefined;
    try {
      const body = await res.json();
      detail = body.detail?.message || body.detail || detail;
      code = body.error;
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError(String(detail), res.status, code);
  }
  return res.json() as Promise<T>;
}

export async function getHealth(): Promise<HealthResponse> {
  return fetchJson<HealthResponse>("/health");
}

export async function getGraphMermaid(): Promise<{ nodes: string[]; mermaid: string }> {
  return fetchJson<{ nodes: string[]; mermaid: string }>("/graph/mermaid");
}

export async function getPlayersMetadata(): Promise<PlayersMetadata> {
  return fetchJson<PlayersMetadata>("/players/metadata");
}

export async function searchPlayers(
  params: Record<string, string | number | undefined>
): Promise<{ count: number; players: PlayerProfile[] }> {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") {
      query.set(k, String(v));
    }
  }
  return fetchJson<{ count: number; players: PlayerProfile[] }>(
    `/players/search?${query.toString()}`
  );
}

export async function comparePlayers(
  playerNames: string[],
  metrics?: string[]
): Promise<PlayerComparisonResponse> {
  return fetchJson<PlayerComparisonResponse>("/players/compare", {
    method: "POST",
    body: JSON.stringify({ player_names: playerNames, metrics }),
  });
}

export async function searchKnowledge(
  q: string,
  topK = 5
): Promise<{ count: number; chunks: KnowledgeChunk[] }> {
  const query = new URLSearchParams({ q, top_k: String(topK) });
  return fetchJson<{ count: number; chunks: KnowledgeChunk[] }>(
    `/knowledge/search?${query.toString()}`
  );
}

export async function listScoutingSessions(): Promise<SessionSummary[]> {
  return fetchJson<SessionSummary[]>("/scouting/sessions");
}

export async function getScoutingSessionDetail(
  threadId: string
): Promise<SessionDetailResponse> {
  return fetchJson<SessionDetailResponse>(`/scouting/sessions/${encodeURIComponent(threadId)}`);
}

export async function deleteScoutingSession(threadId: string): Promise<void> {
  await fetchJson(`/scouting/sessions/${encodeURIComponent(threadId)}`, {
    method: "DELETE",
  });
}

export async function listSquads(
  league?: string
): Promise<{ count: number; squads: SquadSummary[] }> {
  const qs = league ? `?league=${encodeURIComponent(league)}` : "";
  return fetchJson<{ count: number; squads: SquadSummary[] }>(`/tactical/squads${qs}`);
}

export async function getSquadProfile(squadName: string): Promise<SquadTacticalProfile> {
  return fetchJson<SquadTacticalProfile>(
    `/tactical/squads/${encodeURIComponent(squadName)}`
  );
}

/**
 * Stream a POST Server-Sent Events endpoint (`text/event-stream`) using Fetch + ReadableStream.
 */
export async function streamSSEPost(
  path: string,
  body: Record<string, unknown>,
  onEvent: (payload: SSEEventPayload) => void,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    let detail = `Stream request failed (${res.status})`;
    let code: string | undefined;
    try {
      const errBody = await res.json();
      detail = errBody.detail || detail;
      code = errBody.error;
    } catch {
      // ignore
    }
    throw new ApiError(String(detail), res.status, code);
  }

  if (!res.body) {
    throw new ApiError("ReadableStream body unavailable", 500);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const rawBlock = buffer.slice(0, boundary).trim();
      buffer = buffer.slice(boundary + 2);

      if (rawBlock) {
        const dataLines: string[] = [];
        for (const line of rawBlock.split("\n")) {
          if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length > 0) {
          try {
            const parsed = JSON.parse(dataLines.join("\n")) as SSEEventPayload;
            onEvent(parsed);
          } catch {
            // ignore malformed frame
          }
        }
      }
      boundary = buffer.indexOf("\n\n");
    }
  }
}
