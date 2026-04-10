# Academic Reference Verifier

A proof-of-concept full-stack web application to verify academic references against external scholarly metadata sources (Crossref, OpenAlex, Semantic Scholar).

## Architecture & Performance Refactor

The application has been refactored for significant performance improvements when verifying batches of references:

1. **Parallel Processing**: References are processed in parallel with a concurrency limit (default: 3) to avoid overloading external APIs while maximizing throughput.
2. **Progressive Rendering**: The UI updates in real-time as each reference moves through the pipeline (Queued -> Parsing -> Searching -> Explaining -> Completed). You don't have to wait for the entire batch to finish.
3. **Early Exit Strategy**: Providers are queried sequentially (Crossref -> OpenAlex -> Semantic Scholar). If a provider returns a "confirmed" match, the search stops early for that reference, saving time and API calls.
4. **Timeouts**: Each provider search has a strict 10-second timeout to prevent stalling on unresponsive APIs.

## Confirmation Logic

A reference is marked as **Confirmed** if *any single provider* returns sufficient evidence. We do not require all three providers to agree. This is because scholarly databases often have incomplete or non-overlapping coverage. If one reputable source (like Crossref) confirms the metadata, it is highly likely to be accurate.

Sufficient evidence includes:
- An exact DOI match.
- A strong metadata match (high title similarity + author match + year match).

## Confirmation URLs

For every confirmed or near-match result, a clickable confirmation link is provided so users can verify the source record themselves.
- If the matched record has a DOI, the link resolves to `https://doi.org/{doi}`.
- If no DOI is present, the link falls back to the provider's canonical URL for that record (e.g., the OpenAlex ID or Semantic Scholar URL).

## How to Set Up the App

This application uses external databases to check if a reference exists. To get the best results and avoid being blocked by these services, you should add a few settings.

### Where to add these settings:
1. Open the **Settings** or **Secrets** panel in the AI Studio interface.
2. Add the following keys exactly as written below.

### The Settings:

1. **`GEMINI_API_KEY` (Required)**
   - **What it does:** Powers the AI that reads your pasted text and explains the results.
   - **Where to get it:** This is usually provided automatically by AI Studio.

2. **`CROSSREF_MAILTO` (Highly Recommended)**
   - **What it does:** Tells the Crossref database who is making the request. Without this, your requests might be blocked or delayed.
   - **Where to get it:** Just use your own email address (e.g., `your.name@example.com`).

3. **`OPENALEX_API_KEY` (Optional)**
   - **What it does:** Allows you to check the OpenAlex database faster and more reliably.
   - **Where to get it:** You can sign up for free at [OpenAlex](https://openalex.org/).

4. **`SEMANTIC_SCHOLAR_API_KEY` (Optional)**
   - **What it does:** Allows you to check the Semantic Scholar database with higher limits.
   - **Where to get it:** You can request a free key at [Semantic Scholar](https://www.semanticscholar.org/product/api).

---

## How to Test the App

Even if you haven't filled in all the optional keys, the app will still run in "Default/Unconfigured" mode. You can tell which services are active by looking at the badges at the top of the screen.

1. Make sure the app is running.
2. Paste a few sample references into the text area. Examples:
   - *Smith, J. (2020). A study of something. Journal of Science, 10(2), 100-110. https://doi.org/10.1234/5678*
   - *Doe, Jane. "The history of everything." Historical Review 45.3 (2018): 200-250.*
3. Click **Verify References**.
4. The app will:
   - Parse the references.
   - Check Crossref first.
   - If not found, check OpenAlex.
   - If still not found, check Semantic Scholar.
5. Click on a result to expand it and see the parsed metadata, the best external match, and the AI explanation.

## How it Works (Under the Hood)
- **Parsing:** The AI reads the messy text and turns it into structured data (Title, Author, Year, etc.).
- **External Lookup:** The server asks real academic databases if they have a matching record.
- **Deterministic Scoring:** The server uses strict rules (not AI) to compare the parsed text with the database record. It looks for exact DOI matches, title similarities, and author matches.
- **Final Explanation:** The AI looks at the strict score and writes a short, easy-to-read summary. It is forbidden from inventing information.
