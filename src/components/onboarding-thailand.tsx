import { useMemo, useState } from "react";
import {
  UserSearch, Fingerprint, ShieldCheck, ClipboardCheck, Gauge, Landmark, FolderUp, CheckCircle2,
  ChevronLeft, ChevronRight, Sparkles, Info, AlertTriangle, Send, Loader2,
} from "lucide-react";
import {
  DocumentSlots, FaceLivenessCapture, missingRequiredDocs,
  type DocMap, type DocSlot, type FaceCaptureResult,
} from "@/components/onboarding-capture";
import {
  isValidThaiId, isValidLaserCode, isValidThaiMobile, suitabilityLevel, SUITABILITY_LABELS, thaiInvestorType,
} from "@/lib/thai-kyc";
import { availableInvestors } from "@/lib/customer-auth";

/**
 * Thailand investor onboarding — modelled on SEC Thailand & AMLO requirements:
 *  - Identity: Thai ID card + laser code checked against DOPA, or NDID e-KYC (IAL 2.3) via the client's bank
 *  - KYC/CDD under the AMLA B.E. 2542 (occupation, income, source of funds, PEP, HR-03 / UN sanctions lists)
 *  - SEC investor type (Retail / HNW / UHNW) and suitability test → risk level 1–5
 *  - FATCA / CRS self-certification, PDPA consent
 *  - ATS direct debit / PromptPay funding; SSF / RMF / Thai ESG tax-saving accounts
 * All verification calls are simulated for this demo.
 */

type StepId = "client" | "identity" | "cdd" | "type" | "suitability" | "bank" | "documents" | "review";
const STEPS: { id: StepId; title: string; short: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "client", title: "Select Client / Prospect", short: "Client", icon: UserSearch },
  { id: "identity", title: "Identity Verification (DOPA / NDID)", short: "Identity", icon: Fingerprint },
  { id: "cdd", title: "KYC / CDD & AMLO Screening", short: "KYC/CDD", icon: ShieldCheck },
  { id: "type", title: "SEC Investor Type", short: "Investor type", icon: ClipboardCheck },
  { id: "suitability", title: "Suitability Test & Allocation", short: "Suitability", icon: Gauge },
  { id: "bank", title: "Bank, ATS & Tax-Saving Accounts", short: "Bank", icon: Landmark },
  { id: "documents", title: "Documents & Face Verification", short: "Documents", icon: FolderUp },
  { id: "review", title: "Review & Declarations", short: "Review", icon: CheckCircle2 },
];

type Form = {
  mode: "" | "existing" | "new";
  prospectId: string;
  fullNameEn: string; fullNameTh: string;
  nationality: "Thai" | "Foreigner";
  idNumber: string; laserCode: string; passport: string; workPermit: string;
  dob: string; mobile: string; email: string; address: string; province: string;
  idMethod: "" | "dopa" | "ndid";
  ndidBank: string; ndidSent: boolean; verified: boolean;
  occupation: string; incomeBand: string; sourceOfFunds: string; purpose: string;
  pep: "" | "no" | "domestic" | "foreign"; pepDetails: string;
  usPerson: boolean; taxResidencies: { country: string; tin: string }[]; screened: boolean;
  netAssets: string; annualIncome: string; complexAck: boolean;
  answers: Record<number, number>; derivativesKnowledge: boolean;
  bankName: string; accountLast4: string; payMode: "" | "ats" | "promptpay" | "transfer";
  ssf: boolean; rmf: boolean; thaiEsg: boolean;
  docs: DocMap; face: FaceCaptureResult | null;
  declarations: Record<string, boolean>;
};

const PROVINCES = ["Bangkok", "Nonthaburi", "Samut Prakan", "Chiang Mai", "Phuket", "Chon Buri", "Khon Kaen", "Songkhla", "Nakhon Ratchasima", "Surat Thani"];
const NDID_BANKS = ["Kasikornbank (K PLUS)", "Siam Commercial Bank (SCB EASY)", "Bangkok Bank (Bualuang mBanking)", "Krungthai (Krungthai NEXT)", "Krungsri (KMA)", "ttb touch"];
const BANKS = ["Kasikornbank", "Siam Commercial Bank", "Bangkok Bank", "Krung Thai Bank", "Krungsri", "TMBThanachart (ttb)", "Kiatnakin Phatra", "UOB Thailand", "CIMB Thai", "Government Savings Bank"];
const OCCUPATIONS = ["Business owner", "Company employee", "Government officer / state enterprise", "Doctor / professional", "Freelance", "Retired", "Student", "Politician / senior public official", "Money changer / remittance", "Gold / jewellery trader"];
const HIGH_RISK_OCC = ["Politician / senior public official", "Money changer / remittance", "Gold / jewellery trader"];
const INCOME = ["< ฿15,000 / month", "฿15,000–50,000 / month", "฿50,001–100,000 / month", "฿100,001–500,000 / month", "> ฿500,000 / month"];

