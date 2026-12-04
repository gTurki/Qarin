## Comparison, recommendation and chat for extracted insurance offers

Adds `ai/comparison` as an importable Python module accepting the existing v2
company-request and extracted-offer JSON. It returns an overall table, per-class
comparisons, a provisional Gemini recommendation and evidence-backed chat.

Inputs are dynamic; changed requests/offers invalidate prior chat context using
an input fingerprint. No API keys, customer files or fixed insurer examples are
included. Network matching stays with the backend; missing data remains unknown.

The README documents Python calls, return fields, key setup and the adaptation
needed for the existing Spring `/v1/summarize` DTO. Existing pricing/extraction
stubs and frontend routes are unchanged.

Validation: three offline unit tests pass (rules/null/conflict handling, changed
inputs/stale chat, unique IDs and failed model calls). Live Gemini reliability
is not asserted; 503 and quota errors propagate instead of fabricating results.
