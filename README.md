# Leena: comparison, recommendation and chat

This module accepts the team's `qarin.request.v2` / `qarin.offer.v2` dictionaries.
It contains no fixed offers, company names, customer data or API keys. It uses
Python 3.10+ and the standard library; no pip dependencies are needed.

## Python integration

From the repository root (the existing `ai/` directory is a namespace package):

```python
import json
from ai.comparison import compare, analyze, chat

request = json.load(open("ai/schema/company_request.example.json", encoding="utf-8"))
# Select only this customer's quotes. Do NOT glob ai/output: it contains two customers.
names = ["QTN_-_Malath", "QTN_-_Med_GUlf", "QTN_-_GIG"]
offers = [json.load(open(f"ai/output/{n}.offer.json", encoding="utf-8")) for n in names]

table_only = compare(request, offers)  # offline, no API key
result = analyze(request, offers)     # Gemini recommendation
reply = chat("ليش هذا العرض بدل الأرخص؟", request, offers, result)
follow_up = chat("وش نقاط ضعفه؟", request, offers, result, reply["history"])
```

Set `GEMINI_API_KEY` in the **server** environment. Never put it in the browser,
Git, notebooks or request logs. `model=` is optional on `analyze` and `chat`;
default is `gemini-3.5-flash-lite`. Availability/free quota depend on the account.
Gemini receives the supplied customer data: use authorized/anonymized test data.

## Outputs for the SWE

- `overview`: insurer, both tax bases, member count, count match, status, terms,
  extraction warnings. A count match is **not** proof of the latest census version.
- `overall_table`: six benefit rows, cells keyed by `offer_id`; group values by
  class for one overall table. Display overview prices/member counts above it.
- `comparisons`: full per-class results, original node values, sources, reason,
  required value and status (`يطابق`, `أعلى`, `أقل`, `يحتاج تأكيد`).
- `recommendation_ar`: brief Arabic text with the suggested offer, reasons and
  cautions. It is deliberately provisional, not a contractually verified match.
- `input_fingerprint`: deterministic hash of request and offers. Persist with the
  result; any changed input invalidates it. No customer-global cache/history exists.
- Chat returns `answer_ar`, `history`, and `input_fingerprint`.

Missing offer IDs get a content-derived ID without modifying the supplied data.
For production, assign persistent unique IDs in the backend. Category mapping
uses `classes[].mapped_client_class`, not insurer names or a fixed class count.
Order-only mappings are unverified until `mapping_confirmed=true`.

## Changes to requirements or offers

1. Authorize the customer/request in the backend and load only its offers.
2. Pass the latest request and offers to `compare`/`analyze`.
3. Replace stored results only on success; invalidate prior results/history when
   input changes. `chat` rejects a stale fingerprint.
4. Do not reuse history between customers or changed inputs.

Null is unknown, never zero/noncoverage. Conflicts/flags force confirmation.
Missing category requirements cannot produce a match. Lower outpatient percentage
is more favorable; room grades are suite > private > semi_private > shared.
Copay caps are preserved in original values and must only be compared within the
same provider/network context. No default legal-policy limits are assumed.

Network matching belongs to the backend: populate `match_summary` and
`requested_hospitals` statuses. Empty network data remains unknown. Synthetic
hospital lists are not included. Reference-policy minimum comparisons are deferred.

## Existing Spring/FastAPI contract

The existing `ai-service/main.py` and `docs/AI_INTEGRATION.md` use the Spring
comparison DTO at `/v1/summarize`; that is **not** the extraction v2 schema.
This contribution does not replace pricing/extraction stubs or silently reinterpret
that DTO. The SWE must adapt Spring data to v2, or add separate endpoints receiving:

```json
{"company_request": {}, "offers": []}
```

For chat also provide `question`, the current `comparison_result`, and per-session
`history`. Forward only authorized server-loaded context. Do not expose an
unauthenticated paid-inference endpoint. HTTP handlers should offload synchronous
calls and allow a request timeout covering the Gemini call.

Errors propagate. On Gemini 503 show a retryable error; on 429 explain quota.
Do not label fallback/offline tables as successful model recommendations. You can
still render `compare(...)` without Gemini when the model is unavailable.

## Tests

```bash
python -m unittest discover -s ai/comparison/tests -v
```

Tests use fictional inputs and a fake LLM; they do not spend API quota. They cover
changed inputs, missing requirements, room equality, conflicts and null handling.
Real Gemini Arabic reasoning still requires evaluation against the source PDFs.
