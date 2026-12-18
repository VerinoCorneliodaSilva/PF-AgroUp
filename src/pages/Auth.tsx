import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  KeyRound,
  Lock,
  ShieldCheck,
  Sprout,
  ShoppingBag,
  Truck,
  UserCheck,
  Wifi,
  WifiOff,
  Building2,
} from "lucide-react";
import type { Category, Place, Role } from "../data/types";
import { getDB, toast, useDB } from "../store/db";
import { login, phoneTaken, register, resetPassword, type RegisterInput } from "../store/actions";
import { CATEGORY_LIST } from "../data/seed";
import { PROVINCE_NAMES } from "../data/geo";
import { Logo } from "../components/Logo";
import {
  Alert,
  Avatar,
  Button,
  cn,
  DemoTag,
  Field,
  Input,
  Modal,
  Select,
  Stepper,
  Textarea,
  Toggle,
} from "../components/ui";
import { emptyPlace, LocationPicker } from "../components/LocationPicker";
import { compressImage } from "../lib/format";
import { navigate } from "../lib/router";
import { SinglePhotoField } from "../components/PhotoCapture";

type Mode = "login" | "register" | "recover" | "admin";

const DEMO: { id: string; role: Role; note: string }[] = [
  { id: "AGR-000145", role: "farmer", note: "Agricultor assistido · sem smartphone" },
  { id: "AGR-000151", role: "farmer", note: "Agricultor autónomo" },
  { id: "BUY-000034", role: "buyer", note: "Grossista · Malanje" },
  { id: "AG-000027", role: "agent", note: "Agente · Fucaúma" },
  { id: "TR-000018", role: "transporter", note: "Transportador · Lucapa" },
];

export function AuthPage() {
  const [mode, setMode] = useState<Mode>("login");
  return (
    <div className="flex min-h-full bg-white">
      <aside className="relative hidden w-[46%] max-w-[680px] overflow-hidden lg:block">
        <img
          src={`${import.meta.env.BASE_URL}images/hero.jpg`}
          alt="Agricultor em Lunda Norte junto a sacos de milho"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-950/55 to-forest-950/10" />
        <div className="relative flex h-full flex-col justify-between p-10 text-white">
          <Logo light size={34} />
          <div>
            <h1 className="max-w-md text-[34px] leading-[1.1] font-extrabold tracking-tight">
              Do campo de Lucapa aos mercados de Angola.
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-forest-100">
              Comercialização agrícola, rede de agentes, intermediação e transporte numa só
              plataforma — incluindo agricultores sem smartphone nem internet.
            </p>
            <div className="mt-8 grid max-w-md grid-cols-2 gap-3 text-[13px]">
              {[
                [Wifi, "Modelo digital autónomo"],
                [UserCheck, "Modelo assistido por agentes"],
                [Truck, "Transporte com propostas negociadas"],
                [ShieldCheck, "Rastreabilidade de cada ação"],
              ].map(([I, t], i) => {
                const Icon = I as typeof Wifi;
                return (
                  <div
                    key={i}
                    className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 backdrop-blur"
                  >
                    <Icon className="size-4 text-leaf-300" />
                    {t as string}
                  </div>
                );
              })}
            </div>
            <div className="mt-8 flex items-center gap-2 text-xs text-forest-200">
              <span className="rounded bg-leaf-400/20 px-2 py-0.5 font-bold text-leaf-200">
                PILOTO
              </span>
              Fucaúma · Lucapa · Lunda Norte · Angola — protótipo com dados de demonstração
            </div>
          </div>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between p-5 sm:p-8 lg:hidden">
          <Logo />
          <DemoTag />
        </div>
        <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col justify-center px-5 pb-10 sm:px-8">
          {mode === "login" && <LoginForm setMode={setMode} />}
          {mode === "register" && <RegisterForm setMode={setMode} />}
          {mode === "recover" && <RecoverForm setMode={setMode} />}
          {mode === "admin" && <AdminForm setMode={setMode} />}
        </div>
        <footer className="px-5 pb-6 text-center text-[11.5px] text-stone-400 sm:px-8">
          AgroUpp · Plataforma de comercialização agrícola, intermediação e logística · Protótipo
        </footer>
      </main>
    </div>
  );
}

