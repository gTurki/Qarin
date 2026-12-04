# قارن — وحدة الذكاء الاصطناعي

تقرأ عروض التأمين الطبي (PDF) وتحوّلها إلى JSON موحّد، وتربط كلاسات العرض بكلاسات العميل، وتنبّه لو العرض مبني على بيانات قديمة.

## ترتيب المجلد
```
qarin/
├── qarin_ai.py        extract + match_classes + census_check + validate
├── run.txt            أوامر التشغيل خطوة بخطوة
├── schema/            القوالب (العقد المشترك بين أعضاء الفريق)
│   ├── offer.template.json            قالب العرض الفاضي
│   ├── offer.example.json             مثال معبّى (ميدغلف)
│   ├── company_request.template.json  قالب طلب الشركة الفاضي
│   └── company_request.example.json   مثال طلب الشركة (605 عضو، 4 فئات)
├── quotes/            عروض التأمين الأصلية PDF (ما تنرفع على GitHub)
└── output/            نتائج الاستخراج المحفوظة (للديمو بدون إنترنت)
    ├── QTN_-_Malath.offer.json
    ├── QTN_-_Med_GUlf.offer.json
    └── QTN_-_GIG.offer.json
```

## التشغيل
```bash
python -m venv venv
source venv/bin/activate
pip install anthropic pypdf
export ANTHROPIC_API_KEY="..."   # لا تكتب المفتاح داخل الكود
python qarin_ai.py quotes/<offer>.pdf schema/company_request.example.json
```

## Structured outputs
الاستخراج يستخدم structured outputs في Claude API (`output_config.format` مع JSON schema)، فالرد مضمون يطلع بالشكل الصحيح.
- الـschema (`OFFER_SCHEMA` في `qarin_ai.py`) = قائمة حقائق بشكل ثابت: `{key, class_id, value, page, text}`،
  لأن الـAPI ما يقبل مفاتيح متغيرة (c1, c2...) ولا حقول nullable كثيرة.
- `assemble()` يبني منها ملف العرض بنفس شكل القالب، و`validate()` يفحص الأرقام بالكود.
- الطريقة القديمة (JSON حر) موجودة احتياط: `USE_STRUCTURED = False`.

## ملاحظات
- المفتاح يُقرأ من متغير البيئة `ANTHROPIC_API_KEY` فقط، وما يُرفع على GitHub.
- عروض التأمين الأصلية ما تُرفع (ممنوعة في `.gitignore`) لأنها تحتوي بيانات عميل حقيقي. ترفع فقط بعد إخفاء اسم العميل والوسيط وموظفي شركات التأمين.
- في الديمو نعرض النتائج المحفوظة في `output/` عشان النموذج يشتغل بدون إنترنت. في المنصة، الاستخراج يشتغل حي عبر Claude API.
