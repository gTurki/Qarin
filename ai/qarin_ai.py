"""
قارن - وحدة الذكاء الاصطناعي (جزء جنى)
  extract(pdf)            -> offer.json   (structured outputs: output_config.format)
  match_classes(offer, request)
  census_check(offer, request)

التشغيل:
  pip install anthropic pypdf
  export ANTHROPIC_API_KEY=...
  python qarin_ai.py quotes/QTN_-_Med_GUlf.pdf schema/company_request.example.json
"""
import base64
import io
import json
import re
import sys
from pathlib import Path

import anthropic
from pypdf import PdfReader, PdfWriter

MODEL = "claude-sonnet-5-5"
HERE = Path(__file__).parent
TEMPLATE = json.loads((HERE / "schema" / "offer.template.json").read_text(encoding="utf-8"))
EXAMPLE = json.loads((HERE / "schema" / "offer.example.json").read_text(encoding="utf-8"))

# افتراضيًا نرسل الملف كامل (زي ما ترفعه شركة التأمين)، فأرقام الصفحات تطلع نفس الأصلية.
# لو الملف أكبر من حد الـAPI، خليها True عشان يشيل صفحات قوائم المستشفيات.
TRIM_PAGES = False
SKIP_PAGE_MARKERS = ["Network of Providers", "Assigned providers in the Kingdom"]


# ---------------------------------------------------------------- 1. extract
def select_pages(pdf_path: str) -> bytes:
    """يرجع PDF جديد فيه الصفحات المهمة بس، ويطبع أرقامها."""
    reader = PdfReader(pdf_path)
    if not TRIM_PAGES:
        kept = list(range(1, len(reader.pages) + 1))
        print(f"الملف كامل: {len(kept)} صفحة")
        return Path(pdf_path).read_bytes(), kept
    writer = PdfWriter()
    kept = []
    for i, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        if any(m in text for m in SKIP_PAGE_MARKERS):
            continue
        writer.add_page(page)
        kept.append(i)
    print(f"صفحات مرسلة: {kept}")
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue(), kept


PROMPT = """أنت تستخرج بيانات عرض تأمين طبي جماعي (السعودية) إلى JSON.

القواعد:
1. رجّع JSON واحد فقط، بنفس مفاتيح القالب بالضبط. لا تضيف ولا تحذف مفاتيح.
2. أي معلومة غير مذكورة صراحة في العرض = null. لا تخمّن ولا تحسب.
3. "غير مغطى" فقط إذا العرض قالها صراحة.
4. كل قيمة معها source.page = رقم الصفحة في الملف.
   والمنافع الأساسية الست بس معها source.text = النص الأصلي القصير منسوخ حرفيًا. الباقي text = null.
   أرقام الصفحات المرسلة بالترتيب: {pages}
5. فئات الأعضاء: اكتب الاسم كما في العرض (raw) والتصنيف الموحد (std):
   employee / spouse / child / senior / other.
6. مفاتيح الفئات: c1 = أعلى فئة، c2 اللي بعدها... لكل فئات العرض.
   مهم: كل منفعة في core_benefits (dental, optical, maternity, deductible, room) لازم يكون فيها
   مفتاح لكل فئة من c1 إلى آخر فئة، حتى لو القيمة نفسها في كل الفئات.
   المثال فيه فئات ناقصة للاختصار بس، لا تقلّده في عدد الفئات.
   ونفس الشي في rates_per_person: مفتاح لكل فئة.
6b. مفاتيح الأسعار داخل كل فئة في rates_per_person = بالضبط:
   employee / spouse / child / child_over_18 / senior / other (حتى لو المثال أو العرض يستخدم أسماء ثانية).
   child = سعر الأطفال (أو أقل من 18 لو العرض يفرّق)، child_over_18 = سعر الأطفال فوق 18 لو موجود، وإلا null. لو العرض يدمج نوعين، استخدم الأقرب واكتب ملاحظة في extraction_warnings.
7. اترك core_benefits.network و classes[].mapped_client_class = null (تنعبى بعدين).
8. أي تعارض أو رقم غير واضح أو نقص: اكتبه في extraction_warnings وفي flag.

القالب الفاضي:
{template}

مثال معبّى من عرض آخر (للشكل فقط، لا تنسخ قيمه):
{example}
"""