// SEC Thailand standard suitability questionnaire (abridged). Each choice scores 1–4.
const QUESTIONS: { q: string; options: string[] }[] = [
  { q: "Your age", options: ["Over 60", "45–60", "35–44", "Under 35"] },
  { q: "Share of monthly income you can save or invest", options: ["Under 10%", "10–25%", "25–50%", "Over 50%"] },
  { q: "Your financial status", options: ["Assets less than debts", "Assets equal to debts", "Assets exceed debts", "Confident of financial security"] },
  { q: "Investments you have experience with", options: ["Deposits only", "Deposits & government bonds", "Bonds & bond funds", "Shares, equity funds or derivatives"] },
  { q: "Expected investment horizon", options: ["Under 1 year", "1–3 years", "3–5 years", "Over 5 years"] },
  { q: "Your investment goal", options: ["Preserve capital, low return", "Steady return, some loss acceptable", "Higher return, more risk", "Highest return, large losses acceptable"] },
  { q: "Which 2-year outcome would you choose?", options: ["+2.5% best / 0% worst", "+7% best / −1% worst", "+15% best / −5% worst", "+25% best / −15% worst"] },
  { q: "If your investment lost 15%, you would", options: ["Sell everything", "Sell some", "Hold", "Buy more"] },
  { q: "Largest loss you can accept", options: ["Up to 5%", "5–10%", "10–20%", "Over 20%"] },
  { q: "If the fund paid out of foreign markets with FX risk, you would", options: ["Avoid it", "Only if fully hedged", "Accept partial hedging", "Accept unhedged exposure"] },
];

const ALLOCATION: Record<1 | 2 | 3 | 4 | 5, { deposits: number; bonds: number; equity: number; alternates: number }> = {
  1: { deposits: 60, bonds: 40, equity: 0, alternates: 0 },
  2: { deposits: 20, bonds: 60, equity: 20, alternates: 0 },
  3: { deposits: 10, bonds: 50, equity: 35, alternates: 5 },
  4: { deposits: 5, bonds: 35, equity: 50, alternates: 10 },
  5: { deposits: 5, bonds: 15, equity: 65, alternates: 15 },
};

const inputCls = "w-full h-9 px-2.5 rounded-md border border-border bg-background text-sm";

function thDocSlots(f: Form): DocSlot[] {
  const foreigner = f.nationality === "Foreigner";
  const ndid = f.idMethod === "ndid" && f.verified;
  const slots: DocSlot[] = [];
  if (foreigner) {
    slots.push({ id: "passport", label: "Passport (photo page)", required: true, note: "Used as the photo ID for the face match." });
    slots.push({ id: "workpermit", label: "Work permit or visa", required: true, note: "Required for non-Thai nationals residing in Thailand." });
  } else {
    slots.push({ id: "idcard", label: "Thai national ID card (front)", required: !ndid, hint: ndid ? "Optional — identity already proven through NDID." : undefined, note: "Do not upload the back of the card; the laser code was captured separately." });
  }
  slots.push({ id: "address", label: "House registration (Tabien Baan) or utility bill", required: foreigner || f.idMethod === "dopa", hint: "Needed when the contact address differs from the ID record." });
  slots.push({ id: "bankbook", label: "Bank book (first page) or e-statement", required: f.payMode === "ats", note: "Must be in the client's own name for ATS direct debit." });
  const highRisk = f.pep !== "no" || HIGH_RISK_OCC.includes(f.occupation);
  slots.push({ id: "sof", label: "Source-of-funds evidence", required: highRisk, hint: highRisk ? "Enhanced due diligence: PEP or high-risk occupation." : "Optional for standard-risk clients." });
  slots.push({ id: "signature", label: "Specimen signature", required: true, accept: "image/jpeg,image/png,image/webp" });
  return slots;
}

