"""
Reference implementation of the Qarin model-service contract (docs/AI_INTEGRATION.md).

Replace the body of each endpoint with the trained model. Keep the request and
response shapes unchanged and the Spring Boot backend will use it automatically
once QARIN_AI_URL points here.

Run:  pip install fastapi uvicorn python-multipart
      uvicorn main:app --port 8000
"""
from typing import Optional

from fastapi import FastAPI, File, UploadFile
from pydantic import BaseModel

app = FastAPI(title="Qarin model service")


@app.get("/health")
def health():
    return {"status": "UP"}


# ------------------------------------------------------------------ /v1/price

class Census(BaseModel):
    employees: int
    spouses: int
    children: int
    seniors: int


class HospitalRef(BaseModel):
    id: int
    nameEn: str
    city: str
    tier: int


class PriceClass(BaseModel):
    rfqClassId: int
    name: str
    benefits: dict
    hospitals: list[HospitalRef]
    census: Census


class PriceRequest(BaseModel):
    rfqId: int
    sector: Optional[str] = None
    city: Optional[str] = None
    classes: list[PriceClass]


@app.post("/v1/price")
def price(req: PriceRequest):
    out = []
    for c in req.classes:
        # TODO: replace with model.predict(features(c))
        tier = sum(h.tier for h in c.hospitals) / max(len(c.hospitals), 1)
        base = 4000 * (1 + (3 - tier) * 0.28)
        out.append({
            "rfqClassId": c.rfqClassId,
            "rateEmployee": round(base, -1),
            "rateSpouse": round(base * 1.55, -1),
            "rateChild": round(base * 0.8, -1),
            "rateSenior": round(base * 3.4, -1),
        })
    return {"classes": out, "explanation": "Stub model: replace with the trained pricing model."}


# ------------------------------------------------------------------ /v1/summarize

@app.post("/v1/summarize")
def summarize(comparison: dict):
    # TODO: replace with the trained summariser. Input is the full comparison JSON.
    return {"source": "MODEL", "textAr": "• " + comparison.get("headlineAr", "")}


# ------------------------------------------------------------------ /v1/extract-quote

@app.post("/v1/extract-quote")
async def extract_quote(file: UploadFile = File(...)):
    # TODO: replace with the trained PDF extractor (classes, rates, benefits, hospitals).
    _ = await file.read()
    return {
        "classes": [
            {
                "networkName": "NW5",
                "rateEmployee": 3700, "rateSpouse": 5800, "rateChild": 2950, "rateSenior": None,
                "benefits": {"dentalLimit": 1500, "opticalLimit": 800},
                "hospitalNames": ["Kingdom Hospital", "Dallah Hospital"],
            }
        ],
        "exclusions": None,
    }