def extract_freeform(pdf_path: str) -> dict:
    """الطريقة القديمة: JSON حر + regex. احتياط لو structured outputs ما اشتغلت."""
    pdf_bytes, kept = select_pages(pdf_path)
    client = anthropic.Anthropic()
    msg = client.messages.create(
        model=MODEL,
        max_tokens=16000,
        messages=[{
            "role": "user",
            "content": [
                {"type": "document",
                 "source": {"type": "base64", "media_type": "application/pdf",
                            "data": base64.standard_b64encode(pdf_bytes).decode()}},
                {"type": "text",
                 "text": PROMPT.format(pages=kept,
                                       template=json.dumps(TEMPLATE, ensure_ascii=False),
                                       example=json.dumps(EXAMPLE, ensure_ascii=False))},
            ],
        }],
    )
    text = "".join(b.text for b in msg.content if b.type == "text")
    offer = json.loads(re.search(r"\{.*\}", text, re.S).group(0))
    problems = validate(offer)
    if problems:
        offer.setdefault("extraction_warnings", []).extend(problems)
    return offer


# ======================================================= 1b. structured outputs
# الـAPI يجبر الرد يطلع بشكل الـschema (output_config.format).
# حدود الـAPI: ما يقبل مفاتيح متغيرة (c1, c2...) ولا nullable كثير.
# فالحل: الموديل يرجّع "قائمة حقائق" بشكل ثابت، والكود يبنيها بشكل القالب.
USE_STRUCTURED = True

# (المفتاح, النوع, لكل فئة؟)   النوع: n رقم / s نص / b نعم-لا / ln قائمة أرقام
_OTHER = ["annual_limit", "dialysis", "kidney_transplant", "psychiatric", "hearing_aids",
          "heart_valve", "organ_donor", "alzheimer", "autism", "disability",
          "obesity_surgery", "circumcision", "repatriation", "contraception",
          "treatment_complications", "companion_daily_limit"]
FIELDS = [
    ("insurer.quote_ref", "s", False), ("insurer.quote_date", "s", False),
    ("insurer.currency", "s", False), ("insurer.commission_included_pct", "n", False),
    ("terms.area_of_cover.value", "s", False), ("terms.area_of_cover.emergency_abroad", "b", False),
    ("terms.payment_terms.installments_pct", "ln", False),
    ("terms.payment_terms.installment_months", "ln", False),
    ("terms.payment_terms.condition", "s", False),
    ("terms.cash_claim_submission_days.value", "n", False),
    ("terms.total_premium_excl_vat.value", "n", False),
    ("terms.total_premium_incl_vat.value", "n", False),
    ("census_in_offer.total_members", "n", False),
    ("census_in_offer.by_class", "n", True),
    ("rates_per_person.class_totals", "n", True),
] + [(f"rates_per_person.{k}", "n", True)
     for k in ["employee", "spouse", "child", "child_over_18", "senior", "other"]] + [
    (f"core_benefits.dental.{k}", "n", True)
    for k in ["basic_limit", "basic_copay_pct", "rct_limit", "rct_copay_pct", "rct_copay_cap"]] + [
    ("core_benefits.optical.limit", "n", True), ("core_benefits.optical.max_age", "n", True),
    ("core_benefits.optical.copay_pct", "n", True), ("core_benefits.optical.copay_cap", "n", True),
    ("core_benefits.optical.conflict", "s", True),
    ("core_benefits.maternity.status", "s", True), ("core_benefits.maternity.limit", "n", True),
    ("core_benefits.maternity.flag", "s", True),
] + [(f"core_benefits.deductible.{k}", "n", True)
     for k in ["outpatient.pct", "outpatient.cap_hospital_outside_ln", "outpatient.cap_other_outside_ln",
               "outpatient.cap_inside_ln", "medication_generic.pct", "medication_generic.cap",
               "medication_brand.pct", "medication_brand.cap", "inpatient.pct"]] + [
    ("core_benefits.room.type", "s", True), ("core_benefits.room.daily_limit", "n", True),
] + [(f"other_benefits.{b}.value", "n", False) for b in _OTHER] + [
    ("other_benefits.contraception.flag", "s", False),
    ("other_benefits.treatment_complications.flag", "s", False),
]
FIELD_INFO = {k: (t, pc) for k, t, pc in FIELDS}
CORE = ["dental", "optical", "maternity", "deductible", "room"]
RATE_KEYS = ["employee", "spouse", "child", "child_over_18", "senior", "other"]


