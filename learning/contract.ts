// BELLO learning data contract (ML 02, docs/ai/learning-pipeline.md).
// Everything here stays on the device (IndexedDB) unless the person exports it. No photos, no body
// data, no chat text: garments are described by the attributes the recommender uses, frozen at the
// time of the recommendation so later edits to a garment do not rewrite history.

export const SCHEMA_VERSION = 1;
export const FEATURE_VERSION = 'f1';
/** The production recommender that produced the candidates (rules engine + STEP 04 taste heuristic). */
export const POLICY_VERSION = 'rules-2026.12';

export type Surface = 'home-auto' | 'home-shuffle' | 'home-strip' | 'chat' | 'canvas-shuffle';
export type Category = '상의' | '하의' | '원피스' | '아우터' | '신발' | '가방' | '기타';

/** Frozen garment attributes at recommendation time. */
export interface GarmentSnapshot {
  category: Category;
  /** CIELAB from colorScience.ts: L 0–100, a/b about −128–127, chroma ≥ 0, hue radians −π–π */
  lab: { l: number; a: number; b: number; c: number; h: number };
  styles: string[];            // outfitHarmony.styleTags
  material: string;            // material words only (no name)
  occasionMatch: boolean;      // lookEngine.matchesOccasion for the session's occasion
  weatherMatch: boolean;       // lookEngine.matchesWeather for the session's weather
  seasonMismatch: boolean;     // outfitHarmony.seasonMismatch for the session's weather
  owned: boolean;
  wear60: number;              // times worn in the 60 days before the session
  daysSinceWorn: number | null;// null = never worn
  prior: number;               // tasteModel.inferredPoints for this garment (−12…24), 0 if none
  swappedOut: number;          // times the person swapped this garment out before
}

export interface SessionContext {
  occasion: string; weather: string;
  weatherSource: 'forecast' | 'default';
  date: string;                // YYYY-MM-DD (local)
  hourBucket: number;          // 0–5, four-hour buckets
  pinnedIds: string[];
  personalize: boolean;
}

export interface Candidate {
  candidateId: string;         // lookKey of the garment ids
  ids: string[];
  rank: number;                // position the policy gave it (0 = first)
  ruleScore: number;           // production score (with personalisation when on)
  baseScore: number;           // rules only, no personal memory
  harmony: number;             // sum of colour/palette/style pair points (outfitHarmony)
  features: number[];          // FEATURE_VERSION vector (learning/features.ts)
  shadowScore?: number;        // shadow model, never used to pick
}

export interface LearningSession {
  comparison?: {ids:string[]; promotedFrom?:number};
  schemaVersion: number; sessionId: string; surface: Surface; createdAt: string;
  policyVersion: string; featureVersion: string; modelVersion: string | null;
  context: SessionContext;
  candidates: Candidate[];
  garments: Record<string, GarmentSnapshot>;
}

/**
 * exposed   the candidate was actually on screen (visible ≥ 600 ms while the app was in front)
 * selected  the person chose it (tap in a list, applied a chat proposal)
 * skipped   moved on without choosing (shuffle, closed) — implicit, NOT a dislike
 * swapped / pinned / unpinned / removed / undo / edited — edits after showing
 * saved / worn — outcomes; rejected / liked / disliked — explicit feedback
 */
export type EventType = 'exposed' | 'selected' | 'skipped' | 'swapped' | 'pinned' | 'unpinned' | 'removed' | 'undo' | 'edited'
  | 'saved' | 'worn' | 'rejected' | 'liked' | 'disliked';
export const EXPLICIT: readonly EventType[] = ['rejected', 'liked', 'disliked'];
export const IMPLICIT: readonly EventType[] = ['exposed', 'selected', 'skipped', 'swapped', 'pinned', 'unpinned', 'removed', 'undo', 'edited'];
export const OUTCOME: readonly EventType[] = ['saved', 'worn'];

export interface LearningEvent {
  schemaVersion: number; eventId: string; sessionId: string; at: string; type: EventType;
  candidateId?: string;
  /** garment ids the event is about; for edits, the outfit after the edit */
  ids?: string[];
  from?: string; to?: string;  // swaps
}

/** One record per session in the export, with the field names of the ML 02 contract. */
export interface TrainingRecord {
  schemaVersion: number; sessionId: string; timestamp: string; context: SessionContext;
  policyVersion: string; modelVersion: string | null; featureVersion: string;
  candidateIds: string[]; candidateRank: Record<string, number>;
  exposedCandidateIds: string[]; selectedCandidateIds: string[];
  featureSnapshot: Record<string, number[]>;
  scores: Record<string, { rule: number; base: number; harmony: number; shadow?: number }>;
  candidates: Record<string, string[]>;
  garments: Record<string, GarmentSnapshot>;
  explicitFeedback: LearningEvent[]; implicitFeedback: LearningEvent[]; outcome: LearningEvent[];
}