export function ThailandOnboarding() {
  const [stepIndex, setStepIndex] = useState(0);
  const [showError, setShowError] = useState(false);
  const [form, setForm] = useState<Form>({
    mode: "", prospectId: "", fullNameEn: "", fullNameTh: "", nationality: "Thai",
    idNumber: "", laserCode: "", passport: "", workPermit: "", dob: "", mobile: "", email: "", address: "", province: "",
    idMethod: "", ndidBank: "", ndidSent: false, verified: false,
    occupation: "", incomeBand: "", sourceOfFunds: "", purpose: "", pep: "", pepDetails: "",
    usPerson: false, taxResidencies: [{ country: "Thailand", tin: "" }], screened: false,
    netAssets: "", annualIncome: "", complexAck: false, answers: {}, derivativesKnowledge: false,
    bankName: "", accountLast4: "", payMode: "", ssf: false, rmf: false, thaiEsg: false,
    docs: {}, face: null, declarations: {},
  });
  const update = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const score = useMemo(() => Object.values(form.answers).reduce((a, b) => a + b, 0), [form.answers]);
  const level = suitabilityLevel(score);
  const investorType = thaiInvestorType(Number(form.netAssets) || 0, Number(form.annualIncome) || 0);
  const current = STEPS[stepIndex];
  const isDone = stepIndex >= STEPS.length;
  const foreigner = form.nationality === "Foreigner";

  function check(): { ok: boolean; msg?: string } {
    switch (current?.id) {
      case "client":
        if (!form.mode) return { ok: false, msg: "Select an existing prospect or create a new client" };
        if (!form.fullNameEn.trim()) return { ok: false, msg: "Enter the client's name in English" };
        if (!isValidThaiMobile(form.mobile)) return { ok: false, msg: "Enter a 10-digit Thai mobile starting 06, 08 or 09" };
        if (!/^\S+@\S+\.\S+$/.test(form.email)) return { ok: false, msg: "Enter a valid email" };
        return { ok: true };
      case "identity":
        if (foreigner) {
          if (!form.passport.trim()) return { ok: false, msg: "Enter the passport number" };
          if (!form.workPermit.trim()) return { ok: false, msg: "Enter the work permit or visa number" };
        } else {
          if (!isValidThaiId(form.idNumber)) return { ok: false, msg: "Enter a valid 13-digit Thai ID number (checksum failed)" };
          if (!form.idMethod) return { ok: false, msg: "Choose DOPA card check or NDID e-KYC" };
          if (form.idMethod === "dopa" && !isValidLaserCode(form.laserCode)) return { ok: false, msg: "Enter the laser code from the back of the ID card (e.g. JT0-1234567-89)" };
          if (form.idMethod === "ndid" && !form.ndidBank) return { ok: false, msg: "Select the bank the client will verify with through NDID" };
          if (!form.verified) return { ok: false, msg: form.idMethod === "ndid" ? "Send the NDID request and wait for the client to approve it" : "Run the DOPA ID card check" };
        }
        if (!form.dob) return { ok: false, msg: "Enter date of birth" };
        if (!form.province) return { ok: false, msg: "Select the province of residence" };
        return { ok: true };
      case "cdd":
        if (!form.occupation) return { ok: false, msg: "Select occupation" };
        if (!form.incomeBand) return { ok: false, msg: "Select income band" };
        if (!form.sourceOfFunds.trim()) return { ok: false, msg: "Describe the source of funds" };
        if (!form.purpose) return { ok: false, msg: "Select the purpose of investment" };
        if (!form.pep) return { ok: false, msg: "Complete the PEP declaration" };
        if (form.pep !== "no" && !form.pepDetails.trim()) return { ok: false, msg: "Provide PEP details for enhanced due diligence" };
        if (form.taxResidencies.some((t) => !t.country.trim() || !t.tin.trim())) return { ok: false, msg: "Provide a TIN for every tax residency (the Thai ID number is the Thai TIN)" };
        if (!form.screened) return { ok: false, msg: "Run the AMLO HR-03 / UN sanctions screening" };
        return { ok: true };
      case "type":
        if (!form.netAssets || !form.annualIncome) return { ok: false, msg: "Enter net assets and annual income" };
        if (investorType !== "Retail" && !form.complexAck) return { ok: false, msg: "Confirm the HNW/UHNW acknowledgement" };
        return { ok: true };
      case "suitability":
        if (Object.keys(form.answers).length < QUESTIONS.length) return { ok: false, msg: "Answer all suitability questions" };
        return { ok: true };
      case "bank":
        if (!form.bankName) return { ok: false, msg: "Select the bank" };
        if (!/^\d{4}$/.test(form.accountLast4)) return { ok: false, msg: "Enter the last 4 digits of the account" };
        if (!form.payMode) return { ok: false, msg: "Select a funding method" };
        return { ok: true };
      case "documents": {
        const missing = missingRequiredDocs(thDocSlots(form), form.docs);
        if (missing.length) return { ok: false, msg: `Upload required document: ${missing[0]!.label}` };
        if (!(form.idMethod === "ndid" && form.verified) && !form.face) return { ok: false, msg: "Complete the face verification against the photo ID" };
        return { ok: true };
      }
      case "review":
        if (!["accuracy", "pdpa", "crs", "risk"].every((k) => form.declarations[k])) return { ok: false, msg: "Accept all declarations to submit" };
        return { ok: true };
      default: return { ok: true };
    }
  }
  const proceed = check();
  const next = () => { if (!proceed.ok) { setShowError(true); return; } setShowError(false); setStepIndex((i) => i + 1); };
  const back = () => { setShowError(false); setStepIndex((i) => Math.max(0, i - 1)); };
  const alloc = ALLOCATION[level];

  if (isDone) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
        <h1 className="text-2xl font-semibold">Account application submitted</h1>
        <p className="text-sm text-muted-foreground">
          {form.fullNameEn || "The client"} has been onboarded as a <span className="font-medium">{investorType}</span> investor with suitability level{" "}
          <span className="font-medium">{level} — {SUITABILITY_LABELS[level]}</span>. KYC/CDD, AMLO screening and the FATCA/CRS form are on file.
        </p>
        <div className="rounded-lg border border-border bg-card p-4 text-left text-sm space-y-2">
          <Row k="Client reference" v={`TH-${(form.idNumber || form.passport || "XXXXX").slice(-5)}-${new Date().getFullYear()}`} />
          <Row k="Identity" v={foreigner ? "Passport + work permit, face match" : form.idMethod === "ndid" ? `NDID via ${form.ndidBank}` : "DOPA ID card + laser code, face match"} />
          <Row k="Suitability re-test due" v={new Date(Date.now() + 2 * 365 * 864e5).toLocaleDateString("en-GB")} />
          <Row k="Funding" v={`${form.bankName} ····${form.accountLast4} via ${form.payMode.toUpperCase()}`} />
          <Row k="Tax-saving accounts" v={[form.ssf && "SSF", form.rmf && "RMF", form.thaiEsg && "Thai ESG"].filter(Boolean).join(", ") || "None"} />
          <Row k="Recommended mix" v={`${alloc.deposits}% deposits · ${alloc.bonds}% bonds · ${alloc.equity}% equity · ${alloc.alternates}% alts`} />
        </div>
        <button onClick={() => setStepIndex(0)} className="text-sm px-4 py-2 rounded-md border border-border hover:bg-accent">Start another application</button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <header className="space-y-1">
        <div className="flex items-center gap-2 text-primary">
          <Sparkles className="w-5 h-5" />
          <span className="text-xs font-medium uppercase tracking-wider">Thailand Investor Onboarding · SEC / AMLO</span>
        </div>
        <h1 className="text-2xl font-semibold">Open a Thailand investment account</h1>
        <p className="text-sm text-muted-foreground">
          DOPA ID-card or NDID e-KYC identity proofing, AMLO customer due diligence, SEC investor type and suitability test, FATCA/CRS and PDPA consent — in one guided flow.
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <div key={s.id} className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs ${i === stepIndex ? "border-primary bg-primary/10 text-primary font-medium" : i < stepIndex ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600" : "border-border text-muted-foreground"}`}>
            {i < stepIndex ? <CheckCircle2 className="w-3.5 h-3.5" /> : <s.icon className="w-3.5 h-3.5" />}{s.short}
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-border bg-card shadow-sm">
        <div className="border-b border-border px-5 py-3 flex items-center gap-2">
          {current && <current.icon className="w-4 h-4 text-primary" />}
          <h2 className="text-sm font-semibold">{current?.title}</h2>
          <span className="ml-auto text-xs text-muted-foreground">Step {stepIndex + 1} of {STEPS.length}</span>
        </div>
        <div className="p-5 space-y-4">
          {current?.id === "client" && <ClientStep form={form} setForm={setForm} />}
          {current?.id === "identity" && <IdentityStep form={form} update={update} />}
          {current?.id === "cdd" && <CddStep form={form} update={update} />}
          {current?.id === "type" && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Net assets excl. primary residence (THB)"><input className={inputCls} inputMode="numeric" value={form.netAssets} onChange={(e) => update("netAssets", e.target.value.replace(/\D/g, ""))} /></Field>
                <Field label="Annual income (THB)"><input className={inputCls} inputMode="numeric" value={form.annualIncome} onChange={(e) => update("annualIncome", e.target.value.replace(/\D/g, ""))} /></Field>
              </div>
              <div className="rounded-md border border-border p-3 text-sm">Classification: <span className="font-semibold">{investorType === "Retail" ? "Retail investor" : investorType === "HNW" ? "High Net Worth (HNW)" : "Ultra High Net Worth (UHNW)"}</span></div>
              <Note>SEC thresholds: HNW — net assets ≥ ฿30M or income ≥ ฿3M; UHNW — net assets ≥ ฿70M or income ≥ ฿10M. HNW/UHNW investors may access complex products, private funds and foreign funds not offered to retail investors.</Note>
              {investorType !== "Retail" && <Check checked={form.complexAck} onChange={(v) => update("complexAck", v)} label="Client acknowledges that HNW/UHNW products carry fewer investor protections and higher risk" />}
            </>
          )}
          {current?.id === "suitability" && (
            <>
              <Note>SEC suitability test — must be retaken at least every 2 years. Products above the client's risk level need a signed risk acknowledgement.</Note>
              {QUESTIONS.map((qq, qi) => (
                <div key={qi} className="space-y-1.5">
                  <div className="text-sm font-medium">{qi + 1}. {qq.q}</div>
                  <div className="grid sm:grid-cols-2 gap-1.5">
                    {qq.options.map((o, oi) => (
                      <button key={o} type="button" onClick={() => update("answers", { ...form.answers, [qi]: oi + 1 })}
                        className={`text-left text-xs px-2.5 py-1.5 rounded-md border ${form.answers[qi] === oi + 1 ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-accent"}`}>{o}</button>
                    ))}
                  </div>
                </div>
              ))}
              <Check checked={form.derivativesKnowledge} onChange={(v) => update("derivativesKnowledge", v)} label="Client has knowledge or experience of derivatives and structured notes" hint="Required before offering complex products." />
              <div className="rounded-lg border border-border p-4 space-y-2">
                <div className="text-sm">Score <span className="font-semibold mono-num">{score}</span> · Level <span className="font-semibold">{level} — {SUITABILITY_LABELS[level]}</span></div>
                <div className="flex h-3 rounded overflow-hidden text-[10px]">
                  <div className="bg-slate-400" style={{ width: `${alloc.deposits}%` }} />
                  <div className="bg-sky-500" style={{ width: `${alloc.bonds}%` }} />
                  <div className="bg-primary" style={{ width: `${alloc.equity}%` }} />
                  <div className="bg-amber-500" style={{ width: `${alloc.alternates}%` }} />
                </div>
                <div className="text-xs text-muted-foreground">{alloc.deposits}% deposits & money market · {alloc.bonds}% bonds · {alloc.equity}% equity · {alloc.alternates}% alternatives</div>
              </div>
            </>
          )}
          {current?.id === "bank" && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Bank"><select className={inputCls} value={form.bankName} onChange={(e) => update("bankName", e.target.value)}><option value="">Select…</option>{BANKS.map((b) => <option key={b}>{b}</option>)}</select></Field>
                <Field label="Account number (last 4 digits)"><input className={inputCls} maxLength={4} value={form.accountLast4} onChange={(e) => update("accountLast4", e.target.value.replace(/\D/g, ""))} /></Field>
              </div>
              <Field group label="Funding method">
                <div className="grid sm:grid-cols-3 gap-2">
                  {([["ats", "ATS direct debit", "Automatic debit for purchases and redemptions"], ["promptpay", "PromptPay QR", "Pay each order by QR"], ["transfer", "Bank transfer", "Manual transfer to the fund account"]] as const).map(([v, l, h]) => (
                    <button key={v} type="button" onClick={() => update("payMode", v)} className={`text-left rounded-md border p-2.5 ${form.payMode === v ? "border-primary bg-primary/10" : "border-border hover:bg-accent"}`}>
                      <div className="text-sm font-medium">{l}</div><div className="text-[11px] text-muted-foreground">{h}</div>
                    </button>
                  ))}
                </div>
              </Field>
              <div className="space-y-2">
                <div className="text-xs font-medium text-muted-foreground">Tax-saving fund accounts</div>
                <Check checked={form.ssf} onChange={(v) => update("ssf", v)} label="Super Savings Fund (SSF)" hint="Deduct up to 30% of income (max ฿200,000); hold 10 years." />
                <Check checked={form.rmf} onChange={(v) => update("rmf", v)} label="Retirement Mutual Fund (RMF)" hint="Deduct up to 30% of income (max ฿500,000 combined); hold to age 55 and at least 5 years." />
                <Check checked={form.thaiEsg} onChange={(v) => update("thaiEsg", v)} label="Thai ESG Fund" hint="Deduct up to 30% of income (max ฿300,000); hold at least 5 years." />
              </div>
            </>
          )}
          {current?.id === "documents" && (
            <>
              <DocumentSlots slots={thDocSlots(form)} docs={form.docs} onChange={(d) => update("docs", d)} />
              {form.idMethod === "ndid" && form.verified ? (
                <Note>Identity was proven through NDID at {form.ndidBank}, which already includes the bank's face verification — no separate capture is needed.</Note>
              ) : (
                <FaceLivenessCapture
                  title="Face verification against photo ID"
                  subtitle="SEC non-face-to-face onboarding: the live face is compared with the photo on the ID card or passport."
                  referenceImage={(foreigner ? form.docs["passport"] : form.docs["idcard"])?.dataUrl ?? null}
                  referenceLabel={foreigner ? "passport" : "Thai ID card"}
                  requireIdCapture={!(foreigner ? form.docs["passport"] : form.docs["idcard"])?.dataUrl}
                  result={form.face}
                  onResult={(r) => update("face", r)}
                />
              )}
            </>
          )}
          {current?.id === "review" && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <Card title="Client">
                  <Row k="Name" v={form.fullNameEn} /><Row k="Thai name" v={form.fullNameTh || "—"} />
                  <Row k={foreigner ? "Passport" : "Thai ID"} v={foreigner ? form.passport : form.idNumber.replace(/(\d)(\d{4})(\d{5})(\d{2})(\d)/, "$1-$2-$3-$4-$5")} />
                  <Row k="Province" v={form.province} />
                </Card>
                <Card title="Compliance">
                  <Row k="Identity" v={foreigner ? "Passport + face match" : form.idMethod === "ndid" ? "NDID verified" : "DOPA verified"} />
                  <Row k="PEP" v={form.pep === "no" ? "No" : `Yes (${form.pep})`} />
                  <Row k="Screening" v="HR-03 / UN lists — clear" />
                  <Row k="Investor type" v={investorType} />
                  <Row k="Suitability" v={`Level ${level} — ${SUITABILITY_LABELS[level]}`} />
                  {form.face && <Row k="Face match" v={form.face.matchScore ? `${form.face.matchScore}%` : "Pending officer review"} />}
                </Card>
              </div>
              <div className="space-y-2">
                {([["accuracy", "I confirm the information provided is true and complete."], ["pdpa", "I consent to the collection and use of my personal data under the PDPA B.E. 2562, including identity checks with DOPA/NDID."], ["crs", "I certify my FATCA / CRS tax residency and will report changes within 30 days."], ["risk", "I have read the fund prospectus and risk disclosure, and understand investments may lose value."]] as const).map(([k, l]) => (
                  <Check key={k} checked={!!form.declarations[k]} onChange={(v) => update("declarations", { ...form.declarations, [k]: v })} label={l} />
                ))}
              </div>
            </>
          )}
        </div>
        <div className="border-t border-border px-5 py-3 flex items-center gap-3">
          <button onClick={back} disabled={stepIndex === 0} className="inline-flex items-center gap-1 text-sm px-3 py-1.5 rounded-md border border-border disabled:opacity-40 hover:bg-accent"><ChevronLeft className="w-4 h-4" /> Back</button>
          {showError && !proceed.ok && <span className="text-xs text-destructive flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> {proceed.msg}</span>}
          <button onClick={next} className="ml-auto inline-flex items-center gap-1 text-sm px-4 py-1.5 rounded-md bg-primary text-primary-foreground hover:bg-primary/90">{current?.id === "review" ? "Submit application" : "Continue"} <ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}