def _obj(props: dict) -> dict:
    """كل المفاتيح required و additionalProperties=false (شرط الـAPI)."""
    return {"type": "object", "properties": props,
            "required": list(props), "additionalProperties": False}


S, I = {"type": "string"}, {"type": "integer"}
OFFER_SCHEMA = _obj({
    "insurer_name": S,
    "status": {"type": "string", "enum": ["initial", "revised", "indicative", "final", "unknown"]},
    "classes": {"type": "array", "items": _obj({"class_id": S, "raw_name": S, "network_raw": S})},
    "member_categories": {"type": "array", "items": _obj({
        "raw": S, "std": {"type": "string",
                          "enum": ["employee", "spouse", "child", "senior", "other"]}})},
    "facts": {"type": "array", "items": _obj({
        "key": {"type": "string", "enum": [k for k, _, _ in FIELDS]},
        "class_id": S, "value": S, "page": I, "text": S})},
    "extras_not_compared": {"type": "array", "items": _obj({"name": S, "note": S, "page": I})},
    "extraction_warnings": {"type": "array", "items": S},
})

STRUCT_PROMPT = """أنت تستخرج بيانات عرض تأمين طبي جماعي (السعودية). الرد يطلع بشكل الـschema المحدد.

القواعد:
1. classes: كل فئات العرض بالترتيب. class_id = c1 لأعلى فئة، c2 اللي بعدها...
2. facts: حقيقة وحدة لكل قيمة مذكورة في العرض.
   - key من القائمة المسموحة بس.
   - census_in_offer.by_class = إجمالي أعضاء الفئة (رقم واحد = مجموع كل أنواع الأعضاء فيها).
   - class_id: للمفاتيح اللي لكل فئة (census_in_offer.by_class, rates_per_person.*, core_benefits.*) = c1/c2...
     ولازم تكتب الحقيقة لكل فئة على حدة، حتى لو القيمة نفسها في كل الفئات. وللباقي class_id = "".
   - value: القيمة كنص. الأرقام بدون فواصل ولا عملة (15000 مو SAR 15,000). النسبة بدون % (20).
     "لا شيء/Nil" = 0. القوائم مفصولة بفاصلة (50,30,20). نعم/لا = true/false.
   - page: رقم الصفحة في الملف (ترتيب الصفحة في الـPDF). أرقام الصفحات المرسلة: {pages}
   - text: للمنافع الأساسية (core_benefits.*) انسخ النص الأصلي القصير حرفيًا. للباقي "".
3. أي معلومة غير مذكورة صراحة: لا تكتب لها حقيقة أبدًا (تصير null = يحتاج تأكيد). لا تخمّن ولا تحسب.
4. "غير مغطى" فقط إذا العرض قالها صراحة (maternity.status = not_covered).
   maternity.status: covered_up_to_limit / covered_full / not_covered.
   room.type: suite / private / semi_private / shared.  terms.area_of_cover.value: ksa / worldwide.
5. مفاتيح الأسعار: employee / spouse / child / child_over_18 / senior / other.
   child_over_18 بس لو العرض يفرّق. لو العرض يدمج نوعين، استخدم الأقرب واكتب ملاحظة في extraction_warnings.
   senior: لو فيه أكثر من سعر للكبار، حط الأول واكتب الباقي في extraction_warnings.
6. member_categories: الاسم كما في العرض (raw) والتصنيف الموحد (std).
7. أي تعارض أو رقم غير واضح أو نقص: اكتبه في extraction_warnings، وللبنود اللي لها flag/conflict اكتبه فيها.
8. extras_not_compared: منافع إضافية مهمة مو في القائمة.
9. status: indicative لو مكتوب INDICATIVE/تقديري، initial لو مبدئي، unknown لو ما ذُكر.
10. insurer.quote_date بصيغة YYYY-MM-DD.
11. room.daily_limit = الحد اليومي داخل الشبكة فقط. لو داخل الشبكة "مغطى" بدون مبلغ، لا تكتب daily_limit،
    واكتب حد خارج الشبكة في extraction_warnings.
12. اكتب extraction_warnings و flag و conflict و note بالعربي.
13. خصوصية: لا تكتب أبدًا اسم الشركة العميلة ولا اسم الوسيط ولا أسماء أشخاص أو أرقام تواصل.
"""


