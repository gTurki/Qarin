# Qarin model service contract

The Spring Boot backend calls one HTTP service for every AI feature. The AI team ships
that service; the website needs no change as long as the shapes below hold.

- Set `QARIN_AI_URL` (for example `http://localhost:8000`) before starting the backend.
- If the variable is empty, or the service is down or errors, the backend falls back to
  built-in rules. The demo therefore always works offline.
- A runnable reference stub is in [`ai-service/main.py`](../ai-service/main.py).
- `GET /api/ai/status` (any signed-in user) reports whether the service is configured and reachable.

All bodies are JSON (UTF-8) unless stated. Money is SAR per member per year, excluding VAT.

## `GET /health`

Any 2xx answer means reachable.

## `POST /v1/price` — smart underwriting

Used by the insurer screen, button "اقتراح أسعار ذكي".

Request:

```json
{
  "rfqId": 1,
  "sector": "المقاولات والإنشاءات",
  "city": "الرياض",
  "classes": [
    {
      "rfqClassId": 1,
      "name": "الإدارة (A)",
      "benefits": {
        "annualLimit": 1000000, "roomType": "PRIVATE", "dentalLimit": 5000, "opticalLimit": 1500,
        "maternityLimit": 20000, "opCopayPercent": 10, "opCopayCap": 50, "pharmacyCopayPercent": 10,
        "chronicCovered": true, "preexistingCovered": true, "worldwideEmergency": true
      },
      "hospitals": [{ "id": 1, "nameEn": "Kingdom Hospital", "city": "الرياض", "tier": 1 }],
      "census": { "employees": 18, "spouses": 14, "children": 30, "seniors": 2 }
    }
  ]
}
```

`roomType` is one of `WARD`, `SHARED`, `PRIVATE`, `SUITE`. `tier` runs from 1 (premium) to 4 (basic).

Response:

```json
{
  "classes": [
    { "rfqClassId": 1, "rateEmployee": 9800, "rateSpouse": 14500, "rateChild": 7600, "rateSenior": 31000 }
  ],
  "explanation": "Arabic or English sentence shown to the underwriter"
}
```

## `POST /v1/summarize` — decision summary for the employer

Used by the client comparison screen, button "حلّل العروض".

Request: the full comparison object the website shows, as returned by
`GET /api/client/rfqs/{id}/comparison` (quotes, flags, per-member cost, compliance score).

Response:

```json
{ "textAr": "• ...\n• ..." }
```

## `POST /v1/extract-quote` — read an insurer's PDF quotation

Used by the insurer screen, button "استخراج من ملف PDF".

Request: `multipart/form-data` with one field `file` (the PDF, up to 20 MB).

Response (every field optional; the screen fills what it gets and the underwriter reviews):

```json
{
  "classes": [
    {
      "rfqClassId": 1,
      "networkName": "NW5",
      "rateEmployee": 3700, "rateSpouse": 5800, "rateChild": 2950, "rateSenior": null,
      "benefits": { "dentalLimit": 1500, "opticalLimit": 800, "roomType": "SHARED" },
      "hospitalNames": ["Kingdom Hospital", "Dallah Hospital - Al Nakheel"]
    }
  ],
  "exclusions": "text"
}
```

When `rfqClassId` is missing, classes are matched by position. `hospitalNames` are matched
against the unified hospital list by English or Arabic name.

## Optional: Claude summaries

Without a team model, summaries can come from Claude through Spring AI:
set `QARIN_CHAT_MODEL=anthropic` and `ANTHROPIC_API_KEY`. Order of preference is
team model, then Claude, then rules.
