export interface ParsedPgn {
  headers: Record<string, string>;
  moves: string[];
}

export function parsePgn(pgnText: string): ParsedPgn {
  const headers: Record<string, string> = {};
  const lines = pgnText.split(/\r?\n/);
  const moveLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const hMatch = trimmed.match(/^\[([A-Za-z0-9_]+)\s+"(.*)"\]$/);
    if (hMatch) {
      headers[hMatch[1]] = hMatch[2];
    } else {
      moveLines.push(trimmed);
    }
  }

  let body = moveLines.join(' ');
  // Strip {comments}
  body = body.replace(/\{[^}]*\}/g, ' ');
  // Strip ; line comments
  body = body.replace(/;[^\n]*/g, ' ');
  // Strip nested variations (...) iteratively
  let prev = '';
  while (prev !== body) {
    prev = body;
    body = body.replace(/\([^()]*\)/g, ' ');
  }
  // Strip NAGs ($1, $14, etc.)
  body = body.replace(/\$\d+/g, ' ');
  // Strip move numbers (1., 1..., 12.)
  body = body.replace(/\d+\.+/g, ' ');
  // Strip game termination markers
  body = body.replace(/\b(1-0|0-1|1\/2-1\/2|\*)\b/g, ' ');

  const moves = body
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t !== '...');

  return { headers, moves };
}

export function splitMultiPgn(pgnBatch: string): ParsedPgn[] {
  const games: ParsedPgn[] = [];
  const chunks = pgnBatch.trim().split(/(?=\[Event\s+")/);
  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const parsed = parsePgn(trimmed);
    if (parsed.moves.length > 0) {
      games.push(parsed);
    }
  }
  return games;
}