def _set(d: dict, path: list, value):
    for k in path[:-1]:
        d = d.setdefault(k, {})
    d[path[-1]] = value


def _coerce(raw: str, typ: str, warns: list, key: str):
    raw = (raw or "").strip()
    if raw == "" or raw.lower().replace("_", " ") in ("null", "n/a", "na", "no cap", "without cap", "بدون سقف"):
        return None
    if typ == "s":
        return raw
    if typ == "b":
        return raw.lower() in ("true", "yes", "1", "نعم")
    if raw.lower() in ("nil", "none", "لا شيء", "لايوجد", "لا يوجد"):
        return [0] if typ == "ln" else 0
    clean = lambda x: re.sub(r"[^\d.\-]", "", x)
    try:
        if typ == "ln":
            return [float(clean(x)) if "." in clean(x) else int(clean(x)) for x in raw.split(",")]
        num = float(clean(raw))
        return int(num) if num.is_integer() else num
    except ValueError:
        warns.append(f"{key}: قيمة مو رقم '{raw}'، انحطت null")
        return None


def _source_path(key: str, cls: str) -> list:
    """وين ينحط source لهالمفتاح (أقرب كائن فيه source)."""
    p = key.split(".")
    if p[0] == "core_benefits":
        return ["core_benefits", p[1], cls, "source"]
    if p[0] in ("terms", "other_benefits"):
        return p[:2] + ["source"]
    return [p[0], "source"]


def assemble(res: dict) -> dict:
    """يحوّل رد الـstructured output لشكل القالب (نفس شكل الملفات السابقة)."""
    warns = list(res.get("extraction_warnings") or [])
    cls_ids = [c["class_id"] for c in res["classes"]]
    o = {"_schema": TEMPLATE.get("_schema"), "_rules": TEMPLATE.get("_rules"),
         "offer_id": None, "census_version": None}
    # الهيكل: كل المفاتيح null أول (null = يحتاج تأكيد)
    for key, typ, per_class in FIELDS:
        for c in (cls_ids if per_class else [None]):
            p = key.split(".")
            if per_class:
                if p[0] == "core_benefits":
                    p = p[:2] + [c] + p[2:]
                elif p[-1] in ("by_class", "class_totals"):
                    p = p + [c]
                else:                                   # rates_per_person.<rate>
                    p = [p[0], c, p[1]]
            _set(o, p, None)
            _set(o, _source_path(key, c), {"page": None, "text": None})
    for c in cls_ids:
        o["core_benefits"]["optical"][c]["source"] = []
        o.setdefault("core_benefits", {}).setdefault("network", {})[c] = {
            "network_raw": None, "providers_source": None, "provider_ids": [],
            "provider_count": None, "requested_hospitals": [],
            "match_summary": {"covered": None, "requested": None}}
    o["insurer"]["name"] = res.get("insurer_name") or None
    o["insurer"]["status"] = None if res.get("status") == "unknown" else res.get("status")
    o["member_categories"] = res["member_categories"]
    o["classes"] = [{**c, "network_raw": c["network_raw"] or None, "mapped_client_class": None,
                     "mapping_by": None, "mapping_confirmed": None, "mapping_reason": None}
                    for c in res["classes"]]
    # الحقائق
    for f in res["facts"]:
        key, c = f["key"], f["class_id"] or None
        typ, per_class = FIELD_INFO[key]
        if per_class and c not in cls_ids:
            warns.append(f"{key}: فئة غير معروفة '{f['class_id']}'، انتجاهلت")
            continue
        val = _coerce(f["value"], typ, warns, key)
        p = key.split(".")
        if per_class:
            if p[0] == "core_benefits":
                p = p[:2] + [c] + p[2:]
            elif p[-1] in ("by_class", "class_totals"):
                p = p + [c]
            else:
                p = [p[0], c, p[1]]
        _set(o, p, val)
        src = _source_path(key, c)
        node = o
        for k in src[:-1]:
            node = node[k]
        text = f["text"] or None if key.startswith("core_benefits") else None
        if isinstance(node["source"], list):                       # optical: أكثر من مصدر
            if not any(s["page"] == f["page"] for s in node["source"]):
                node["source"].append({"page": f["page"] or None, "text": text})
        elif node["source"]["page"] is None:
            node["source"] = {"page": f["page"] or None, "text": text}
    o["extras_not_compared"] = [{"name": e["name"], "note": e["note"],
                                 "source": {"page": e["page"] or None}}
                                for e in res.get("extras_not_compared") or []]
    o["extraction_warnings"] = list(dict.fromkeys(warns))   # بدون تكرار
    return o


