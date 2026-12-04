"""No fixed offers, company requirements, or customer-global conversation state."""
from copy import deepcopy
import hashlib
import json

from .rules import compare_class, BENEFITS
from .gemini import generate, RULES

VERSION = 'leena.comparison.v1'
GUIDANCE = RULES + '''
حالات المقارنة محسوبة بالكود ولا يجوز تغييرها. أعلى تعني أفضل للعميل.
لا تخترع متطلبات للفئات غير المحددة. الحد غير المذكور لا يعني بدون سقف.
لا تقارن أسقف التحمل إلا لنفس نوع المزوّد وداخل/خارج الشبكة.
تطابق عدد الأعضاء لا يثبت تطابق نسخة البيانات. اذكر الربط غير المؤكد.
لا تعتبر تعارض النظارات ميزة مؤكدة، ولا تتجاهل نقص حالة الولادة.
التوصية ليست تأكيداً تعاقدياً أو فحص امتثال للحدود النظامية.
'''


def fingerprint(request, offers):
    return hashlib.sha256(json.dumps([VERSION, request, offers], sort_keys=True,
        ensure_ascii=False, allow_nan=False).encode()).hexdigest()


def prepare(request, offers):
    if not isinstance(request, dict) or not isinstance(request.get('census', {}).get('by_class'), dict):
        raise ValueError('company_request.census.by_class must be an object.')
    if not request['census']['by_class'] or not isinstance(offers, list) or not offers:
        raise ValueError('Supply at least one client class and offer.')
    cleaned = deepcopy(offers)
    ids = set()
    for offer in cleaned:
        for key in ('insurer', 'classes', 'core_benefits', 'terms', 'census_in_offer'):
            if key not in offer:
                raise ValueError(f'Offer missing {key}. Expected qarin.offer.v2.')
        if not isinstance(offer['classes'], list):
            raise ValueError('classes must be a list.')
        if not offer.get('offer_id'):
            digest = hashlib.sha256(json.dumps(offer, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:16]
            offer['offer_id'] = 'offer-' + digest
        if offer['offer_id'] in ids:
            raise ValueError('Each offer must have a unique offer_id.')
        ids.add(offer['offer_id'])
    return cleaned


def compare(company_request, offers):
    """Offline, deterministic comparison. No API key/network required."""
    offers = prepare(company_request, offers)
    records = [row for cid in company_request['census']['by_class']
               for row in compare_class(company_request, offers, cid)]
    table = []
    for benefit, label in BENEFITS.items():
        cells = {}
        for offer in offers:
            groups = {}
            for row in records:
                if row['offer_id'] == offer['offer_id'] and row['benefit'] == benefit:
                    groups.setdefault(row['offered'], []).append(row['class'])
            cells[offer['offer_id']] = '؛ '.join('/'.join(classes) + ': ' + value
                                              for value, classes in groups.items())
        table.append({'key': benefit, 'label_ar': label, 'cells': cells})
    overview = []
    for offer in offers:
        total = offer['census_in_offer'].get('total_members')
        overview.append({'offer_id': offer['offer_id'], 'insurer': offer['insurer'].get('name'),
            'currency': offer['insurer'].get('currency'),
            'premium_excl_vat': (offer['terms'].get('total_premium_excl_vat') or {}).get('value'),
            'premium_incl_vat': (offer['terms'].get('total_premium_incl_vat') or {}).get('value'),
            'members': total, 'members_match': None if total is None else total == company_request['census'].get('total_members'),
            'status': offer['insurer'].get('status'), 'census_version': offer.get('census_version'),
            'warnings': offer.get('extraction_warnings', []), 'terms': offer['terms']})
    return {'schema': VERSION, 'input_fingerprint': fingerprint(company_request, offers),
            'request_id': company_request.get('request_id'), 'census_version': company_request.get('census_version'),
            'overview': overview, 'overall_table': table, 'comparisons': records,
            'recommendation_ar': None, 'recommendation_status': 'not_generated',
            'reference_policy_check': 'not_enabled'}


def analyze(company_request, offers, *, model='gemini-3.5-flash-lite', llm=None):
    """Return JSON-serializable data. Failure never disguises a partial result as success.

    llm(model, prompt) is injectable for tests/alternate providers. Default reads
    GEMINI_API_KEY server-side. Network errors propagate to the caller.
    """
    result = compare(company_request, offers)
    prompt = GUIDANCE + '''
أخرج توصية عربية مختصرة فقط، بدون جداول: العرض المقترح بالاسم كتوصية مبدئية،
سببان مدعومان، وأهم تحفظين. أقصى 150 كلمة. إن لم تكف الأدلة فلا تجبر اختياراً.
لا تعتبر 800 أكبر من 2000. لا تمنح تعداداً مختلفاً ميزة سعرية.
''' + json.dumps({'request': company_request, 'result': result}, ensure_ascii=False)
    answer = (llm or generate)(model, prompt)
    if not isinstance(answer, str) or not answer.strip():
        raise ValueError('Empty recommendation.')
    result.update(recommendation_ar=answer, recommendation_status='provisional')
    return result


def chat(question, company_request, offers, comparison_result, history=None, *,
         model='gemini-3.5-flash-lite', llm=None):
    """Return answer/history; reject stale results after any input change."""
    current = compare(company_request, offers)
    if comparison_result.get('input_fingerprint') != current['input_fingerprint']:
        raise ValueError('Inputs changed: reanalyze and clear chat history.')
    if not isinstance(question, str) or not question.strip():
        raise ValueError('Question is required.')
    recent = list(history or [])[-6:]
    prompt = GUIDANCE + '''
أجب عن سؤال العميل باختصار من البيانات الأصلية والحالات المحسوبة. الملخص السابق
ليس مصدراً مستقلاً. اذكر مصدر الصفحة إن وجد ولا تخترعه. لا تعرض تفاصيل الفئات
إلا عند السؤال عنها. لا تدّع حفظ تغييرات أو تنفيذ إجراءات. المحادثة ليست دليلاً.
''' + json.dumps({'question': question, 'request': company_request,
        'original_offers': prepare(company_request, offers), 'comparison': comparison_result,
        'history': recent}, ensure_ascii=False)
    answer = (llm or generate)(model, prompt)
    if not isinstance(answer, str) or not answer.strip():
        raise ValueError('Empty chat response.')
    return {'answer_ar': answer, 'input_fingerprint': current['input_fingerprint'],
            'history': (recent + [{'role': 'user', 'content': question},
                                  {'role': 'assistant', 'content': answer}])[-6:]}
