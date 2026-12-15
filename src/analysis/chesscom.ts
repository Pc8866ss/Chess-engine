import { parsePgn, type ParsedPgn } from './pgn.ts';

const CHESSCOM_HEADERS = {
  'User-Agent': 'ChessEngineCoach/1.0 (local-analysis-app)',
  Accept: 'application/json',
};

export interface ChessComProfile {
  username: string;
  title?: string;
  avatar?: string;
  country?: string;
  ratings: {
    rapid?: number;
    blitz?: number;
    bullet?: number;
    daily?: number;
  };
}

export interface FetchedGame {
  url: string;
  timeClass: string;
  rated: boolean;
  whiteUsername: string;
  blackUsername: string;
  whiteRating: number;
  blackRating: number;
  whiteResult: string;
  blackResult: string;
  eco?: string;
  pgn: ParsedPgn;
  endTime: number;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: CHESSCOM_HEADERS });
  if (!res.ok) {
    throw new Error(`Chess.com API error ${res.status} for ${url}`);
  }
  return (await res.json()) as T;
}

export async function fetchChessComProfile(
  username: string
): Promise<ChessComProfile> {
  const clean = username.trim().toLowerCase();
  const [profile, stats] = await Promise.all([
    fetchJson<{
      username?: string;
      title?: string;
      avatar?: string;
      country?: string;
    }>(`https://api.chess.com/pub/player/${encodeURIComponent(clean)}`),
    fetchJson<{
      chess_rapid?: { last?: { rating?: number } };
      chess_blitz?: { last?: { rating?: number } };
      chess_bullet?: { last?: { rating?: number } };
      chess_daily?: { last?: { rating?: number } };
    }>(`https://api.chess.com/pub/player/${encodeURIComponent(clean)}/stats`).catch(
      () => ({})
    ),
  ]);

  return {
    username: profile.username || clean,
    title: profile.title,
    avatar: profile.avatar,
    country: profile.country?.split('/').pop(),
    ratings: {
      rapid: stats.chess_rapid?.last?.rating,
      blitz: stats.chess_blitz?.last?.rating,
      bullet: stats.chess_bullet?.last?.rating,
      daily: stats.chess_daily?.last?.rating,
    },
  };
}

export async function fetchChessComGames(
  username: string,
  maxGames: number = 25,
  timeClassFilter?: string
): Promise<FetchedGame[]> {
  const clean = username.trim().toLowerCase();
  const archivesRes = await fetchJson<{ archives: string[] }>(
    `https://api.chess.com/pub/player/${encodeURIComponent(clean)}/games/archives`
  );

  const archives = archivesRes.archives || [];
  const collected: FetchedGame[] = [];

  // Iterate newest archive first
  for (let i = archives.length - 1; i >= 0 && collected.length < maxGames; i--) {
    const monthRes = await fetchJson<{
      games: Array<{
        url?: string;
        pgn?: string;
        time_class?: string;
        rated?: boolean;
        end_time?: number;
        eco?: string;
        rules?: string;
        white?: { username?: string; rating?: number; result?: string };
        black?: { username?: string; rating?: number; result?: string };
      }>;
    }>(archives[i]);

    const games = monthRes.games || [];
    for (let j = games.length - 1; j >= 0 && collected.length < maxGames; j--) {
      const g = games[j];
      if (!g.pgn || (g.rules && g.rules !== 'chess')) continue;
      if (timeClassFilter && g.time_class !== timeClassFilter) continue;

      const parsed = parsePgn(g.pgn);
      if (parsed.moves.length < 4) continue;

      collected.push({
        url: g.url || '',
        timeClass: g.time_class || 'unknown',
        rated: Boolean(g.rated),
        whiteUsername: g.white?.username || 'White',
        blackUsername: g.black?.username || 'Black',
        whiteRating: g.white?.rating || 0,
        blackRating: g.black?.rating || 0,
        whiteResult: g.white?.result || '',
        blackResult: g.black?.result || '',
        eco: g.eco || parsed.headers.ECOUrl || parsed.headers.ECO,
        pgn: parsed,
        endTime: g.end_time || 0,
      });
    }
  }

  return collected;
}