def extract_structured(pdf_path: str) -> dict:
    pdf_bytes, kept = select_pages(pdf_path)
    client = anthropic.Anthropic()
    # stream لأن الرد طويل (الـSDK يرفض الطلبات الطويلة بدون stream)
    with client.messages.stream(
        model=MODEL,
        max_tokens=32000,
        messages=[{
            "role": "user",
            "content": [
                {"type": "document",
                 "source": {"type": "base64", "media_type": "application/pdf",
                            "data": base64.standard_b64encode(pdf_bytes).decode()}},
                {"type": "text", "text": STRUCT_PROMPT.format(pages=kept)},
            ],
        }],
        extra_body={"output_config": {"format": {"type": "json_schema", "schema": OFFER_SCHEMA}}},
    ) as stream:
        msg = stream.get_final_message()
    if msg.stop_reason == "max_tokens":
        raise RuntimeError("الرد انقطع (max_tokens). كبّري max_tokens وأعيدي التشغيل")
    if msg.stop_reason == "refusal":
        raise RuntimeError("الموديل رفض الطلب")
    text = "".join(b.text for b in msg.content if b.type == "text")
    offer = assemble(json.loads(text))
    offer["extraction_warnings"].extend(validate(offer))
    return offer


def extract(pdf_path: str) -> dict:
    return extract_structured(pdf_path) if USE_STRUCTURED else extract_freeform(pdf_path)


def validate(offer: dict) -> list:
    """فحوصات بالكود، بدون AI."""
    problems = []
    for key in TEMPLATE:
        if not key.startswith("_") and key not in offer:
            problems.append(f"مفتاح ناقص: {key}")
    # كل منفعة أساسية فيها كل الفئات؟
    class_ids = [c.get("class_id") for c in offer.get("classes") or []]
    for b in ["dental", "optical", "maternity", "deductible", "room"]:
        got = (offer.get("core_benefits") or {}).get(b) or {}
        missing = [c for c in class_ids if c not in got]
        if missing:
            problems.append(f"{b}: فئات ناقصة {missing}")
    # مجموع أعضاء الفئات = الإجمالي؟
    c = offer.get("census_in_offer") or {}
    by_class, total = c.get("by_class") or {}, c.get("total_members")
    if by_class and total and sum(v or 0 for v in by_class.values()) != total:
        problems.append(f"مجموع أعضاء الفئات {sum(by_class.values())} ≠ الإجمالي {total}")
    if by_class and total is None:
        problems.append("census: إجمالي الأعضاء غير موجود، يحتاج تأكيد")
    # فحص منطقي: متوسط القسط للعضو في كل فئة لازم يكون بين أقل وأعلى سعر في نفس الفئة.
    # يكشف لو الموديل قرأ عدد الأعضاء أو الأسعار غلط (مثلًا دمج أرقام الجدول).
    rates = offer.get("rates_per_person") or {}
    for cid in class_ids:
        n, tot = by_class.get(cid), (rates.get("class_totals") or {}).get(cid)
        vals = [v for v in (rates.get(cid) or {}).values() if isinstance(v, (int, float)) and v > 0]
        if n and tot and vals:
            avg = tot / n
            if not (min(vals) * 0.99 <= avg <= max(vals) * 1.01):
                problems.append(f"{cid}: متوسط القسط {avg:,.0f} خارج نطاق الأسعار "
                                f"({min(vals):,}–{max(vals):,}). عدد الأعضاء أو الأسعار غالبًا مقروءة غلط")
    # مجموع أقساط الفئات = الإجمالي؟
    totals = (offer.get("rates_per_person") or {}).get("class_totals") or {}
    grand = ((offer.get("terms") or {}).get("total_premium_excl_vat") or {}).get("value")
    if totals and grand and abs(sum(v or 0 for v in totals.values()) - grand) > 1:
        problems.append(f"مجموع أقساط الفئات ≠ الإجمالي {grand}")
    return problems


