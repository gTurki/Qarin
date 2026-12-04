import Link from "next/link";
import { AlertTriangle, Building2, ClipboardList, Hospital, Landmark, Lock, Scale, Send, Users } from "lucide-react";
import { Logo } from "@/components/Logo";

const steps = [
  { icon: ClipboardList, title: "الشركة تبني طلبها مرة وحدة", body: "تختار المستشفيات من قائمة موحّدة، وتحدد حد الأسنان والنظارات ونوع الغرفة ونسبة التحمل، وتضيف أعداد الموظفين." },
  { icon: Send, title: "طلب واحد لكل الشركات", body: "المنصة ترسل نفس الطلب بالضبط لكل شركات التأمين المشاركة." },
  { icon: Hospital, title: "التسعير على المستشفيات نفسها", body: "مو على اسم الشبكة. ‎“Net 1”‎ عند شركة = ‎“NW5”‎ عند الثانية، لكن قائمة المستشفيات وحدة عند الكل." },
  { icon: AlertTriangle, title: "مقارنة تبرز أي فرق", body: "العروض جنب بعض، وأي مستشفى ناقص أو حد أقل أو استثناء يظهر باللون الأحمر قبل التعاقد." },
];

const value = [
  { icon: Building2, who: "الشركة (العميل)", what: "طلب واحد بدل عشرة، ومقارنة عادلة، وما فيه مفاجآت بعد التعاقد." },
  { icon: Users, who: "الموظفين", what: "يحصلون على المستشفيات والمنافع اللي تعاقدت عليها شركتهم فعلاً." },
  { icon: Scale, who: "شركات التأمين", what: "طلبات واضحة ومكتملة من البداية، ووقت أقل في التوضيح، ورؤية لمستوى المنافع في السوق." },
  { icon: Landmark, who: "هيئة التأمين", what: "شكاوى أقل، وشفافية أعلى، وبيانات عن السوق تساعد في الرقابة." },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <section className="bg-ink text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5">
          <Logo light />
          <div className="flex gap-2">
            <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-semibold hover:bg-white/10">تسجيل الدخول</Link>
            <Link href="/register" className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold hover:bg-brand-dark">سجّل شركتك</Link>
          </div>
        </div>
        <div className="mx-auto grid max-w-7xl gap-10 px-4 pb-20 pt-10 md:grid-cols-2 md:items-center">
          <div>
            <div className="mb-4 inline-block rounded-full bg-white/10 px-3 py-1 text-xs">مسار الذكاء الاصطناعي والبيانات · برمجان هيئة التأمين 2026</div>
            <h1 className="text-4xl font-bold leading-tight md:text-5xl">
              قارِن عروض التأمين الصحي
              <br />
              <span className="text-amber">على أساس واحد عادل</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/80">
              الشركة تحدد المنافع والمستشفيات اللي تبيها مرة وحدة، وكل شركات التأمين تسعّر على نفس الطلب بالضبط. فتصير المقارنة عادلة، وما فيه مفاجآت بعد التعاقد.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="rounded-xl bg-amber px-6 py-3 font-bold text-ink hover:brightness-95">جرّب العرض التوضيحي</Link>
              <Link href="#how" className="rounded-xl border border-white/30 px-6 py-3 font-semibold hover:bg-white/10">كيف تشتغل؟</Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white/5 p-6">
              <div className="text-sm text-white/70">العرض (أ)</div>
              <div className="mt-2 text-sm">إجمالي 2.0 مليون · 600 عضو</div>
              <div className="mt-4 text-4xl font-bold">3,333</div>
              <div className="text-sm text-white/60">ريال للعضو</div>
            </div>
            <div className="rounded-2xl bg-white p-6 text-ink">
              <div className="text-sm text-slate-500">العرض (ب)</div>
              <div className="mt-2 text-sm">إجمالي 2.4 مليون · 750 عضو</div>
              <div className="mt-4 text-4xl font-bold text-amber">3,200</div>
              <div className="text-sm text-slate-500">ريال للعضو</div>
            </div>
            <div className="col-span-2 rounded-2xl border border-red-300/40 bg-red-500/10 p-4 text-sm">
              <AlertTriangle className="mb-1 inline text-red-300" size={16} /> العرض (أ) أرخص بالإجمالي، لكن (ب) أقل تكلفة للعضو. والأرخص قد يكون ناقصه مستشفى تبيه. قارِن يكشف الفرق قبل التعاقد.
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-center text-3xl font-bold text-ink">كيف تشتغل المنصة</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-4">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <div key={title} className="relative rounded-2xl border border-slate-200 bg-white p-6">
              <span className="absolute -top-3 left-4 grid h-7 w-7 place-items-center rounded-full bg-amber text-sm font-bold text-ink">{i + 1}</span>
              <span className="grid h-12 w-12 place-items-center rounded-full bg-brand text-white"><Icon size={22} /></span>
              <h3 className="mt-4 font-bold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-mint">
        <div className="mx-auto max-w-7xl px-4 py-16">
          <h2 className="text-center text-3xl font-bold text-ink">القيمة لكل طرف</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-4">
            {value.map(({ icon: Icon, who, what }) => (
              <div key={who} className="rounded-2xl bg-white p-6">
                <Icon className="text-brand" />
                <h3 className="mt-3 font-bold text-ink">{who}</h3>
                <p className="mt-2 text-sm text-slate-600">{what}</p>
              </div>
            ))}
          </div>
          <div className="mx-auto mt-10 flex max-w-3xl items-start gap-3 rounded-2xl bg-ink p-6 text-white">
            <Lock className="mt-1 shrink-0 text-amber" />
            <div>
              <div className="font-bold">منافسة عادلة: المنافع مكشوفة، والأسعار سرية</div>
              <p className="mt-1 text-sm text-white/75">كل شركة تأمين تشوف مستوى المنافع في السوق، لكن ما تشوف أسعار منافسيها. العميل وحده يشوف كل الأسعار لطلبه هو.</p>
            </div>
          </div>
        </div>
      </section>

      <footer className="py-6 text-center text-xs text-slate-400">قارِن · نموذج أولي لبرمجان هيئة التأمين 2026</footer>
    </div>
  );
}
