import { GoogleGenAI, Type } from '@google/genai';

function getAiClient() {
  // Vite replaces process.env.GEMINI_API_KEY and process.env.API_KEY with the actual key during build/serve
  const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('API_KEY or GEMINI_API_KEY environment variable is required');
  }
  return new GoogleGenAI({ apiKey });
}

export async function parseReference(rawReference: string) {
  const client = getAiClient();

  const response = await client.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Parse the following academic reference into structured metadata. If a field is missing or uncertain, return null. Do not guess or invent information.\n\nReference:\n${rawReference}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          raw_reference: { type: Type.STRING, description: 'The original raw reference string' },
          style_hint: { type: Type.STRING, description: 'Guessed citation style (e.g., APA, MLA, Chicago). Use "unknown" if unsure.' },
          type_hint: { type: Type.STRING, description: 'Type of publication (e.g., journal_article, book, conference_paper). Use "unknown" if unsure.' },
          title: { type: Type.STRING, description: 'Title of the work', nullable: true },
          authors: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'List of author names. Empty array if none.' },
          year: { type: Type.INTEGER, description: 'Publication year', nullable: true },
          journal_or_book: { type: Type.STRING, description: 'Name of the journal or book', nullable: true },
          volume: { type: Type.STRING, description: 'Volume number', nullable: true },
          issue: { type: Type.STRING, description: 'Issue number', nullable: true },
          pages: { type: Type.STRING, description: 'Page numbers', nullable: true },
          publisher: { type: Type.STRING, description: 'Publisher name', nullable: true },
          doi: { type: Type.STRING, description: 'Digital Object Identifier (DOI)', nullable: true },
          url: { type: Type.STRING, description: 'URL', nullable: true },
          parsing_confidence: { type: Type.NUMBER, description: 'Confidence score from 0.0 to 1.0' },
          needs_manual_review: { type: Type.BOOLEAN, description: 'True if parsing was difficult or ambiguous' }
        },
        required: [
          'raw_reference',
          'style_hint',
          'type_hint',
          'authors',
          'parsing_confidence',
          'needs_manual_review'
        ]
      }
    }
  });

  const text = response.text;
  if (!text) {
    throw new Error('Failed to parse reference: No text returned');
  }

  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error('Failed to parse reference: Invalid JSON');
  }
}

export async function generateExplanation(parsed: any, match: any): Promise<string> {
  const client = getAiClient();

  const prompt = `
You are a strict, conservative academic reference verification assistant. Your ONLY job is to explain the results of a deterministic matching process between a user-provided reference and external scholarly metadata APIs.

Provide your explanation in BOTH English and Traditional Chinese (繁體中文).
Format:
English: [English Explanation]
中文說明：[中文說明]

User's Parsed Reference:
${JSON.stringify(parsed, null, 2)}

Best Match from External APIs (Source: ${match.bestCandidate?.source || 'None'}):
${JSON.stringify(match.bestCandidate || {}, null, 2)}

Match Category: ${match.category}
Confidence Score: ${match.score}
Matched Fields: ${match.matchedFields.join(', ')}
Mismatched Fields: ${match.mismatchedFields.join(', ')}

CRITICAL CONSTRAINTS:
1. NEVER invent or hallucinate information.
2. DO NOT use your internal knowledge to decide if a reference exists. You MUST rely ONLY on the "Best Match from External APIs" provided above.
3. If the Match Category is 'not_verified':
   - If "Best Match from External APIs" is empty/null, state clearly that the reference was "not found" in any queried database.
   - If a candidate was found but the score was too low, state that it is "not verified" because the candidate did not match the parsed reference sufficiently.
4. If the category is 'confirmed', state that the reference was found and matches the external database.
5. If the category is 'likely_exists_but_citation_incorrect', point out the specific discrepancies (e.g., wrong year, misspelled author) based on the mismatched fields.
6. If the category is 'possible_near_match', explain why it's a weak match and what conflicts exist.
7. Keep each language's explanation under 2 sentences. Be direct and objective.
8. ALWAYS provide both English and Chinese versions regardless of the input.
`;

  try {
    const response = await client.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
    });
    return response.text || 'No explanation generated.';
  } catch (error) {
    console.error('Explanation generation error:', error);
    return 'Failed to generate explanation due to an error.';
  }
}