function LoginForm({ setMode }: { setMode: (m: Mode) => void }) {
  const db = useDB();
  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const submit = (identifier = id, password = pw) => {
    const r = login(identifier, password);
    if (!r.ok) return setError(r.error);
    navigate(`/${r.value.role}/dashboard`);
  };
  return (
    <div className="agro-in">
      <h2 className="text-2xl font-extrabold tracking-tight text-stone-900">Iniciar sessão</h2>
      <p className="mt-1 text-sm text-stone-500">
        Use o seu número de telefone ou ID AgroUpp. O email é opcional.
      </p>
      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label="Telefone, ID ou email">
          <Input
            value={id}
            onChange={(e) => setId(e.target.value)}
            placeholder="+244 9xx xxx xxx ou AGR-000145"
            autoComplete="username"
          />
        </Field>
        <Field label="Palavra-passe">
          <Input
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoComplete="current-password"
          />
        </Field>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" block size="lg">
          Entrar
        </Button>
        <div className="flex items-center justify-between text-[13px]">
          <button
            type="button"
            className="font-semibold text-forest-700 hover:underline"
            onClick={() => setMode("recover")}
          >
            Recuperar palavra-passe
          </button>
          <button
            type="button"
            className="font-semibold text-forest-700 hover:underline"
            onClick={() => setMode("register")}
          >
            Criar conta gratuita
          </button>
        </div>
      </form>
      <div className="mt-8 rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-[13px] font-bold text-stone-800">
            Acesso rápido de demonstração
          </span>
          <span className="font-mono text-[11px] text-stone-500">palavra-passe: demo1234</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {DEMO.map((d) => {
            const u = db.users.find((x) => x.id === d.id);
            if (!u) return null;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => submit(u.id, u.password)}
                className="flex items-center gap-2.5 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-left transition hover:border-forest-300 hover:shadow-sm"
              >
                <Avatar userId={u.id} name={u.name} size={32} />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-bold text-stone-900">
                    {u.name}
                  </span>
                  <span className="block truncate text-[11px] text-stone-500">{d.note}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-[11.5px] text-stone-500">
          Depois de entrar, use “Trocar perfil (demo)” no topo para acompanhar o mesmo pedido em
          todos os painéis.
        </p>
      </div>
      <button
        type="button"
        onClick={() => setMode("admin")}
        className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-stone-500 hover:text-stone-800"
      >
        <Lock className="size-3.5" /> Acesso administrativo (equipa AgroUpp)
      </button>
    </div>
  );
}

function AdminForm({ setMode }: { setMode: (m: Mode) => void }) {
  const [id, setId] = useState("admin@agroupp.ao");
  const [pw, setPw] = useState("");
  const [step, setStep] = useState<"cred" | "code">("cred");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const DEMO_CODE = "246810";
  return (
    <div className="agro-in">
      <button
        type="button"
        onClick={() => setMode("login")}
        className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        <ArrowLeft className="size-4" /> Voltar
      </button>
      <div className="mb-1 inline-flex items-center gap-2 rounded-md bg-forest-900 px-2 py-1 text-[11px] font-bold tracking-wide text-leaf-300 uppercase">
        <Building2 className="size-3.5" /> Equipa AgroUpp
      </div>
      <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-stone-900">
        Acesso administrativo
      </h2>
      <p className="mt-1 text-sm text-stone-500">
        Acesso controlado com verificação em dois passos. Todas as sessões ficam registadas.
      </p>
      {step === "cred" ? (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const u = getDB().users.find(
              (x) => x.role === "admin" && (x.email === id.trim() || x.id === id.trim()),
            );
            if (!u || u.password !== pw) return setError("Credenciais administrativas inválidas.");
            setError("");
            setStep("code");
            toast(`Código de verificação (demo): ${DEMO_CODE}`, "info");
          }}
        >
          <Field label="Email ou ID de funcionário">
            <Input value={id} onChange={(e) => setId(e.target.value)} />
          </Field>
          <Field label="Palavra-passe" hint="Demonstração: admin1234">
            <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" block size="lg" icon={<KeyRound className="size-4" />}>
            Continuar
          </Button>
        </form>
      ) : (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (code !== DEMO_CODE) return setError("Código incorreto.");
            const r = login(id, pw, true);
            if (!r.ok) return setError(r.error);
            navigate("/admin/dashboard");
          }}
        >
          <Alert tone="info">
            Introduza o código de 6 dígitos enviado para o telefone registado. Código de
            demonstração: {DEMO_CODE}
          </Alert>
          <Field label="Código de verificação">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              maxLength={6}
              className="text-center font-mono text-lg tracking-[0.4em]"
            />
          </Field>
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" block size="lg">
            Entrar na administração
          </Button>
        </form>
      )}
    </div>
  );
}

