import type { Match, Outcome } from "../types";

export interface MatchScore {
  chessA: number;
  chessB: number;
  unoA: number;
  unoB: number;
  totalA: number;
  totalB: number;
  mpA: number;
  mpB: number;
  winner: "A" | "B" | "T";
}

function boardPoints(o: Outcome | null): [number, number] {
  if (o === "A") return [2, 0];
  if (o === "B") return [0, 2];
  if (o === "D") return [1, 1];
  return [0, 0];
}

export function scoreMatch(m: Match): MatchScore {
  let chessA = 0;
  let chessB = 0;
  for (const b of m.boards) {
    const [pa, pb] = boardPoints(b);
    chessA += pa;
    chessB += pb;
  }
  const unoA = m.unoWinner === "A" ? 4 : 0;
  const unoB = m.unoWinner === "B" ? 4 : 0;
  const totalA = chessA + unoA;
  const totalB = chessB + unoB;
  const winner: "A" | "B" | "T" = totalA > totalB ? "A" : totalB > totalA ? "B" : "T";
  const mpA = winner === "A" ? 2 : winner === "T" ? 1 : 0;
  const mpB = winner === "B" ? 2 : winner === "T" ? 1 : 0;
  return { chessA, chessB, unoA, unoB, totalA, totalB, mpA, mpB, winner };
}

export function resultEntered(m: Match): boolean {
  return m.boards.every((b) => b !== null) && m.unoWinner !== null;
}