# ---------------------------------------------------------- 2. match_classes
def match_classes(offer: dict, request: dict) -> dict:
    """يربط كلاسات العرض بكلاسات العميل. بالعدد أول، والباقي بالترتيب."""
    client_counts = {k: sum(v.values()) if isinstance(v, dict) else v
                     for k, v in request["census"]["by_class"].items()}
    offer_counts = offer["census_in_offer"]["by_class"]
    used = set()
    for cls in offer["classes"]:
        n = offer_counts.get(cls["class_id"])
        hits = [k for k, m in client_counts.items() if m == n and k not in used]
        if len(hits) == 1:
            cls.update(mapped_client_class=hits[0], mapping_by="count",
                       mapping_reason=f"نفس عدد الأعضاء ({n})")
            used.add(hits[0])
    # الباقي: بالترتيب (أعلى فئة مع أعلى فئة). TODO: AI بالمنافع لو احتجنا.
    free = [k for k in client_counts if k not in used]
    for cls in offer["classes"]:
        if not cls.get("mapped_client_class") and free:
            cls.update(mapped_client_class=free.pop(0), mapping_by="order",
                       mapping_reason="العدد ما تطابق، الربط بالترتيب. يحتاج مراجعة")
    return offer


# ----------------------------------------------------------- 3. census_check
def census_check(offer: dict, request: dict) -> dict:
    """هل العرض مبني على آخر نسخة من بيانات الشركة؟"""
    req_total = request["census"]["total_members"]
    off_total = offer["census_in_offer"]["total_members"]
    if off_total is None:
        return {"stale": None, "offer_version": offer.get("census_version"),
                "latest_version": request["census_version"],
                "offer_members": None, "latest_members": req_total,
                "message": "عدد الأعضاء في العرض غير واضح، يحتاج تأكيد"}
    stale = (offer.get("census_version") != request["census_version"]
             or off_total != req_total)
    return {"stale": stale,
            "offer_version": offer.get("census_version"),
            "latest_version": request["census_version"],
            "offer_members": off_total, "latest_members": req_total,
            "message": (f"مبني على بيانات قديمة: {off_total} عضو، وآخر نسخة {req_total}"
                        if stale else "مبني على آخر نسخة")}


# --------------------------------------------------------------------- main
if __name__ == "__main__":
    pdf, req_path = sys.argv[1], sys.argv[2]
    request = json.loads(Path(req_path).read_text(encoding="utf-8"))
    offer = extract(pdf)
    offer["census_version"] = request["census_version"]  # الـbackend يحطه فعليًا
    offer = match_classes(offer, request)
    offer["census_check"] = census_check(offer, request)
    (HERE / "output").mkdir(exist_ok=True)
    out = HERE / "output" / (Path(pdf).stem + ".offer.json")
    out.write_text(json.dumps(offer, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"انحفظ: {out}")
    print(offer["census_check"]["message"])
    for w in offer.get("extraction_warnings", []):
        print("⚠️", w)
