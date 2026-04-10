export interface ParsedReference {
  raw_reference: string;
  style_hint: string;
  type_hint: string;
  title: string | null;
  authors: string[];
  year: number | null;
  journal_or_book: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  publisher: string | null;
  doi: string | null;
  url: string | null;
  parsing_confidence: number;
  needs_manual_review: boolean;
}

export type ResultCategory = 'confirmed' | 'likely_exists_but_citation_incorrect' | 'possible_near_match' | 'not_verified';

export interface VerificationResult {
  rawInput: string;
  parsedMetadata: ParsedReference | null;
  bestCandidate: any | null;
  resultCategory: ResultCategory;
  confidenceScore: number;
  matchedFields: string[];
  mismatchedFields: string[];
  explanation: string;
  needsManualReview: boolean;
}

export interface ScoredMatch {
  bestCandidate: any | null;
  category: ResultCategory;
  score: number;
  matchedFields: string[];
  mismatchedFields: string[];
}
