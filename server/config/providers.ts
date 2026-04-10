/**
 * Central configuration for external scholarly metadata providers.
 * Secrets are kept server-side and never exposed to the client.
 */

export const providerConfig = {
  crossref: {
    mailto: process.env.CROSSREF_MAILTO || '',
    get isConfigured() { return this.mailto.trim().length > 0; },
    isMandatory: false
  },
  openalex: {
    apiKey: process.env.OPENALEX_API_KEY || '',
    get isConfigured() { return this.apiKey.trim().length > 0; },
    isMandatory: false
  },
  semanticScholar: {
    apiKey: process.env.SEMANTIC_SCHOLAR_API_KEY || '',
    get isConfigured() { return this.apiKey.trim().length > 0; },
    isMandatory: true
  }
};
