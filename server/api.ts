import { Router } from 'express';
import { scoreMatch } from './services/scoreMatch.js';
import { searchCrossref } from './tools/crossref.js';
import { searchOpenAlex } from './tools/openalex.js';
import { searchSemanticScholar } from './tools/semanticscholar.js';
import { VerificationResult, ScoredMatch } from './types.js';
import { providerConfig } from './config/providers.js';

const router = Router();

router.get('/config', (req, res) => {
  res.json({
    crossref: { isConfigured: providerConfig.crossref.isConfigured, isMandatory: providerConfig.crossref.isMandatory },
    openalex: { isConfigured: providerConfig.openalex.isConfigured, isMandatory: providerConfig.openalex.isMandatory },
    semanticScholar: { isConfigured: providerConfig.semanticScholar.isConfigured, isMandatory: providerConfig.semanticScholar.isMandatory }
  });
});

const SEARCH_TIMEOUT_MS = 10000; // 10 seconds per reference

router.post('/searchExternal', async (req, res) => {
  try {
    const { parsedReference } = req.body;
    if (!parsedReference) {
      return res.status(400).json({ error: 'Invalid parsedReference' });
    }

    let bestScoredMatch = scoreMatch(parsedReference, null);

    // Helper to run a search with timeout
    const runSearch = async (searchFn: Function, name: string) => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS);
        
        const candidate = await searchFn(parsedReference, { signal: controller.signal });
        clearTimeout(timeoutId);
        
        if (candidate) {
          const scoredMatch = scoreMatch(parsedReference, candidate);
          return scoredMatch;
        }
      } catch (error: any) {
        if (error.name === 'AbortError') {
          console.warn(`[${name}] Search timed out after ${SEARCH_TIMEOUT_MS}ms`);
        } else {
          console.error(`[${name}] Search error:`, error);
        }
      }
      return null;
    };

    // 1. Primary: Crossref
    const crossrefMatch = await runSearch(searchCrossref, 'Crossref');
    if (crossrefMatch) {
      if (!bestScoredMatch.bestCandidate || crossrefMatch.score > bestScoredMatch.score) {
        bestScoredMatch = crossrefMatch;
      }
      // Early exit if confirmed
      if (bestScoredMatch.category === 'confirmed') {
        return res.json(bestScoredMatch);
      }
    }

    // 2. Secondary: OpenAlex
    const openAlexMatch = await runSearch(searchOpenAlex, 'OpenAlex');
    if (openAlexMatch) {
      if (!bestScoredMatch.bestCandidate || openAlexMatch.score > bestScoredMatch.score) {
        bestScoredMatch = openAlexMatch;
      }
      // Early exit if confirmed
      if (bestScoredMatch.category === 'confirmed') {
        return res.json(bestScoredMatch);
      }
    }

    // 3. Supplemental: Semantic Scholar
    const semanticScholarMatch = await runSearch(searchSemanticScholar, 'Semantic Scholar');
    if (semanticScholarMatch) {
      if (!bestScoredMatch.bestCandidate || semanticScholarMatch.score > bestScoredMatch.score) {
        bestScoredMatch = semanticScholarMatch;
      }
    }

    res.json(bestScoredMatch);
  } catch (error: any) {
    console.error('Search external error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