function RecoverForm({ setMode }: { setMode: (m: Mode) => void }) {
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState(0);
  const [code, setCode] = useState("");
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const DEMO_CODE = "5521";
  return (
    <div className="agro-in">
      <button
        type="button"
        onClick={() => setMode("login")}
        className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        <ArrowLeft className="size-4" /> Voltar
      </button>
      <h2 className="text-2xl font-extrabold tracking-tight text-stone-900">
        Recuperar palavra-passe
      </h2>
      <p className="mt-1 text-sm text-stone-500">
        Enviamos um código por SMS para o telefone associado à conta.
      </p>
      <div className="mt-6 space-y-4">
        {step === 0 ? (
          <>
            <Field label="Número de telefone">
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+244 9xx xxx xxx"
              />
            </Field>
            {error && <Alert tone="danger">{error}</Alert>}
            <Button
              block
              size="lg"
              onClick={() => {
                if (!phoneTaken(phone)) return setError("Não existe conta com este número.");
                setError("");
                setStep(1);
                toast(`SMS simulado enviado. Código de demonstração: ${DEMO_CODE}`, "info");
              }}
            >
              Enviar código
            </Button>
          </>
        ) : (
          <>
            <Alert tone="info">
              Código enviado para {phone}. Demonstração: {DEMO_CODE}
            </Alert>
            <Field label="Código SMS">
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={4}
                className="font-mono tracking-widest"
              />
            </Field>
            <Field label="Nova palavra-passe" hint="Mínimo 6 caracteres">
              <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </Field>
            {error && <Alert tone="danger">{error}</Alert>}
            <Button
              block
              size="lg"
              onClick={() => {
                if (code !== DEMO_CODE) return setError("Código incorreto.");
                if (pw.length < 6)
                  return setError("A palavra-passe deve ter pelo menos 6 caracteres.");
                if (resetPassword(phone, pw).ok) setMode("login");
              }}
            >
              Redefinir palavra-passe
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

const ROLE_CARDS: {
  role: RegisterInput["role"];
  title: string;
  text: string;
  Icon: typeof Sprout;
}[] = [
  {
    role: "farmer",
    title: "Agricultor",
    text: "Publique a sua produção, receba pedidos e organize o transporte. Conta gratuita.",
    Icon: Sprout,
  },
  {
    role: "buyer",
    title: "Comprador",
    text: "Encontre produtos com fotografias reais, negocie e acompanhe entregas.",
    Icon: ShoppingBag,
  },
  {
    role: "transporter",
    title: "Transportador",
    text: "Receba solicitações de carga, envie propostas e gira as suas viagens.",
    Icon: Truck,
  },
  {
    role: "agent",
    title: "Agente AgroUpp",
    text: "Represente agricultores sem acesso digital. Requer aprovação da equipa.",
    Icon: UserCheck,
  },
];

function RegisterForm({ setMode }: { setMode: (m: Mode) => void }) {
  const db = useDB();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<RegisterInput["role"]>("farmer");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+244 ");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [idDoc, setIdDoc] = useState("");
  const [docPhoto, setDocPhoto] = useState<string>();
  const [place, setPlace] = useState<Place>(emptyPlace());
  // role specific
  const [access, setAccess] = useState<"autonomous" | "assisted">("autonomous");
  const [agentId, setAgentId] = useState("");
  const [farmLoc, setFarmLoc] = useState("");
  const [farmArea, setFarmArea] = useState("");
  const [crops, setCrops] = useState<string[]>([]);
  const [smart, setSmart] = useState(true);
  const [buyerKind, setBuyerKind] = useState<
    "individual" | "retail" | "wholesale" | "institutional" | "processor"
  >("retail");
  const [company, setCompany] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [nif, setNif] = useState("");
  const [interests, setInterests] = useState<Category[]>([]);
  const [trKind, setTrKind] = useState<"individual" | "owner" | "company">("owner");
  const [vehicle, setVehicle] = useState("");
  const [capacity, setCapacity] = useState("");
  const [plate, setPlate] = useState("");
  const [docs, setDocs] = useState<string[]>([]);
  const [zones, setZones] = useState<string[]>(["Lunda Norte"]);
  const [available, setAvailable] = useState(true);
  const [zone, setZone] = useState("");
  const [unitId, setUnitId] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [terms, setTerms] = useState(false);
  const [policy, setPolicy] = useState<"terms" | "privacy" | null>(null);
  const DEMO_CODE = "1234";
  const agents = db.users.filter((u) => u.role === "agent" && u.verification === "verified");
  const digits = phone.replace(/\D/g, "");
  const phoneErr =
    digits.length < 12
      ? "Indique um número angolano completo (+244 9xx xxx xxx)."
      : phoneTaken(phone)
        ? "Já existe uma conta com este número."
        : undefined;
  const steps = [
    "Tipo de conta",
    "Dados pessoais",
    "Localização",
    "Informação adicional",
    "Verificação",
    "Fotografia de perfil",
  ];
  const validStep = [
    true,
    name.trim().length > 3 &&
      !phoneErr &&
      pw.length >= 6 &&
      pw === pw2 &&
      ((role !== "agent" && role !== "transporter") || idDoc.trim().length > 4),
    !!place.locality.trim(),
    role === "farmer"
      ? crops.length > 0 && farmLoc.trim()
      : role === "buyer"
        ? interests.length > 0
        : role === "transporter"
          ? vehicle.trim() && Number(capacity) > 0 && plate.trim() && zones.length > 0
          : zone.trim(),
    code === DEMO_CODE && terms,
    !!photo,
  ][step];
  const toggle = <T,>(list: T[], v: T, set: (l: T[]) => void) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const submit = () => {
    const input: RegisterInput = {
      role,
      name,
      phone,
      email: email || undefined,
      password: pw,
      place,
      photo,
      idDocument: idDoc || undefined,
    };
    if (role === "farmer")
      input.farmer = {
        accessType: access,
        agentId:
          access === "assisted"
            ? agentId ||
              agents.find((a) => a.place.municipality === place.municipality)?.id ||
              agents[0]?.id
            : undefined,
        farmLocation: farmLoc,
        farmArea: farmArea || "Não indicado",
        crops,
        hasSmartphone: smart,
        representation: {
          allowPublish: access === "assisted",
          allowNegotiationRelay: access === "assisted",
          allowPhoneShare: false,
          consentMethod:
            access === "assisted" ? "Registo online pelo próprio agricultor" : undefined,
          consentAt: access === "assisted" ? Date.now() : undefined,
        },
      };
    if (role === "buyer")
      input.buyer = {
        kind: buyerKind,
        company: company || undefined,
        contactPerson: contactPerson || name,
        nif: nif || undefined,
        interests,
      };
    if (role === "transporter")
      input.transporter = {
        kind: trKind,
        company: company || undefined,
        vehicleType: vehicle,
        capacityKg: Number(capacity),
        plate,
        documents: docs,
        available,
        zones,
      };
    if (role === "agent") input.agent = { zone, unitId: unitId || undefined };
    void docPhoto;
    const r = register(input);
    if (r.ok) navigate(`/${role}/dashboard`);
  };

  return (
    <div className="agro-in py-6">
      <button
        type="button"
        onClick={() => (step === 0 ? setMode("login") : setStep(step - 1))}
        className="mb-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-500 hover:text-stone-800"
      >
        <ArrowLeft className="size-4" /> {step === 0 ? "Já tenho conta" : "Anterior"}
      </button>
      <h2 className="text-2xl font-extrabold tracking-tight text-stone-900">Criar conta</h2>
      <p className="mt-1 mb-5 text-sm text-stone-500">
        Gratuito para agricultores. O email é opcional — o telefone basta.
      </p>
      <div className="mb-6">
        <Stepper steps={steps} current={step} compact />
        <div className="mt-2 text-center text-xs font-semibold text-forest-700">
          Passo {step + 1} de {steps.length}: {steps[step]}
        </div>
      </div>

      {step === 0 && (
        <div className="grid gap-3">
          {ROLE_CARDS.map((c) => (
            <button
              key={c.role}
              type="button"
              onClick={() => setRole(c.role)}
              className={cn(
                "flex items-start gap-3 rounded-xl border-2 p-4 text-left transition",
                role === c.role
                  ? "border-forest-700 bg-forest-50"
                  : "border-stone-200 hover:border-stone-300",
              )}
            >
              <span
                className={cn(
                  "inline-flex size-10 shrink-0 items-center justify-center rounded-lg",
                  role === c.role ? "bg-forest-800 text-white" : "bg-stone-100 text-stone-600",
                )}
              >
                <c.Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-stone-900">{c.title}</span>
                <span className="mt-0.5 block text-[12.5px] text-stone-500">{c.text}</span>
              </span>
              {role === c.role && <Check className="size-5 text-forest-700" />}
            </button>
          ))}
          <p className="text-xs text-stone-500">
            Agricultores sem smartphone podem ser registados presencialmente por um agente AgroUpp
            numa unidade ou cabine móvel.
          </p>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <Field label="Nome completo" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field
            label="Número de telefone"
            required
            error={digits.length > 4 ? phoneErr : undefined}
          >
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
          </Field>
          <Field label="Email (opcional)">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Palavra-passe" required hint="Mín. 6 caracteres">
              <Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
            </Field>
            <Field
              label="Confirmar"
              required
              error={pw2 && pw !== pw2 ? "Não coincide" : undefined}
            >
              <Input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
            </Field>
          </div>
          <Field
            label={`Documento de identificação (BI)${role === "agent" || role === "transporter" ? "" : " — opcional"}`}
            required={role === "agent" || role === "transporter"}
            hint="Usado apenas para verificação. Não é apresentado publicamente."
          >
            <Input
              value={idDoc}
              onChange={(e) => setIdDoc(e.target.value)}
              placeholder="Ex.: 001234567LN041"
            />
          </Field>
          <div className="grid grid-cols-1 gap-3">
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-stone-300 p-3 text-[12.5px] font-semibold text-stone-600 hover:bg-stone-50">
              {docPhoto ? (
                <img src={docPhoto} alt="" className="size-9 rounded object-cover" />
              ) : (
                <ShieldCheck className="size-6 text-stone-400" />
              )}
              Foto do documento {role === "agent" || role === "transporter" ? "" : "(opcional)"}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={async (e) =>
                  e.target.files?.[0] && setDocPhoto(await compressImage(e.target.files[0], 500))
                }
              />
            </label>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <p className="mb-3 text-[13px] text-stone-600">
            A localização é usada para mostrar produtos próximos, calcular rotas e atribuir agentes.
            A localização exata não é pública.
          </p>
          <LocationPicker value={place} onChange={setPlace} />
        </div>
      )}

      {step === 3 && role === "farmer" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {[
              {
                v: "autonomous" as const,
                t: "Uso autónomo",
                d: "Utilizo a plataforma no meu telemóvel",
                I: Wifi,
              },
              {
                v: "assisted" as const,
                t: "Com agente",
                d: "Quero apoio de um agente AgroUpp",
                I: WifiOff,
              },
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                onClick={() => setAccess(o.v)}
                className={cn(
                  "rounded-xl border-2 p-3 text-left",
                  access === o.v ? "border-forest-700 bg-forest-50" : "border-stone-200",
                )}
              >
                <o.I className="mb-1.5 size-5 text-forest-700" />
                <div className="text-sm font-bold">{o.t}</div>
                <div className="text-xs text-stone-500">{o.d}</div>
              </button>
            ))}
          </div>
          {access === "assisted" && (
            <Field
              label="Agente responsável"
              hint="Se não escolher, é atribuído o agente da sua zona."
            >
              <Select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
                <option value="">Atribuir automaticamente</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.id}) — {a.agent?.zone}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Localização da lavra" required>
            <Input
              value={farmLoc}
              onChange={(e) => setFarmLoc(e.target.value)}
              placeholder="Ex.: lavra junto ao rio, 2 km da aldeia"
            />
          </Field>
          <Field label="Área cultivada">
            <Input
              value={farmArea}
              onChange={(e) => setFarmArea(e.target.value)}
              placeholder="Ex.: 3 ha"
            />
          </Field>
          <Field label="Culturas principais" required>
            <div className="flex flex-wrap gap-2">
              {[
                "Milho",
                "Mandioca",
                "Feijão",
                "Batata-doce",
                "Amendoim",
                "Banana",
                "Tomate",
                "Hortícolas",
              ].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggle(crops, c, setCrops)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[13px] font-semibold",
                    crops.includes(c)
                      ? "border-forest-700 bg-forest-800 text-white"
                      : "border-stone-300 text-stone-700",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </Field>
          <Toggle checked={smart} onChange={setSmart} label="Tenho smartphone com internet" />
        </div>
      )}

      {step === 3 && role === "buyer" && (
        <div className="space-y-3">
          <Field label="Tipo de comprador">
            <Select
              value={buyerKind}
              onChange={(e) => setBuyerKind(e.target.value as typeof buyerKind)}
            >
              <option value="individual">Particular / comerciante</option>
              <option value="retail">Retalho (supermercado, loja)</option>
              <option value="wholesale">Grossista / mercado</option>
              <option value="institutional">Institucional (escola, hospital)</option>
              <option value="processor">Indústria / transformação</option>
            </Select>
          </Field>
          <Field label="Empresa ou instituição (opcional)">
            <Input value={company} onChange={(e) => setCompany(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Pessoa de contacto">
              <Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            </Field>
            <Field label="NIF (opcional)">
              <Input value={nif} onChange={(e) => setNif(e.target.value)} />
            </Field>
          </div>
          <Field label="Produtos de interesse" required>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_LIST.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggle(interests, c, setInterests)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[13px] font-semibold",
                    interests.includes(c)
                      ? "border-forest-700 bg-forest-800 text-white"
                      : "border-stone-300 text-stone-700",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </Field>
        </div>
      )}

      {step === 3 && role === "transporter" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo de transportador">
              <Select value={trKind} onChange={(e) => setTrKind(e.target.value as typeof trKind)}>
                <option value="individual">Individual</option>
                <option value="owner">Proprietário de viatura</option>
                <option value="company">Empresa</option>
              </Select>
            </Field>
            <Field label="Empresa (se aplicável)">
              <Input value={company} onChange={(e) => setCompany(e.target.value)} />
            </Field>
            <Field label="Tipo de veículo" required>
              <Input
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
                placeholder="Ex.: Camião Isuzu NPR"
              />
            </Field>
            <Field label="Capacidade (kg)" required>
              <Input
                type="number"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="3500"
              />
            </Field>
            <Field label="Matrícula" required>
              <Input
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
                placeholder="LN-00-00-AA"
              />
            </Field>
            <div className="flex items-end pb-2">
              <Toggle checked={available} onChange={setAvailable} label="Disponível agora" />
            </div>
          </div>
          <Field label="Documentação disponível">
            <div className="flex flex-wrap gap-2">
              {[
                "Carta de condução profissional",
                "Livrete",
                "Seguro de mercadorias",
                "Alvará de transporte",
              ].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggle(docs, d, setDocs)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[12.5px] font-semibold",
                    docs.includes(d)
                      ? "border-forest-700 bg-forest-800 text-white"
                      : "border-stone-300 text-stone-700",
                  )}
                >
                  {d}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Zonas de atuação (províncias)" required>
            <div className="flex flex-wrap gap-2">
              {PROVINCE_NAMES.slice(0, 8).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => toggle(zones, p, setZones)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-[12.5px] font-semibold",
                    zones.includes(p)
                      ? "border-forest-700 bg-forest-800 text-white"
                      : "border-stone-300 text-stone-700",
                  )}
                >
                  {p}
                </button>
              ))}
            </div>
          </Field>
        </div>
      )}

      {step === 3 && role === "agent" && (
        <div className="space-y-3">
          <Alert tone="info">
            As contas de agente são aprovadas pela equipa AgroUpp após verificação de identidade e
            formação. Até lá, as funções de representação ficam bloqueadas.
          </Alert>
          <Field label="Zona de atuação pretendida" required>
            <Textarea
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              placeholder="Ex.: aldeias de Capaia e arredores"
            />
          </Field>
          <Field label="Unidade de atendimento preferida">
            <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">Sem preferência</option>
              {db.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.id})
                </option>
              ))}
            </Select>
          </Field>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4">
          <div className="rounded-xl bg-stone-50 p-4">
            <div className="text-[13px] text-stone-700">
              Verificação do contacto <b>{phone}</b>
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setCodeSent(true);
                  toast(`SMS simulado enviado. Código de demonstração: ${DEMO_CODE}`, "info");
                }}
              >
                {codeSent ? "Reenviar código" : "Enviar código SMS"}
              </Button>
              <Field label="Código" className="w-32">
                <Input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  maxLength={4}
                  className="font-mono tracking-widest"
                />
              </Field>
              {code === DEMO_CODE && (
                <span className="pb-2 text-xs font-bold text-leaf-700">
                  <Check className="inline size-3.5" /> Contacto verificado
                </span>
              )}
            </div>
            {codeSent && (
              <p className="mt-2 text-[11.5px] text-stone-500">
                Demonstração: o código é {DEMO_CODE}.
              </p>
            )}
          </div>
          <label className="flex items-start gap-2 text-[13px] text-stone-700">
            <input
              type="checkbox"
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              className="mt-0.5 size-4 accent-forest-700"
            />
            <span>
              Li e aceito os{" "}
              <button
                type="button"
                className="font-semibold text-forest-700 underline"
                onClick={() => setPolicy("terms")}
              >
                Termos e Condições
              </button>{" "}
              e a{" "}
              <button
                type="button"
                className="font-semibold text-forest-700 underline"
                onClick={() => setPolicy("privacy")}
              >
                Política de Privacidade
              </button>
              .
            </span>
          </label>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-forest-100 bg-forest-50/60 p-3 text-[13px] text-forest-900">
            Último passo: a fotografia de perfil é obrigatória. Aparece no seu perfil, nas
            conversas, pedidos e negociações, e ajuda os agentes a confirmar a sua identidade.
          </div>
          <SinglePhotoField
            value={photo}
            onChange={setPhoto}
            shape="circle"
            facing="user"
            label="Fotografia de perfil"
            cameraTitle="Tirar fotografia de perfil"
            hint="Tire uma fotografia agora com a câmara ou escolha uma da galeria. Rosto visível, de frente e com boa luz."
            required
          />
          {!photo && (
            <p className="text-center text-[12px] text-stone-500">
              Sem fotografia não é possível concluir o registo.
            </p>
          )}
        </div>
      )}

      <div className="mt-6">
        {step < 5 ? (
          <Button
            block
            size="lg"
            iconRight={<ArrowRight className="size-4" />}
            disabled={!validStep}
            onClick={() => setStep(step + 1)}
          >
            Continuar
          </Button>
        ) : (
          <Button
            block
            size="lg"
            icon={<Check className="size-4" />}
            disabled={!validStep}
            onClick={submit}
          >
            Criar conta
          </Button>
        )}
      </div>
      <Modal
        open={!!policy}
        onClose={() => setPolicy(null)}
        title={policy === "terms" ? "Termos e Condições" : "Política de Privacidade"}
      >
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-stone-700">
          {policy === "terms" ? db.settings.policies.terms : db.settings.policies.privacy}
        </p>
      </Modal>
    </div>
  );
}
