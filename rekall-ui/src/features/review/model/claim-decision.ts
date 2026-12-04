export type ClaimDecision =
  | { action: 'accept'; revision: string }
  | { action: 'sendBack'; revision: string; feedback: string }
  | { action: 'undo'; revision: string; outcome: 'accepted' | 'sentBack'; claimedAt: string | null; runningAt: string | null }