function ClientStep({ form, setForm }: { form: Form; setForm: React.Dispatch<React.SetStateAction<Form>> }) {
  const prospects = availableInvestors("TH");
  const [q, setQ] = useState("");
  const list = prospects.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch, verified: false, ndidSent: false }));
  return (
    <>
      <div className="flex gap-2">
        <button type="button" onClick={() => set({ mode: "existing" })} className={`px-3 py-1.5 text-sm rounded-md border ${form.mode === "existing" ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>Existing prospect</button>
        <button type="button" onClick={() => set({ mode: "new", prospectId: "", fullNameEn: "", mobile: "", email: "" })} className={`px-3 py-1.5 text-sm rounded-md border ${form.mode === "new" ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>New client</button>
      </div>
      {form.mode === "existing" && (
        <div className="space-y-2">
          <input className={inputCls} placeholder="Search prospects…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="grid sm:grid-cols-2 gap-2">
            {list.map((p, i) => {
              const name = p.data.investor ?? p.name;
              return (
                <button key={p.id} type="button" onClick={() => set({ prospectId: p.id, fullNameEn: name, email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.co.th`, mobile: `08${String(12345670 + i * 1111).slice(0, 8)}` })}
                  className={`text-left rounded-md border p-2.5 ${form.prospectId === p.id ? "border-primary bg-primary/10" : "border-border hover:bg-accent"}`}>
                  <div className="text-sm font-medium">{name}</div><div className="text-[11px] text-muted-foreground">{p.family ?? "Individual"}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {form.mode && (
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Full name (English)"><input className={inputCls} value={form.fullNameEn} onChange={(e) => setForm((f) => ({ ...f, fullNameEn: e.target.value }))} /></Field>
          <Field label="Full name (Thai)" hint="As printed on the ID card"><input className={inputCls} value={form.fullNameTh} onChange={(e) => setForm((f) => ({ ...f, fullNameTh: e.target.value }))} /></Field>
          <Field label="Mobile"><input className={inputCls} value={form.mobile} placeholder="08XXXXXXXX" onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) }))} /></Field>
          <Field label="Email"><input className={inputCls} value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></Field>
        </div>
      )}
    </>
  );
}

function IdentityStep({ form, update }: { form: Form; update: <K extends keyof Form>(k: K, v: Form[K]) => void }) {
  const [busy, setBusy] = useState(false);
  const foreigner = form.nationality === "Foreigner";
  function verify() {
    setBusy(true);
    if (form.idMethod === "ndid") update("ndidSent", true);
    setTimeout(() => { setBusy(false); update("verified", true); }, 1400);
  }
  const idOk = isValidThaiId(form.idNumber);
  return (
    <>
      <Field group label="Nationality">
        <div className="flex gap-2">
          {(["Thai", "Foreigner"] as const).map((n) => (
            <button key={n} type="button" onClick={() => { update("nationality", n); update("verified", false); update("taxResidencies", [{ country: n === "Thai" ? "Thailand" : "", tin: "" }]); }}
              className={`px-3 py-1.5 text-sm rounded-md border ${form.nationality === n ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>{n === "Thai" ? "Thai national" : "Foreign national"}</button>
          ))}
        </div>
      </Field>
      {foreigner ? (
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Passport number"><input className={inputCls} value={form.passport} onChange={(e) => update("passport", e.target.value.toUpperCase())} /></Field>
          <Field label="Work permit / visa number"><input className={inputCls} value={form.workPermit} onChange={(e) => update("workPermit", e.target.value.toUpperCase())} /></Field>
        </div>
      ) : (
        <>
          <Field label="Thai ID number (13 digits)" hint={form.idNumber.length === 13 ? (idOk ? "Checksum valid" : "Checksum invalid — check the number") : undefined}>
            <input className={inputCls} value={form.idNumber} inputMode="numeric" onChange={(e) => { update("idNumber", e.target.value.replace(/\D/g, "").slice(0, 13)); update("verified", false); }} />
          </Field>
          <Field group label="Verification method">
            <div className="grid sm:grid-cols-2 gap-2">
              <button type="button" onClick={() => { update("idMethod", "dopa"); update("verified", false); }} className={`text-left rounded-md border p-2.5 ${form.idMethod === "dopa" ? "border-primary bg-primary/10" : "border-border hover:bg-accent"}`}>
                <div className="text-sm font-medium">DOPA ID card check</div><div className="text-[11px] text-muted-foreground">Check ID number, name, birth date and laser code with the Department of Provincial Administration; then face match.</div>
              </button>
              <button type="button" onClick={() => { update("idMethod", "ndid"); update("verified", false); }} className={`text-left rounded-md border p-2.5 ${form.idMethod === "ndid" ? "border-primary bg-primary/10" : "border-border hover:bg-accent"}`}>
                <div className="text-sm font-medium">NDID e-KYC</div><div className="text-[11px] text-muted-foreground">Client approves in their bank app; the bank vouches for identity (IAL 2.3) including face verification.</div>
              </button>
            </div>
          </Field>
          {form.idMethod === "dopa" && <Field label="Laser code (back of ID card)" hint="Two letters and 10 digits, e.g. JT0-1234567-89"><input className={inputCls} value={form.laserCode} onChange={(e) => { update("laserCode", e.target.value.toUpperCase()); update("verified", false); }} /></Field>}
          {form.idMethod === "ndid" && <Field label="Client's bank for NDID"><select className={inputCls} value={form.ndidBank} onChange={(e) => update("ndidBank", e.target.value)}><option value="">Select…</option>{NDID_BANKS.map((b) => <option key={b}>{b}</option>)}</select></Field>}
          {form.idMethod && (
            <div className="flex items-center gap-3">
              <button type="button" onClick={verify} disabled={busy || !idOk || (form.idMethod === "dopa" ? !isValidLaserCode(form.laserCode) : !form.ndidBank)}
                className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md bg-primary text-primary-foreground disabled:opacity-40">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {form.idMethod === "ndid" ? `Send NDID request to ${form.mobile || "client"}` : "Run DOPA check"}
              </button>
              {form.verified && <span className="text-xs text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> {form.idMethod === "ndid" ? `Approved in ${form.ndidBank}` : "Card active — details match DOPA record"} (simulated)</span>}
              {busy && form.idMethod === "ndid" && <span className="text-xs text-muted-foreground">Waiting for the client to approve in their bank app…</span>}
            </div>
          )}
        </>
      )}
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Date of birth"><input type="date" className={inputCls} value={form.dob} onChange={(e) => update("dob", e.target.value)} /></Field>
        <Field label="Province of residence"><select className={inputCls} value={form.province} onChange={(e) => update("province", e.target.value)}><option value="">Select…</option>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></Field>
      </div>
      <Field label="Contact address"><input className={inputCls} value={form.address} onChange={(e) => update("address", e.target.value)} /></Field>
      <Note>DOPA and NDID responses are simulated in this demo. Connecting a licensed identity provider replaces the check without changing this flow.</Note>
    </>
  );
}

function CddStep({ form, update }: { form: Form; update: <K extends keyof Form>(k: K, v: Form[K]) => void }) {
  const [busy, setBusy] = useState(false);
  const highRisk = form.pep !== "" && form.pep !== "no" || HIGH_RISK_OCC.includes(form.occupation);
  return (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Occupation"><select className={inputCls} value={form.occupation} onChange={(e) => update("occupation", e.target.value)}><option value="">Select…</option>{OCCUPATIONS.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <Field label="Income"><select className={inputCls} value={form.incomeBand} onChange={(e) => update("incomeBand", e.target.value)}><option value="">Select…</option>{INCOME.map((o) => <option key={o}>{o}</option>)}</select></Field>
        <Field label="Source of funds"><input className={inputCls} value={form.sourceOfFunds} placeholder="e.g. salary, business income, inheritance" onChange={(e) => update("sourceOfFunds", e.target.value)} /></Field>
        <Field label="Purpose of investment"><select className={inputCls} value={form.purpose} onChange={(e) => update("purpose", e.target.value)}><option value="">Select…</option>{["Long-term savings", "Retirement", "Tax planning (SSF/RMF/Thai ESG)", "Speculation / trading", "Education"].map((o) => <option key={o}>{o}</option>)}</select></Field>
      </div>
      <Field group label="Politically exposed person (PEP)">
        <div className="flex flex-wrap gap-2">
          {([["no", "Not a PEP"], ["domestic", "Thai PEP / family / close associate"], ["foreign", "Foreign PEP"]] as const).map(([v, l]) => (
            <button key={v} type="button" onClick={() => update("pep", v)} className={`px-3 py-1.5 text-sm rounded-md border ${form.pep === v ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>{l}</button>
          ))}
        </div>
      </Field>
      {form.pep && form.pep !== "no" && <Field label="PEP details"><input className={inputCls} value={form.pepDetails} onChange={(e) => update("pepDetails", e.target.value)} /></Field>}
      {highRisk && <Note>High-risk customer under AMLO rules — enhanced due diligence applies: senior management approval, source-of-funds evidence and closer ongoing monitoring.</Note>}
      <div className="space-y-2">
        <div className="text-xs font-medium text-muted-foreground">FATCA / CRS tax residency</div>
        <Check checked={form.usPerson} onChange={(v) => update("usPerson", v)} label="Client is a US person (citizen, green card holder or US tax resident)" hint="Requires a W-9 form." />
        {form.taxResidencies.map((t, i) => (
          <div key={i} className="grid grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Country" value={t.country} onChange={(e) => update("taxResidencies", form.taxResidencies.map((x, j) => j === i ? { ...x, country: e.target.value } : x))} />
            <input className={inputCls} placeholder={t.country === "Thailand" ? "TIN (Thai ID number)" : "TIN"} value={t.tin} onChange={(e) => update("taxResidencies", form.taxResidencies.map((x, j) => j === i ? { ...x, tin: e.target.value } : x))} />
          </div>
        ))}
        <button type="button" onClick={() => update("taxResidencies", [...form.taxResidencies, { country: "", tin: "" }])} className="text-xs text-primary">+ Add tax residency</button>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy} onClick={() => { setBusy(true); setTimeout(() => { setBusy(false); update("screened", true); }, 1200); }}
          className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-md border border-border hover:bg-accent">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />} Screen against AMLO HR-03 & UN lists
        </button>
        {form.screened && <span className="text-xs text-emerald-600">No match on designated persons lists (simulated)</span>}
      </div>
    </>
  );
}

function Field({ label, children, hint, group }: { label: string; children: React.ReactNode; hint?: string; group?: boolean }) {
  if (group) {
    return (
      <div role="group" aria-label={label} className="space-y-1">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {children}
      </div>
    );
  }
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}
function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-xs text-muted-foreground flex gap-2">
      <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" /><span>{children}</span>
    </div>
  );
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4 text-sm"><span className="text-muted-foreground">{k}</span><span className="font-medium text-right">{v}</span></div>;
}
function Check({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex gap-2 items-start cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5" />
      <span className="text-sm leading-snug">{label}{hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}</span>
    </label>
  );
}
function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="rounded-lg border border-border bg-muted/20 p-4 space-y-1.5"><div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{title}</div>{children}</div>;
}
