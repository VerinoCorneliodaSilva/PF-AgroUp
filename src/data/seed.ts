import type {
  AgentDevice,
  Category,
  Conversation,
  DB,
  FeeSnapshot,
  LogEntry,
  Message,
  Notification,
  Order,
  OrderEvent,
  Place,
  Product,
  Settings,
  Stop,
  Ticket,
  Transport,
  TransportStatus,
  Unit,
  User,
  WalletTx,
  Withdrawal,
  WithdrawalStatus,
} from "./types";
import { buildRoute, nearestLabel, pointAlong, routeLengthKm } from "./geo";
import { computeFinance } from "../store/selectors";

export const DB_VERSION = 4;
const H = 3600_000;
const D = 24 * H;

// Simulated payment entity (prototype only — not a real Multicaixa entity).
export const PAY_ENTITY = "11 223";
export const QR_MAX_AMOUNT = 50000;

export function paymentReferenceFor(orderId: string) {
  const n = Number(orderId.replace(/\D/g, "")) || 0;
  const digits = `${String(n).padStart(6, "0")}${String((n * 37 + 11) % 1000).padStart(3, "0")}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
}

export function formatIban(iban: string) {
  return iban
    .replace(/\s/g, "")
    .toUpperCase()
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

export const ALL_PERMISSIONS = [
  "Gerir utilizadores",
  "Aprovar verificações",
  "Gerir agentes e unidades",
  "Configurar taxas e regras",
  "Ver finanças",
  "Gerir apoio ao cliente",
  "Registar agricultores",
  "Publicar em representação",
  "Registar decisões comunicadas pelo agricultor",
  "Trabalhar offline",
  "Publicar produtos próprios",
  "Confirmar ou rejeitar pedidos",
  "Criar pedidos",
  "Negociar condições",
  "Solicitar transporte",
  "Enviar propostas de transporte",
  "Atualizar viagem e localização",
  "Confirmar receção",
];

export function defaultSettings(now: number): Settings {
  return {
    saleCommissionPct: 5,
    servicePayer: "buyer",
    transportFeePct: 8,
    agentCommissionPct: 1.5,
    minOrderValue: 5000,
    negotiation: {
      maxRounds: 4,
      proposalExpiryHours: 48,
      farmerFinalConfirmation: true,
      allowConcurrentOrders: true,
      agentEscalationHours: 12,
    },
    categories: [
      { name: "Cereais", units: ["saco 50 kg", "saco 25 kg", "kg", "tonelada"], active: true },
      { name: "Tubérculos", units: ["saco 50 kg", "caixa 20 kg", "kg"], active: true },
      { name: "Leguminosas", units: ["saco 50 kg", "saco 25 kg", "kg"], active: true },
      { name: "Hortícolas", units: ["caixa 20 kg", "caixa 10 kg", "molho", "kg"], active: true },
      { name: "Frutas", units: ["cacho", "caixa 20 kg", "kg"], active: true },
      { name: "Produtos diversos", units: ["unidade", "kg", "litro"], active: true },
    ],
    regions: [
      { province: "Lunda Norte", municipality: "Lucapa", active: true, pilot: true },
      { province: "Lunda Norte", municipality: "Chitato (Dundo)", active: true, pilot: false },
      { province: "Lunda Sul", municipality: "Saurimo", active: true, pilot: false },
      { province: "Malanje", municipality: "Malanje", active: true, pilot: false },
      { province: "Luanda", municipality: "Luanda", active: false, pilot: false },
    ],
    notifications: {
      sms: true,
      push: true,
      email: false,
      orderStatus: true,
      transportStatus: true,
    },
    permissions: {
      admin: [
        "Gerir utilizadores",
        "Aprovar verificações",
        "Gerir agentes e unidades",
        "Configurar taxas e regras",
        "Ver finanças",
        "Gerir apoio ao cliente",
      ],
      agent: [
        "Registar agricultores",
        "Publicar em representação",
        "Registar decisões comunicadas pelo agricultor",
        "Trabalhar offline",
        "Negociar condições",
      ],
      farmer: [
        "Publicar produtos próprios",
        "Confirmar ou rejeitar pedidos",
        "Negociar condições",
        "Solicitar transporte",
      ],
      buyer: ["Criar pedidos", "Negociar condições", "Solicitar transporte", "Confirmar receção"],
      transporter: ["Enviar propostas de transporte", "Atualizar viagem e localização"],
    },
    policies: {
      terms:
        "O AgroUpp é uma plataforma de intermediação entre agricultores, compradores, agentes e transportadores. A criação de conta é gratuita para agricultores. A venda só é considerada confirmada após aceitação expressa do agricultor (diretamente ou comunicada ao agente responsável). As taxas de serviço aplicam-se apenas a vendas concluídas e são apresentadas de forma transparente antes da confirmação.",
      privacy:
        "Os dados pessoais (telefone, documento de identificação, localização exata) não são apresentados publicamente. O contacto telefónico só é partilhado quando o titular autoriza ou quando existe um pedido confirmado entre as partes. Os agentes acedem apenas aos dados dos agricultores que representam.",
      updatedAt: now - 30 * D,
    },
    staff: [
      { id: "ADM-000001", name: "Ana Domingos", role: "Coordenação de operações" },
      { id: "STF-02", name: "Nelson Kiala", role: "Apoio ao cliente" },
      { id: "STF-03", name: "Joana Lemos", role: "Financeiro" },
      { id: "STF-04", name: "Rui Cambuta", role: "Logística e transportes" },
      { id: "STF-05", name: "Marta Nzinga", role: "Rede de agentes" },
    ],
    wallet: { transferFee: 500, transferMin: 5000 },
  };
}

export function emptyDevice(now: number): AgentDevice {
  return { online: true, failNextSync: false, lastSyncAt: now, queue: [], drafts: [], syncLog: [] };
}

export function createSeed(now: number): DB {
  const ago = (days: number, hours = 0) => Math.round(now - days * D - hours * H);
  const day = (offsetDays: number) => new Date(now + offsetDays * D).toISOString().slice(0, 10);
  const place = (
    province: string,
    municipality: string,
    commune: string,
    locality: string,
    lat: number,
    lng: number,
    address?: string,
  ): Place => ({
    province,
    municipality,
    commune,
    locality,
    lat,
    lng,
    address,
    gpsSource: "map",
  });
  const P = {
    fucauma: place(
      "Lunda Norte",
      "Lucapa",
      "Lucapa",
      "Fucaúma",
      -8.352,
      20.822,
      "Junto ao largo da aldeia",
    ),
    fucaumaA: place(
      "Lunda Norte",
      "Lucapa",
      "Lucapa",
      "Fucaúma",
      -8.3465,
      20.8312,
      "Lavra a 1 km do largo, estrada para o rio",
    ),
    fucaumaB: place(
      "Lunda Norte",
      "Lucapa",
      "Lucapa",
      "Fucaúma",
      -8.3588,
      20.8146,
      "Casa de adobe junto à escola primária",
    ),
    fucaumaC: place(
      "Lunda Norte",
      "Lucapa",
      "Lucapa",
      "Fucaúma",
      -8.3612,
      20.8301,
      "Lavra junto ao caminho de Calonda",
    ),
    lucapa: place(
      "Lunda Norte",
      "Lucapa",
      "Lucapa",
      "Lucapa Sede",
      -8.4197,
      20.7447,
      "Rua principal, perto do mercado municipal",
    ),
    lucapaB: place(
      "Lunda Norte",
      "Lucapa",
      "Lucapa",
      "Bairro do Aeroporto",
      -8.4105,
      20.7372,
      "Lavras atrás do bairro",
    ),
    camissombo: place(
      "Lunda Norte",
      "Lucapa",
      "Camissombo",
      "Camissombo Sede",
      -8.135,
      20.648,
      "Horta junto ao riacho",
    ),
    xacassau: place(
      "Lunda Norte",
      "Lucapa",
      "Xá-Cassau",
      "Xá-Cassau Sede",
      -8.626,
      20.878,
      "Estrada para Lucapa, km 3",
    ),
    dundo: place(
      "Lunda Norte",
      "Chitato (Dundo)",
      "Dundo",
      "Dundo Centro",
      -7.3725,
      20.8333,
      "Armazém no Bairro Sassamba",
    ),
    saurimo: place(
      "Lunda Sul",
      "Saurimo",
      "Saurimo",
      "Saurimo Centro",
      -9.6608,
      20.3916,
      "Avenida principal",
    ),
    malanje: place(
      "Malanje",
      "Malanje",
      "Malanje",
      "Mercado Central",
      -9.5402,
      16.341,
      "Mercado Central de Malanje, armazém 4",
    ),
    luanda: place("Luanda", "Luanda", "Ingombota", "Escritório (demo)", -8.8383, 13.2344),
  };
  const stop = (p: Place, label: string): Stop => ({
    label,
    province: p.province,
    municipality: p.municipality,
    lat: p.lat,
    lng: p.lng,
  });

  const assetBase = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  // Every non-admin account has a profile photo (demonstration portraits).
  const u = (o: Partial<User> & Pick<User, "id" | "role" | "name" | "phone" | "place">): User => ({
    password: "demo1234",
    status: "active",
    verification: "verified",
    createdAt: ago(120),
    lastActiveAt: ago(0, 3),
    sharePhone: true,
    photo: o.role === "admin" ? undefined : `${assetBase}images/avatars/${o.id.toLowerCase()}.jpg`,
    ...o,
  });

  const users: User[] = [
    u({
      id: "ADM-000001",
      role: "admin",
      name: "Ana Domingos",
      title: "Coordenadora de Operações",
      phone: "+244 912 000 001",
      email: "admin@agroupp.ao",
      place: P.luanda,
      createdAt: ago(170),
      password: "admin1234",
    }),
    u({
      id: "AG-000027",
      role: "agent",
      name: "Carlos Mucanda",
      phone: "+244 923 410 027",
      email: "carlos.mucanda@agroupp.ao",
      place: P.fucauma,
      idDocument: "BI 00••••••LN042",
      createdAt: ago(160),
      lastActiveAt: ago(0, 1),
      agent: { unitId: "UNI-0001", zone: "Fucaúma e aldeias num raio de 15 km" },
    }),
    u({
      id: "AG-000031",
      role: "agent",
      name: "Teresa Kalunga",
      phone: "+244 924 310 031",
      place: P.lucapa,
      idDocument: "BI 00••••••LN051",
      createdAt: ago(130),
      lastActiveAt: ago(0, 5),
      agent: { unitId: "UNI-0002", zone: "Lucapa Sede, Camissombo e Capaia (rota semanal)" },
    }),
    u({
      id: "AG-000035",
      role: "agent",
      name: "Mateus Txissola",
      phone: "+244 931 220 035",
      place: P.xacassau,
      idDocument: "BI 00••••••LN077",
      status: "pending",
      verification: "pending",
      createdAt: ago(4),
      lastActiveAt: ago(3),
      agent: { unitId: "UNI-0003", zone: "Xá-Cassau" },
    }),
    u({
      id: "AGR-000145",
      role: "farmer",
      name: "João Manuel",
      phone: "+244 927 145 000",
      place: P.fucaumaA,
      idDocument: "BI 00••••••LN113",
      createdAt: ago(150),
      lastActiveAt: ago(1),
      registeredBy: "AG-000027",
      sharePhone: false,
      farmer: {
        accessType: "assisted",
        agentId: "AG-000027",
        farmLocation: "Lavra junto ao rio Chicapa, Fucaúma",
        farmArea: "4 ha",
        crops: ["Milho", "Mandioca"],
        hasSmartphone: false,
        representation: {
          allowPublish: true,
          allowNegotiationRelay: true,
          allowPhoneShare: false,
          consentMethod: "Presencial, com assinatura",
          consentAt: ago(150),
        },
      },
    }),
    u({
      id: "AGR-000146",
      role: "farmer",
      name: "Maria Cassule",
      phone: "+244 929 146 000",
      place: P.fucaumaB,
      createdAt: ago(145),
      lastActiveAt: ago(2),
      registeredBy: "AG-000027",
      sharePhone: false,
      farmer: {
        accessType: "assisted",
        agentId: "AG-000027",
        farmLocation: "Lavra atrás da escola primária de Fucaúma",
        farmArea: "2,5 ha",
        crops: ["Feijão", "Amendoim"],
        hasSmartphone: false,
        representation: {
          allowPublish: true,
          allowNegotiationRelay: true,
          allowPhoneShare: false,
          consentMethod: "Presencial, com impressão digital",
          consentAt: ago(145),
        },
      },
    }),
    u({
      id: "AGR-000151",
      role: "farmer",
      name: "Domingos Samakaka",
      phone: "+244 923 151 000",
      email: "domingos.samakaka@gmail.com",
      place: P.lucapaB,
      createdAt: ago(135),
      lastActiveAt: ago(0, 1),
      farmer: {
        accessType: "autonomous",
        farmLocation: "Lavras atrás do Bairro do Aeroporto, Lucapa",
        farmArea: "3 ha",
        crops: ["Batata-doce", "Banana"],
        hasSmartphone: true,
        representation: {
          allowPublish: false,
          allowNegotiationRelay: false,
          allowPhoneShare: true,
        },
      },
    }),
    u({
      id: "AGR-000158",
      role: "farmer",
      name: "Rosa Tchimbili",
      phone: "+244 926 158 000",
      place: P.camissombo,
      createdAt: ago(115),
      lastActiveAt: ago(5),
      registeredBy: "AG-000031",
      sharePhone: true,
      farmer: {
        accessType: "assisted",
        agentId: "AG-000031",
        farmLocation: "Horta junto ao riacho de Camissombo",
        farmArea: "1,2 ha",
        crops: ["Tomate", "Hortícolas"],
        hasSmartphone: false,
        representation: {
          allowPublish: true,
          allowNegotiationRelay: true,
          allowPhoneShare: true,
          consentMethod: "Presencial, com assinatura",
          consentAt: ago(115),
        },
      },
    }),
    u({
      id: "AGR-000162",
      role: "farmer",
      name: "Pedro Muacassange",
      phone: "+244 932 162 000",
      place: P.xacassau,
      createdAt: ago(110),
      lastActiveAt: ago(0, 20),
      farmer: {
        accessType: "autonomous",
        farmLocation: "Estrada Xá-Cassau – Lucapa, km 3",
        farmArea: "6 ha",
        crops: ["Mandioca", "Milho"],
        hasSmartphone: true,
        representation: {
          allowPublish: false,
          allowNegotiationRelay: false,
          allowPhoneShare: true,
        },
      },
    }),
    u({
      id: "AGR-000170",
      role: "farmer",
      name: "Luísa Nhanga",
      phone: "+244 928 170 000",
      place: P.fucaumaC,
      status: "active",
      verification: "pending",
      createdAt: ago(2),
      lastActiveAt: ago(2),
      registeredBy: "AG-000027",
      sharePhone: false,
      farmer: {
        accessType: "assisted",
        agentId: "AG-000027",
        farmLocation: "Lavra junto ao caminho de Calonda",
        farmArea: "1,5 ha",
        crops: ["Batata-doce"],
        hasSmartphone: false,
        representation: {
          allowPublish: true,
          allowNegotiationRelay: true,
          allowPhoneShare: false,
          consentMethod: "Presencial, com assinatura",
          consentAt: ago(2),
        },
      },
    }),
    u({
      id: "BUY-000034",
      role: "buyer",
      name: "Mercado Central",
      phone: "+244 922 034 000",
      email: "compras@mercadocentral-mlj.ao",
      place: P.malanje,
      createdAt: ago(140),
      buyer: {
        kind: "wholesale",
        company: "Mercado Central de Malanje, Lda",
        contactPerson: "Helena Baptista",
        nif: "5417••••••",
        interests: ["Cereais", "Leguminosas", "Tubérculos"],
      },
    }),
    u({
      id: "BUY-000038",
      role: "buyer",
      name: "Supermercado Kambamba",
      phone: "+244 925 038 000",
      email: "kambamba.saurimo@gmail.com",
      place: P.saurimo,
      createdAt: ago(130),
      buyer: {
        kind: "retail",
        company: "Kambamba Comércio Geral",
        contactPerson: "Osvaldo Mutombo",
        interests: ["Hortícolas", "Frutas", "Cereais"],
      },
    }),
    u({
      id: "BUY-000041",
      role: "buyer",
      name: "Cantina Escolar de Lucapa",
      phone: "+244 923 041 000",
      place: P.lucapa,
      createdAt: ago(125),
      buyer: {
        kind: "institutional",
        company: "Programa de Merenda Escolar — Lucapa",
        contactPerson: "Celeste Muondo",
        interests: ["Tubérculos", "Leguminosas", "Hortícolas"],
      },
    }),
    u({
      id: "BUY-000044",
      role: "buyer",
      name: "Armindo Félix",
      phone: "+244 934 044 000",
      place: P.dundo,
      createdAt: ago(118),
      buyer: {
        kind: "individual",
        contactPerson: "Armindo Félix",
        interests: ["Frutas", "Tubérculos"],
      },
    }),
    u({
      id: "TR-000018",
      role: "transporter",
      name: "António Kapalo",
      phone: "+244 923 018 000",
      place: P.lucapa,
      createdAt: ago(150),
      lastActiveAt: ago(0, 0.2),
      transporter: {
        kind: "owner",
        vehicleType: "Camião Mitsubishi Canter",
        capacityKg: 5000,
        plate: "LN-18-42-AK",
        documents: ["Carta de condução profissional", "Livrete", "Seguro de mercadorias"],
        available: true,
        zones: ["Lunda Norte", "Malanje", "Lunda Sul"],
      },
    }),
    u({
      id: "TR-000021",
      role: "transporter",
      name: "Transportes Lunda, Lda",
      phone: "+244 922 021 000",
      email: "operacoes@translunda.ao",
      place: P.dundo,
      createdAt: ago(140),
      transporter: {
        kind: "company",
        company: "Transportes Lunda, Lda — resp. Gaspar Muteka",
        vehicleType: "Camião Volvo FL",
        capacityKg: 12000,
        plate: "LN-21-07-TL",
        documents: ["Alvará de transporte", "Livrete", "Seguro de frota"],
        available: true,
        zones: ["Lunda Norte", "Lunda Sul", "Malanje", "Luanda"],
      },
    }),
    u({
      id: "TR-000025",
      role: "transporter",
      name: "Bento Sachilombo",
      phone: "+244 935 025 000",
      place: P.lucapa,
      createdAt: ago(100),
      transporter: {
        kind: "individual",
        vehicleType: "Carrinha Toyota Hilux",
        capacityKg: 1200,
        plate: "LN-25-63-BS",
        documents: ["Carta de condução", "Livrete"],
        available: true,
        zones: ["Lunda Norte"],
      },
    }),
  ];
  const userById = (id: string) => users.find((x) => x.id === id)!;

  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
  const img = (n: string) => `${base}images/${n}.jpg`;
  const pr = (
    o: Partial<Product> &
      Pick<
        Product,
        | "id"
        | "farmerId"
        | "name"
        | "category"
        | "unit"
        | "unitWeightKg"
        | "quantityTotal"
        | "price"
        | "createdAt"
      >,
  ): Product => {
    const farmer = userById(o.farmerId);
    return {
      agentId: farmer.farmer?.agentId,
      publishedBy: farmer.farmer?.agentId ?? o.farmerId,
      variety: "",
      description: "",
      negotiable: true,
      availability: "immediate",
      harvestDate: day(-20),
      condition: "Seco",
      quality: "1.ª qualidade",
      storage: "Armazém de adobe, sacos sobre estrados",
      place: farmer.place,
      pickupPoint: farmer.place.address ?? farmer.place.locality,
      photos: [],
      demoPhoto: true,
      status: "active",
      updatedAt: o.createdAt,
      ...o,
    };
  };

  const products: Product[] = [
    pr({
      id: "PRD-000102",
      farmerId: "AGR-000145",
      name: "Milho amarelo",
      category: "Cereais",
      variety: "Milho amarelo de ciclo médio",
      description:
        "Milho amarelo seco ao sol e debulhado, ensacado em sacos de ráfia novos de 50 kg. Grão limpo, sem gorgulho, colheita da época principal.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 30,
      price: 12500,
      harvestDate: day(-25),
      condition: "Seco e debulhado",
      pickupPoint: "Unidade AgroUpp de Fucaúma (demo)",
      photos: [img("milho")],
      createdAt: ago(12),
    }),
    pr({
      id: "PRD-000108",
      farmerId: "AGR-000145",
      name: "Mandioca seca (bombó)",
      category: "Tubérculos",
      variety: "Mandioca doce, demolhada e seca",
      description: "Bombó seco ao sol durante 6 dias, pronto para moagem. Peças limpas, sem bolor.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 40,
      price: 9000,
      harvestDate: day(-14),
      condition: "Seco ao sol",
      pickupPoint: "Unidade AgroUpp de Fucaúma (demo)",
      photos: [img("mandioca")],
      createdAt: ago(6),
    }),
    pr({
      id: "PRD-000110",
      farmerId: "AGR-000146",
      name: "Feijão manteiga",
      category: "Leguminosas",
      variety: "Feijão manteiga (creme)",
      description: "Feijão manteiga limpo e escolhido à mão, seco ao sol. Ensacado há uma semana.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 25,
      price: 42000,
      harvestDate: day(-30),
      condition: "Seco, escolhido",
      photos: [img("feijao")],
      createdAt: ago(9),
    }),
    pr({
      id: "PRD-000111",
      farmerId: "AGR-000146",
      name: "Amendoim descascado",
      category: "Leguminosas",
      variety: "Amendoim vermelho",
      description: "Amendoim descascado manualmente, grão médio, sem humidade.",
      unit: "saco 25 kg",
      unitWeightKg: 25,
      quantityTotal: 15,
      price: 27500,
      harvestDate: day(-40),
      condition: "Seco, descascado",
      photos: [img("amendoim")],
      createdAt: ago(8),
    }),
    pr({
      id: "PRD-000114",
      farmerId: "AGR-000151",
      name: "Batata-doce",
      category: "Tubérculos",
      variety: "Batata-doce de casca roxa",
      description:
        "Batata-doce de casca roxa e polpa amarela, calibre médio a grande. Colhida esta semana.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 60,
      price: 8500,
      harvestDate: day(-4),
      condition: "Fresca",
      storage: "Sombra ventilada, sacos de ráfia",
      photos: [img("batata-doce")],
      createdAt: ago(5),
    }),
    pr({
      id: "PRD-000115",
      farmerId: "AGR-000151",
      name: "Banana pão",
      category: "Frutas",
      variety: "Banana pão (plátano)",
      description:
        "Cachos de banana pão verdes, cerca de 15 kg por cacho. Ideal para cozinhar ou maturar no destino.",
      unit: "cacho",
      unitWeightKg: 15,
      quantityTotal: 80,
      price: 3500,
      harvestDate: day(-2),
      condition: "Verde, para maturação",
      storage: "Sombra, sobre folhas de bananeira",
      photos: [img("banana")],
      createdAt: ago(4),
    }),
    pr({
      id: "PRD-000117",
      farmerId: "AGR-000158",
      name: "Tomate",
      category: "Hortícolas",
      variety: "Tomate redondo",
      description:
        "Tomate maduro e firme, colhido há 2 dias. Produto perecível: recolha recomendada até 5 dias.",
      unit: "caixa 20 kg",
      unitWeightKg: 20,
      quantityTotal: 45,
      price: 9500,
      harvestDate: day(-2),
      condition: "Fresco, perecível",
      storage: "Caixas à sombra, local ventilado",
      photos: [img("tomate")],
      createdAt: ago(3),
    }),
    pr({
      id: "PRD-000118",
      farmerId: "AGR-000158",
      name: "Couve e gimboa",
      category: "Hortícolas",
      variety: "Couve-galega e gimboa",
      description:
        "Molhos de couve e gimboa embalados em caixas de 10 kg. Colheita contínua, entrega fresca.",
      unit: "caixa 10 kg",
      unitWeightKg: 10,
      quantityTotal: 40,
      price: 4500,
      harvestDate: day(-1),
      condition: "Fresco, perecível",
      storage: "Sombra húmida",
      photos: [img("horticolas")],
      createdAt: ago(2),
    }),
    pr({
      id: "PRD-000120",
      farmerId: "AGR-000162",
      name: "Mandioca fresca",
      category: "Tubérculos",
      variety: "Mandioca de mesa",
      description:
        "Raízes de mandioca frescas, arrancadas no dia da recolha para garantir frescura.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 100,
      price: 6000,
      harvestDate: day(-1),
      condition: "Fresca (arranque no dia)",
      storage: "Na terra até à recolha",
      photos: [img("mandioca")],
      createdAt: ago(15),
    }),
    pr({
      id: "PRD-000121",
      farmerId: "AGR-000162",
      name: "Milho branco",
      category: "Cereais",
      variety: "Milho branco local",
      description:
        "Colheita prevista para a próxima semana. Aceita reservas para entrega a partir da data indicada.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 50,
      price: 11500,
      availability: "scheduled",
      availableFrom: day(10),
      harvestDate: day(7),
      condition: "Em secagem (colheita prevista)",
      photos: [img("milho")],
      createdAt: ago(1, 4),
    }),
    // Historic, fully sold
    pr({
      id: "PRD-000081",
      farmerId: "AGR-000145",
      name: "Milho amarelo",
      category: "Cereais",
      variety: "Milho amarelo",
      description: "Milho seco, campanha anterior.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 50,
      price: 11800,
      photos: [img("milho")],
      createdAt: ago(158),
    }),
    pr({
      id: "PRD-000085",
      farmerId: "AGR-000146",
      name: "Feijão catarino",
      category: "Leguminosas",
      variety: "Feijão catarino",
      description: "Feijão catarino escolhido.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 20,
      price: 40000,
      photos: [img("feijao")],
      createdAt: ago(130),
    }),
    pr({
      id: "PRD-000088",
      farmerId: "AGR-000151",
      name: "Batata-doce",
      category: "Tubérculos",
      variety: "Batata-doce roxa",
      description: "Batata-doce fresca.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 40,
      price: 8000,
      condition: "Fresca",
      photos: [img("batata-doce")],
      createdAt: ago(115),
    }),
    pr({
      id: "PRD-000092",
      farmerId: "AGR-000158",
      name: "Tomate",
      category: "Hortícolas",
      variety: "Tomate redondo",
      description: "Tomate fresco.",
      unit: "caixa 20 kg",
      unitWeightKg: 20,
      quantityTotal: 30,
      price: 9000,
      condition: "Fresco",
      photos: [img("tomate")],
      createdAt: ago(78),
    }),
    pr({
      id: "PRD-000095",
      farmerId: "AGR-000146",
      name: "Amendoim descascado",
      category: "Leguminosas",
      variety: "Amendoim vermelho",
      description: "Amendoim descascado.",
      unit: "saco 25 kg",
      unitWeightKg: 25,
      quantityTotal: 12,
      price: 26000,
      photos: [img("amendoim")],
      createdAt: ago(50),
    }),
    pr({
      id: "PRD-000098",
      farmerId: "AGR-000162",
      name: "Mandioca fresca",
      category: "Tubérculos",
      variety: "Mandioca de mesa",
      description: "Mandioca fresca.",
      unit: "saco 50 kg",
      unitWeightKg: 50,
      quantityTotal: 60,
      price: 5800,
      condition: "Fresca",
      photos: [img("mandioca")],
      createdAt: ago(40),
    }),
    pr({
      id: "PRD-000099",
      farmerId: "AGR-000151",
      name: "Banana pão",
      category: "Frutas",
      variety: "Banana pão",
      description: "Cachos verdes.",
      unit: "cacho",
      unitWeightKg: 15,
      quantityTotal: 50,
      price: 3200,
      condition: "Verde",
      photos: [img("banana")],
      createdAt: ago(24),
    }),
  ];
  const productById = (id: string) => products.find((p) => p.id === id)!;

  const fees: FeeSnapshot = {
    saleCommissionPct: 5,
    servicePayer: "buyer",
    transportFeePct: 8,
    agentCommissionPct: 1.5,
  };
  const orders: Order[] = [];
  const transports: Transport[] = [];
  const conversations: Conversation[] = [];
  const messages: Message[] = [];
  const notifications: Notification[] = [];
  const logs: LogEntry[] = [];
  let cnv = 0;
  let msg = 0;
  let ntf = 0;
  let lg = 0;

  const addConv = (
    participants: string[],
    context: Conversation["context"],
    at: number,
    title?: string,
  ) => {
    const id = `CNV-${String(++cnv).padStart(6, "0")}`;
    conversations.push({ id, participants, context, title, createdAt: at, updatedAt: at });
    return id;
  };
  const addMsg = (
    conversationId: string,
    senderId: string,
    text: string,
    at: number,
    read = true,
    relayFor?: string,
  ) => {
    const conv = conversations.find((c) => c.id === conversationId)!;
    messages.push({
      id: `MSG-${String(++msg).padStart(6, "0")}`,
      conversationId,
      senderId,
      text,
      at,
      readBy: read ? [...conv.participants] : [senderId],
      relayFor,
    });
    conv.updatedAt = Math.max(conv.updatedAt, at);
  };
  const addNtf = (
    userId: string,
    n: Omit<Notification, "id" | "userId" | "read"> & { read?: boolean },
  ) => {
    notifications.push({ id: `NTF-${String(++ntf).padStart(6, "0")}`, userId, read: false, ...n });
  };
  const addLog = (
    at: number,
    actorId: string,
    action: string,
    description: string,
    refs: LogEntry["refs"],
  ) => {
    logs.push({
      id: `LOG-${String(++lg).padStart(6, "0")}`,
      at,
      actorId,
      action,
      description,
      refs,
    });
  };

  // ---------- Historic completed orders ----------
  type Hist = [string, string, string, number, number, number, "own" | "agroupp", string?, number?];
  const hist: Hist[] = [
    ["ORD-000021", "PRD-000081", "BUY-000034", 20, 11800, 150, "agroupp", "TR-000018", 160000],
    ["ORD-000023", "PRD-000081", "BUY-000041", 10, 11500, 140, "own"],
    ["ORD-000025", "PRD-000085", "BUY-000038", 12, 40000, 125, "agroupp", "TR-000021", 95000],
    ["ORD-000027", "PRD-000088", "BUY-000044", 15, 8000, 110, "agroupp", "TR-000025", 45000],
    ["ORD-000029", "PRD-000081", "BUY-000038", 20, 11800, 100, "agroupp", "TR-000021", 95000],
    ["ORD-000031", "PRD-000088", "BUY-000038", 25, 8000, 85, "agroupp", "TR-000021", 100000],
    ["ORD-000033", "PRD-000092", "BUY-000041", 10, 9000, 72, "own"],
    ["ORD-000034", "PRD-000085", "BUY-000034", 8, 40000, 65, "agroupp", "TR-000018", 150000],
    ["ORD-000036", "PRD-000092", "BUY-000044", 20, 9000, 55, "agroupp", "TR-000025", 40000],
    ["ORD-000037", "PRD-000095", "BUY-000041", 12, 26000, 45, "own"],
    ["ORD-000039", "PRD-000098", "BUY-000034", 40, 5800, 35, "agroupp", "TR-000018", 170000],
    ["ORD-000040", "PRD-000098", "BUY-000044", 20, 5800, 28, "own"],
    ["ORD-000042", "PRD-000099", "BUY-000038", 30, 3200, 20, "agroupp", "TR-000021", 90000],
    ["ORD-000043", "PRD-000099", "BUY-000041", 20, 3200, 14, "own"],
    ["ORD-000044", "PRD-000120", "BUY-000041", 15, 6000, 8, "own"],
  ];
  let trpN = 0;
  const nextTrp = () => `TRP-${String(++trpN).padStart(6, "0")}`;

  hist.forEach(([id, productId, buyerId, qty, price, daysAgo, mode, trId, trAmount], i) => {
    const p = productById(productId);
    const buyer = userById(buyerId);
    const created = ago(daysAgo, 5);
    const confirmed = created + 20 * H;
    const completed = created + (mode === "agroupp" ? 3.2 : 1.8) * D;
    const agentId = p.agentId;
    const decider = agentId ?? p.farmerId;
    const events: OrderEvent[] = [
      {
        at: created,
        by: buyerId,
        status: "awaiting_farmer",
        text: `Pedido enviado: ${qty} × ${p.unit} a ${price.toLocaleString("pt-PT")} Kz`,
      },
      {
        at: confirmed,
        by: p.farmerId,
        status: "confirmed",
        text: "Venda confirmada pelo agricultor",
        via: agentId,
      },
    ];
    const order: Order = {
      id,
      productId,
      farmerId: p.farmerId,
      buyerId,
      agentId,
      quantity: qty,
      unitPrice: price,
      listPrice: p.price,
      agreedQuantity: qty,
      agreedUnitPrice: price,
      conditions: "Produto ensacado, pagamento na entrega",
      desiredDate: new Date(completed).toISOString().slice(0, 10),
      notes: "",
      transportMode: mode,
      destination: stop(buyer.place, buyer.buyer?.company ?? buyer.name),
      proposals: [],
      status: "completed",
      chatOpen: true,
      events,
      contactAttempts: [],
      delivery: {
        quantity: qty,
        condition: "Bom estado",
        date: new Date(completed).toISOString().slice(0, 10),
        notes: "Recebido conforme combinado.",
        by: buyerId,
        at: completed,
      },
      rating: {
        farmer: i % 3 === 0 ? 4 : 5,
        transporter: mode === "agroupp" ? (i % 4 === 1 ? 4 : 5) : undefined,
      },
      payment: daysAgo > 25 ? "paid" : daysAgo > 12 ? "manual_confirmed" : "pending",
      fees,
      createdAt: created,
      updatedAt: completed,
      confirmedAt: confirmed,
      completedAt: completed,
    };
    if (mode === "agroupp" && trId && trAmount) {
      const tid = nextTrp();
      const origin = stop(p.place, `${p.place.locality}, ${p.place.municipality}`);
      const dest = order.destination;
      const route = buildRoute(origin, dest);
      const pickup = confirmed + 1 * D;
      const tr = userById(trId);
      const t: Transport = {
        id: tid,
        orderId: id,
        requestedBy: buyerId,
        origin,
        destination: dest,
        route,
        distanceKm: routeLengthKm(route),
        pickupDate: new Date(pickup).toISOString().slice(0, 10),
        cargoType:
          p.category === "Hortícolas" || p.category === "Frutas"
            ? "Carga perecível"
            : "Carga seca ensacada",
        quantityLabel: `${qty} × ${p.unit}`,
        weightKg: qty * p.unitWeightKg,
        payer: "buyer",
        conditions: "Carga e descarga pelo transportador",
        offers: [
          {
            id: `OFR-${tid.slice(4)}`,
            transporterId: trId,
            amount: trAmount,
            vehicle: `${tr.transporter!.vehicleType} (${tr.transporter!.plate})`,
            pickupDate: new Date(pickup).toISOString().slice(0, 10),
            note: "",
            lastBy: "transporter",
            status: "selected",
            history: [{ by: trId, side: "transporter", amount: trAmount, at: confirmed + 3 * H }],
            createdAt: confirmed + 3 * H,
          },
        ],
        declinedBy: [],
        transporterId: trId,
        finalAmount: trAmount,
        status: "completed",
        progress: 100,
        simRunning: false,
        pings: [],
        events: [
          {
            at: confirmed + 6 * H,
            by: trId,
            status: "confirmed",
            text: "Transporte confirmado pelo transportador",
          },
          { at: pickup, by: p.farmerId, status: "picked_up", text: "Recolha confirmada na origem" },
          {
            at: completed - 2 * H,
            by: trId,
            status: "delivered",
            text: "Entrega confirmada no destino",
          },
          {
            at: completed,
            by: buyerId,
            status: "completed",
            text: "Receção confirmada pelo comprador — viagem concluída",
          },
        ],
        pickupAt: pickup,
        startedAt: pickup + H,
        createdAt: created,
        updatedAt: completed,
      };
      transports.push(t);
      order.transportId = tid;
      events.push({
        at: confirmed + 6 * H,
        by: trId,
        status: "awaiting_transport",
        text: `Transporte confirmado: ${tr.name} — ${trAmount.toLocaleString("pt-PT")} Kz`,
      });
      events.push({
        at: pickup,
        by: p.farmerId,
        status: "in_transit",
        text: "Produtos recolhidos pelo transportador",
        via: agentId,
      });
      events.push({
        at: completed - 2 * H,
        by: trId,
        status: "delivered",
        text: "Produtos entregues no destino",
      });
    } else {
      events.push({
        at: completed - 4 * H,
        by: p.farmerId,
        status: "in_transit",
        text: "Produtos entregues ao transporte próprio do comprador",
        via: agentId,
      });
    }
    events.push({
      at: completed,
      by: buyerId,
      status: "completed",
      text: `Receção confirmada: ${qty} × ${p.unit} em bom estado`,
    });
    orders.push(order);
    void decider;
  });

  // ---------- Active orders ----------
  // ORD-000045 — main shared monitoring example (in transit, 45%)
  {
    const p = productById("PRD-000102");
    const buyer = userById("BUY-000034");
    const created = ago(4, 6);
    const tid = nextTrp();
    const origin = stop(p.place, "Fucaúma, Lucapa");
    const dest = stop(buyer.place, "Mercado Central de Malanje");
    const route = buildRoute(origin, dest);
    const distanceKm = routeLengthKm(route);
    const progress = 45;
    const startedAt = ago(0, 6.5);
    const remainingKm = distanceKm * (1 - progress / 100);
    const pings = [0, 10, 20, 30, 40, 45].map((pg, i) => {
      const pos = pointAlong(route, pg);
      return {
        at: startedAt + i * 1.2 * H,
        progress: pg,
        lat: pos[0],
        lng: pos[1],
        label: nearestLabel(pos),
      };
    });
    pings[pings.length - 1].at = ago(0, 0.15);
    const t: Transport = {
      id: tid,
      orderId: "ORD-000045",
      requestedBy: "BUY-000034",
      origin,
      destination: dest,
      route,
      distanceKm,
      pickupDate: day(0),
      cargoType: "Carga seca ensacada",
      quantityLabel: "20 × saco 50 kg",
      weightKg: 1000,
      budget: 170000,
      payer: "buyer",
      conditions:
        "Carga feita pelo agricultor e ajudantes; descarga no armazém 4 do Mercado Central.",
      offers: [
        {
          id: "OFR-010-A",
          transporterId: "TR-000018",
          amount: 180000,
          vehicle: "Camião Mitsubishi Canter (LN-18-42-AK)",
          pickupDate: day(0),
          note: "Saída de Fucaúma de manhã cedo, chegada prevista no dia seguinte.",
          lastBy: "transporter",
          status: "selected",
          history: [
            {
              by: "TR-000018",
              side: "transporter",
              amount: 200000,
              note: "Inclui combustível e ajudante.",
              at: ago(3, 18),
            },
            {
              by: "BUY-000034",
              side: "requester",
              amount: 170000,
              note: "O nosso orçamento é 170 000 Kz.",
              at: ago(3, 14),
            },
            {
              by: "TR-000018",
              side: "transporter",
              amount: 180000,
              note: "Último valor: 180 000 Kz com descarga incluída.",
              at: ago(3, 12),
            },
          ],
          createdAt: ago(3, 18),
        },
        {
          id: "OFR-010-B",
          transporterId: "TR-000021",
          amount: 230000,
          vehicle: "Camião Volvo FL (LN-21-07-TL)",
          pickupDate: day(1),
          note: "Disponível a partir de amanhã.",
          lastBy: "transporter",
          status: "rejected",
          history: [{ by: "TR-000021", side: "transporter", amount: 230000, at: ago(3, 16) }],
          createdAt: ago(3, 16),
        },
      ],
      declinedBy: [],
      transporterId: "TR-000018",
      finalAmount: 180000,
      status: "in_transit",
      progress,
      simRunning: false,
      pings,
      events: [
        {
          at: ago(3, 22),
          by: "AGR-000145",
          status: "open",
          text: "Solicitação publicada aos transportadores disponíveis",
        },
        {
          at: ago(3, 10),
          by: "BUY-000034",
          status: "awaiting_transporter",
          text: "Comprador selecionou António Kapalo (180 000 Kz)",
        },
        {
          at: ago(3, 8),
          by: "TR-000018",
          status: "confirmed",
          text: "Transporte confirmado pelo transportador",
        },
        {
          at: ago(0, 9),
          by: "TR-000018",
          status: "to_origin",
          text: "A caminho da origem (Fucaúma)",
        },
        { at: ago(0, 7.6), by: "TR-000018", status: "at_origin", text: "Chegou à origem" },
        {
          at: ago(0, 7),
          by: "AGR-000145",
          status: "picked_up",
          text: "Recolha confirmada: 20 sacos entregues ao transportador (registado pelo agente AG-000027)",
        },
        { at: startedAt, by: "TR-000018", status: "started", text: "Viagem iniciada" },
        {
          at: startedAt + 0.3 * H,
          by: "TR-000018",
          status: "in_transit",
          text: "Em trânsito para Malanje",
        },
      ],
      pickupAt: ago(0, 7),
      startedAt,
      etaAt: now + (remainingKm / 42) * H,
      createdAt: created,
      updatedAt: ago(0, 0.15),
    };
    transports.push(t);
    const conv = addConv(
      ["BUY-000034", "AGR-000145", "AG-000027"],
      { type: "order", id: "ORD-000045" },
      created,
    );
    orders.push({
      id: "ORD-000045",
      productId: p.id,
      farmerId: p.farmerId,
      buyerId: "BUY-000034",
      agentId: "AG-000027",
      quantity: 20,
      unitPrice: 11500,
      listPrice: 12500,
      agreedQuantity: 20,
      agreedUnitPrice: 12000,
      conditions: "Sacos de 50 kg pesados na recolha; pagamento por transferência após receção.",
      desiredDate: day(1),
      notes: "Mercadoria para revenda no Mercado Central. Preferência por grão sem impurezas.",
      transportMode: "agroupp",
      transportId: tid,
      destination: dest,
      proposals: [
        {
          id: "PRP-045-1",
          by: "AGR-000145",
          role: "farmer",
          quantity: 20,
          unitPrice: 12000,
          note: "O agricultor aceita 20 sacos a 12 000 Kz.",
          at: ago(4, 3),
          via: "AG-000027",
          status: "accepted",
        },
      ],
      status: "in_transit",
      chatOpen: true,
      conversationId: conv,
      events: [
        {
          at: created,
          by: "BUY-000034",
          status: "awaiting_farmer",
          text: "Pedido enviado: 20 × saco 50 kg a 11 500 Kz",
        },
        {
          at: ago(4, 3),
          by: "AGR-000145",
          status: "negotiating",
          text: "Contraproposta do agricultor: 20 sacos a 12 000 Kz",
          via: "AG-000027",
        },
        {
          at: ago(4, 1),
          by: "BUY-000034",
          status: "awaiting_confirmation",
          text: "Comprador aceitou a contraproposta",
        },
        {
          at: ago(3, 22),
          by: "AGR-000145",
          status: "confirmed",
          text: "Venda confirmada pelo agricultor (comunicada por chamada ao agente AG-000027)",
          via: "AG-000027",
        },
        {
          at: ago(3, 22),
          by: "system",
          status: "awaiting_transport",
          text: "20 sacos reservados. Solicitação de transporte publicada.",
        },
        {
          at: ago(3, 8),
          by: "TR-000018",
          text: "Transporte confirmado: António Kapalo — 180 000 Kz",
        },
        {
          at: ago(0, 9),
          by: "TR-000018",
          status: "pickup",
          text: "Transportador a caminho da origem",
        },
        {
          at: ago(0, 7),
          by: "AGR-000145",
          status: "in_transit",
          text: "Produtos recolhidos em Fucaúma",
          via: "AG-000027",
        },
      ],
      contactAttempts: [
        {
          id: "CTA-045-1",
          agentId: "AG-000027",
          at: ago(4, 3.2),
          channel: "call",
          result: "reached",
          target: "farmer",
          note: "Falei com o Sr. João: aceita vender os 20 sacos, mas pede 12 000 Kz por saco.",
        },
        {
          id: "CTA-045-2",
          agentId: "AG-000027",
          at: ago(3, 22.2),
          channel: "call",
          result: "reached",
          target: "farmer",
          note: "Sr. João confirmou a venda a 12 000 Kz por saco.",
        },
      ],
      payment: "paid",
      fees,
      createdAt: created,
      updatedAt: ago(0, 0.15),
      confirmedAt: ago(3, 22),
    });
    addMsg(
      conv,
      "system",
      "Pedido ORD-000045 criado: 20 × saco 50 kg de Milho amarelo (PRD-000102).",
      created,
    );
    addMsg(
      conv,
      "BUY-000034",
      "Bom dia. Precisamos de 20 sacos para o mercado de Malanje. Podemos fechar a 11 500 Kz por saco?",
      created + 5 * 60_000,
    );
    addMsg(
      conv,
      "AG-000027",
      "Bom dia, sou o Carlos, agente AgroUpp (AG-000027) que representa o Sr. João Manuel. Falei com ele por telefone: aceita os 20 sacos a 12 000 Kz por saco.",
      ago(4, 3),
      true,
      "AGR-000145",
    );
    addMsg(
      conv,
      "BUY-000034",
      "Está bem, aceitamos 12 000 Kz. Vamos pedir transporte pelo AgroUpp.",
      ago(4, 1),
    );
    addMsg(
      conv,
      "system",
      "Venda confirmada pelo agricultor (comunicada ao agente AG-000027). 20 sacos reservados.",
      ago(3, 22),
    );
    addMsg(
      conv,
      "system",
      "Transportador selecionado: António Kapalo (TR-000018) — 180 000 Kz.",
      ago(3, 8),
    );
    addMsg(
      conv,
      "system",
      "Recolha confirmada em Fucaúma. Viagem iniciada para Malanje.",
      startedAt,
    );
    const tconv = addConv(["BUY-000034", "TR-000018"], { type: "transport", id: tid }, ago(3, 18));
    addMsg(
      tconv,
      "TR-000018",
      "Boa tarde. Posso fazer Fucaúma–Malanje por 200 000 Kz, com ajudante.",
      ago(3, 18),
    );
    addMsg(tconv, "BUY-000034", "O nosso orçamento é 170 000 Kz. Consegue?", ago(3, 14));
    addMsg(tconv, "TR-000018", "Faço por 180 000 Kz com descarga incluída.", ago(3, 12));
    addMsg(
      tconv,
      "TR-000018",
      "Saí de Fucaúma com os 20 sacos. Previsão de chegada amanhã de manhã.",
      startedAt + 10 * 60_000,
    );
    addMsg(
      tconv,
      "BUY-000034",
      "Obrigada. Avise quando passar por Xá-Muteba.",
      startedAt + 40 * 60_000,
      false,
    );
  }

  // ORD-000046 — confirmed, own transport, awaiting buyer pickup
  {
    const created = ago(2, 4);
    const buyer = userById("BUY-000041");
    const conv = addConv(
      ["BUY-000041", "AGR-000145", "AG-000027"],
      { type: "order", id: "ORD-000046" },
      created,
    );
    orders.push({
      id: "ORD-000046",
      productId: "PRD-000108",
      farmerId: "AGR-000145",
      buyerId: "BUY-000041",
      agentId: "AG-000027",
      quantity: 10,
      unitPrice: 9000,
      listPrice: 9000,
      agreedQuantity: 10,
      agreedUnitPrice: 9000,
      conditions: "Recolha na Unidade AgroUpp de Fucaúma com viatura da administração escolar.",
      desiredDate: day(1),
      notes: "Para a merenda escolar das escolas de Lucapa.",
      transportMode: "own",
      destination: stop(buyer.place, "Cantina Escolar de Lucapa"),
      proposals: [],
      status: "confirmed",
      chatOpen: true,
      conversationId: conv,
      events: [
        {
          at: created,
          by: "BUY-000041",
          status: "awaiting_farmer",
          text: "Pedido enviado: 10 × saco 50 kg a 9 000 Kz",
        },
        {
          at: ago(1, 20),
          by: "AGR-000145",
          status: "confirmed",
          text: "Venda confirmada pelo agricultor (comunicada presencialmente ao agente AG-000027)",
          via: "AG-000027",
        },
      ],
      contactAttempts: [
        {
          id: "CTA-046-1",
          agentId: "AG-000027",
          at: ago(1, 20.3),
          channel: "visit",
          result: "reached",
          target: "farmer",
          note: "Visita à lavra. O Sr. João confirmou a venda dos 10 sacos.",
        },
      ],
      payment: "pending",
      fees,
      createdAt: created,
      updatedAt: ago(1, 20),
      confirmedAt: ago(1, 20),
    });
    addMsg(
      conv,
      "system",
      "Pedido ORD-000046 criado: 10 × saco 50 kg de Mandioca seca (PRD-000108). Transporte próprio do comprador.",
      created,
    );
    addMsg(
      conv,
      "system",
      "Venda confirmada pelo agricultor. 10 sacos reservados. Recolha organizada pelo comprador.",
      ago(1, 20),
    );
    addMsg(
      conv,
      "BUY-000041",
      "Obrigada. A nossa viatura passa amanhã de manhã na unidade de Fucaúma.",
      ago(1, 18),
    );
    addMsg(
      conv,
      "AG-000027",
      "Combinado. Os sacos ficam na unidade a partir das 7h.",
      ago(1, 17),
      false,
      "AGR-000145",
    );
  }

  // ORD-000047 — awaiting farmer (assisted, no response), transport requested
  {
    const created = ago(1, 2);
    const p = productById("PRD-000117");
    const buyer = userById("BUY-000038");
    const tid = nextTrp();
    const origin = stop(p.place, "Camissombo, Lucapa");
    const dest = stop(buyer.place, "Supermercado Kambamba, Saurimo");
    const route = buildRoute(origin, dest);
    transports.push({
      id: tid,
      orderId: "ORD-000047",
      requestedBy: "BUY-000038",
      origin,
      destination: dest,
      route,
      distanceKm: routeLengthKm(route),
      pickupDate: day(2),
      cargoType: "Carga perecível",
      quantityLabel: "15 × caixa 20 kg",
      weightKg: 300,
      budget: 60000,
      payer: "buyer",
      conditions: "Caixas transportadas à sombra, viagem sem paragens longas.",
      offers: [],
      declinedBy: [],
      status: "pending_order",
      progress: 0,
      simRunning: false,
      pings: [],
      events: [
        {
          at: created,
          by: "BUY-000038",
          status: "pending_order",
          text: "Solicitação criada — publicada após confirmação do agricultor",
        },
      ],
      createdAt: created,
      updatedAt: created,
    });
    const conv = addConv(
      ["BUY-000038", "AGR-000158", "AG-000031"],
      { type: "order", id: "ORD-000047" },
      created,
    );
    orders.push({
      id: "ORD-000047",
      productId: p.id,
      farmerId: p.farmerId,
      buyerId: "BUY-000038",
      agentId: "AG-000031",
      quantity: 15,
      unitPrice: 9000,
      listPrice: 9500,
      agreedQuantity: 15,
      agreedUnitPrice: 9000,
      conditions: "Tomate firme, sem pontos negros. Caixas devolvidas na próxima recolha.",
      desiredDate: day(3),
      notes: "Urgente: reposição da secção de frescos.",
      transportMode: "agroupp",
      transportId: tid,
      destination: dest,
      proposals: [],
      status: "awaiting_farmer",
      chatOpen: false,
      conversationId: conv,
      events: [
        {
          at: created,
          by: "BUY-000038",
          status: "awaiting_farmer",
          text: "Pedido enviado: 15 × caixa 20 kg a 9 000 Kz",
        },
      ],
      contactAttempts: [
        {
          id: "CTA-047-1",
          agentId: "AG-000031",
          at: ago(0, 3),
          channel: "call",
          result: "no_answer",
          target: "farmer",
          note: "Telefone da agricultora fora de rede. Tentar novamente ou visitar a horta.",
        },
      ],
      payment: "to_confirm",
      createdAt: created,
      updatedAt: ago(0, 3),
    });
    addMsg(
      conv,
      "system",
      "Pedido ORD-000047 criado: 15 × caixa 20 kg de Tomate (PRD-000117). Aguarda resposta da agricultora.",
      created,
    );
    const aconv = addConv(
      ["BUY-000038", "AG-000031"],
      { type: "order", id: "ORD-000047" },
      ago(0, 4),
      "Contacto com agente",
    );
    addMsg(
      aconv,
      "BUY-000038",
      "Boa tarde. O pedido de tomate ainda não teve resposta. É urgente porque o produto é perecível.",
      ago(0, 4),
    );
    addMsg(
      aconv,
      "AG-000031",
      "Boa tarde, sou a Teresa, agente AG-000031. Tentei ligar à Sra. Rosa mas está sem rede. Passo pela horta em Camissombo esta tarde e dou notícias.",
      ago(0, 2.8),
      false,
    );
  }

  // ORD-000048 — negotiating
  {
    const created = ago(2, 8);
    const p = productById("PRD-000110");
    const buyer = userById("BUY-000034");
    const tid = nextTrp();
    const origin = stop(p.place, "Fucaúma, Lucapa");
    const dest = stop(buyer.place, "Mercado Central de Malanje");
    const route = buildRoute(origin, dest);
    transports.push({
      id: tid,
      orderId: "ORD-000048",
      requestedBy: "BUY-000034",
      origin,
      destination: dest,
      route,
      distanceKm: routeLengthKm(route),
      pickupDate: day(4),
      cargoType: "Carga seca ensacada",
      quantityLabel: "10 × saco 50 kg",
      weightKg: 500,
      budget: 120000,
      payer: "buyer",
      conditions: "Pode ser agrupado com outras cargas para Malanje.",
      offers: [],
      declinedBy: [],
      status: "pending_order",
      progress: 0,
      simRunning: false,
      pings: [],
      events: [
        {
          at: created,
          by: "BUY-000034",
          status: "pending_order",
          text: "Solicitação criada — publicada após confirmação do agricultor",
        },
      ],
      createdAt: created,
      updatedAt: created,
    });
    const conv = addConv(
      ["BUY-000034", "AGR-000146", "AG-000027"],
      { type: "order", id: "ORD-000048" },
      created,
    );
    orders.push({
      id: "ORD-000048",
      productId: p.id,
      farmerId: p.farmerId,
      buyerId: "BUY-000034",
      agentId: "AG-000027",
      quantity: 10,
      unitPrice: 40000,
      listPrice: 42000,
      agreedQuantity: 10,
      agreedUnitPrice: 40000,
      conditions: "Feijão limpo, humidade baixa. Pagamento 50% na recolha e 50% na receção.",
      desiredDate: day(5),
      notes: "",
      transportMode: "agroupp",
      transportId: tid,
      destination: dest,
      proposals: [
        {
          id: "PRP-048-1",
          by: "AGR-000146",
          role: "farmer",
          quantity: 10,
          unitPrice: 41500,
          note: "A agricultora aceita 10 sacos, mas pede 41 500 Kz por saco.",
          at: ago(1, 5),
          via: "AG-000027",
          status: "pending",
        },
      ],
      status: "negotiating",
      chatOpen: true,
      conversationId: conv,
      events: [
        {
          at: created,
          by: "BUY-000034",
          status: "awaiting_farmer",
          text: "Pedido enviado: 10 × saco 50 kg a 40 000 Kz",
        },
        {
          at: ago(1, 5),
          by: "AGR-000146",
          status: "negotiating",
          text: "Contraproposta da agricultora: 10 sacos a 41 500 Kz",
          via: "AG-000027",
        },
      ],
      contactAttempts: [
        {
          id: "CTA-048-1",
          agentId: "AG-000027",
          at: ago(1, 5.4),
          channel: "visit",
          result: "reached",
          target: "farmer",
          note: "Visita à Sra. Maria: aceita vender, propõe 41 500 Kz.",
        },
      ],
      payment: "to_confirm",
      createdAt: created,
      updatedAt: ago(1, 5),
    });
    addMsg(
      conv,
      "system",
      "Pedido ORD-000048 criado: 10 × saco 50 kg de Feijão manteiga (PRD-000110).",
      created,
    );
    addMsg(
      conv,
      "BUY-000034",
      "Bom dia. O feijão está bem seco? Qual a percentagem de grãos partidos?",
      ago(1, 9),
    );
    addMsg(
      conv,
      "AG-000027",
      "Bom dia. Estive com a Sra. Maria: o feijão está seco e escolhido à mão, quase sem grãos partidos. Ela pede 41 500 Kz por saco.",
      ago(1, 5),
      true,
      "AGR-000146",
    );
    addMsg(
      conv,
      "system",
      "Nova contraproposta: 10 sacos a 41 500 Kz (comunicada pelo agente AG-000027).",
      ago(1, 5),
      false,
    );
  }

  // ORD-000049 — confirmed, awaiting transport, 2 offers
  {
    const created = ago(2, 2);
    const p = productById("PRD-000115");
    const buyer = userById("BUY-000044");
    const tid = nextTrp();
    const origin = stop(p.place, "Bairro do Aeroporto, Lucapa");
    const dest = stop(buyer.place, "Armazém de Armindo Félix, Dundo");
    const route = buildRoute(origin, dest);
    transports.push({
      id: tid,
      orderId: "ORD-000049",
      requestedBy: "BUY-000044",
      origin,
      destination: dest,
      route,
      distanceKm: routeLengthKm(route),
      pickupDate: day(1),
      cargoType: "Carga perecível",
      quantityLabel: "30 × cacho",
      weightKg: 450,
      budget: 50000,
      payer: "buyer",
      conditions: "Cachos acomodados sobre folhas, sem empilhar mais de 3 camadas.",
      offers: [
        {
          id: "OFR-013-A",
          transporterId: "TR-000025",
          amount: 55000,
          vehicle: "Carrinha Toyota Hilux (LN-25-63-BS)",
          pickupDate: day(1),
          note: "Posso recolher amanhã às 8h. A carrinha leva os 30 cachos numa viagem.",
          lastBy: "transporter",
          status: "pending",
          history: [
            {
              by: "TR-000025",
              side: "transporter",
              amount: 55000,
              note: "Recolha amanhã às 8h.",
              at: ago(0, 10),
            },
          ],
          createdAt: ago(0, 10),
        },
        {
          id: "OFR-013-B",
          transporterId: "TR-000021",
          amount: 70000,
          vehicle: "Camião Volvo FL (LN-21-07-TL)",
          pickupDate: day(2),
          note: "Podemos agrupar com outra carga para o Dundo.",
          lastBy: "transporter",
          status: "pending",
          history: [{ by: "TR-000021", side: "transporter", amount: 70000, at: ago(0, 8) }],
          createdAt: ago(0, 8),
        },
      ],
      declinedBy: [],
      status: "open",
      progress: 0,
      simRunning: false,
      pings: [],
      events: [
        {
          at: created,
          by: "BUY-000044",
          status: "pending_order",
          text: "Solicitação criada — publicada após confirmação do agricultor",
        },
        {
          at: ago(1, 6),
          by: "AGR-000151",
          status: "open",
          text: "Solicitação publicada aos transportadores disponíveis",
        },
      ],
      createdAt: created,
      updatedAt: ago(0, 8),
    });
    const conv = addConv(
      ["BUY-000044", "AGR-000151"],
      { type: "order", id: "ORD-000049" },
      created,
    );
    orders.push({
      id: "ORD-000049",
      productId: p.id,
      farmerId: p.farmerId,
      buyerId: "BUY-000044",
      quantity: 30,
      unitPrice: 3500,
      listPrice: 3500,
      agreedQuantity: 30,
      agreedUnitPrice: 3500,
      conditions: "Cachos verdes de tamanho uniforme.",
      desiredDate: day(2),
      notes: "Revenda no mercado do Dundo.",
      transportMode: "agroupp",
      transportId: tid,
      destination: dest,
      proposals: [],
      status: "awaiting_transport",
      chatOpen: true,
      conversationId: conv,
      events: [
        {
          at: created,
          by: "BUY-000044",
          status: "awaiting_farmer",
          text: "Pedido enviado: 30 × cacho a 3 500 Kz",
        },
        {
          at: ago(1, 6),
          by: "AGR-000151",
          status: "confirmed",
          text: "Venda confirmada pelo agricultor",
        },
        {
          at: ago(1, 6),
          by: "system",
          status: "awaiting_transport",
          text: "30 cachos reservados. Solicitação de transporte publicada.",
        },
      ],
      contactAttempts: [],
      payment: "pending",
      fees,
      createdAt: created,
      updatedAt: ago(0, 8),
      confirmedAt: ago(1, 6),
    });
    addMsg(
      conv,
      "system",
      "Pedido ORD-000049 criado: 30 × cacho de Banana pão (PRD-000115).",
      created,
    );
    addMsg(
      conv,
      "AGR-000151",
      "Boa tarde Sr. Armindo. Confirmei o pedido. Os cachos estão prontos para recolha a partir de amanhã.",
      ago(1, 6),
    );
    addMsg(
      conv,
      "BUY-000044",
      "Obrigado Sr. Domingos. Vou escolher o transportador hoje.",
      ago(1, 4),
    );
    const tconv = addConv(["BUY-000044", "TR-000025"], { type: "transport", id: tid }, ago(0, 10));
    addMsg(
      tconv,
      "TR-000025",
      "Boa noite. Posso recolher amanhã às 8h no Bairro do Aeroporto e entregar no Dundo antes do almoço.",
      ago(0, 10),
      false,
    );
  }

  // ORD-000050 — cancelled by buyer
  {
    const created = ago(3, 5);
    const buyer = userById("BUY-000044");
    orders.push({
      id: "ORD-000050",
      productId: "PRD-000111",
      farmerId: "AGR-000146",
      buyerId: "BUY-000044",
      agentId: "AG-000027",
      quantity: 5,
      unitPrice: 27500,
      listPrice: 27500,
      agreedQuantity: 5,
      agreedUnitPrice: 27500,
      conditions: "",
      desiredDate: day(-1),
      notes: "",
      transportMode: "own",
      destination: stop(buyer.place, "Dundo"),
      proposals: [],
      status: "cancelled",
      chatOpen: false,
      events: [
        {
          at: created,
          by: "BUY-000044",
          status: "awaiting_farmer",
          text: "Pedido enviado: 5 × saco 25 kg a 27 500 Kz",
        },
        {
          at: ago(2),
          by: "BUY-000044",
          status: "cancelled",
          text: "Pedido cancelado pelo comprador: encontrou fornecedor mais próximo do Dundo.",
        },
      ],
      contactAttempts: [],
      payment: "to_confirm",
      cancelReason: "Encontrei fornecedor mais próximo do Dundo.",
      createdAt: created,
      updatedAt: ago(2),
    });
  }

  // ORD-000051 — awaiting autonomous farmer
  {
    const created = ago(0, 2);
    const buyer = userById("BUY-000041");
    const conv = addConv(
      ["BUY-000041", "AGR-000151"],
      { type: "order", id: "ORD-000051" },
      created,
    );
    orders.push({
      id: "ORD-000051",
      productId: "PRD-000114",
      farmerId: "AGR-000151",
      buyerId: "BUY-000041",
      quantity: 10,
      unitPrice: 8500,
      listPrice: 8500,
      agreedQuantity: 10,
      agreedUnitPrice: 8500,
      conditions: "Batata de calibre médio, sem cortes.",
      desiredDate: day(2),
      notes: "Recolha com viatura da administração escolar.",
      transportMode: "own",
      destination: stop(buyer.place, "Cantina Escolar de Lucapa"),
      proposals: [],
      status: "awaiting_farmer",
      chatOpen: false,
      conversationId: conv,
      events: [
        {
          at: created,
          by: "BUY-000041",
          status: "awaiting_farmer",
          text: "Pedido enviado: 10 × saco 50 kg a 8 500 Kz",
        },
      ],
      contactAttempts: [],
      payment: "to_confirm",
      createdAt: created,
      updatedAt: created,
    });
    addMsg(
      conv,
      "system",
      "Pedido ORD-000051 criado: 10 × saco 50 kg de Batata-doce (PRD-000114). Transporte próprio do comprador.",
      created,
      false,
    );
  }

  // ---------- Support tickets ----------
  const tickets: Ticket[] = [];
  const addTicket = (
    t: Omit<Ticket, "conversationId" | "notes" | "history"> & {
      msgs: [string, string, number][];
      notes?: Ticket["notes"];
    },
  ) => {
    const conv = addConv(
      [t.userId, "SUPPORT"],
      { type: "support", id: t.id },
      t.createdAt,
      `Apoio AgroUpp · ${t.id}`,
    );
    t.msgs.forEach(([by, text, at], i) =>
      addMsg(conv, by, text, at, i < t.msgs.length - 1 || by !== "SUPPORT"),
    );
    const { msgs, notes, ...rest } = t;
    void msgs;
    tickets.push({
      ...rest,
      conversationId: conv,
      notes: notes ?? [],
      history: [{ at: t.createdAt, by: t.userId, text: "Ticket aberto" }],
    });
  };
  addTicket({
    id: "TCK-000010",
    userId: "BUY-000041",
    subject: "Como confirmar o pagamento do pedido de banana?",
    category: "payment",
    priority: "low",
    status: "closed",
    assignee: "STF-03",
    orderId: "ORD-000043",
    createdAt: ago(13),
    updatedAt: ago(12),
    msgs: [
      [
        "BUY-000041",
        "Já pagámos o pedido ORD-000043 por transferência. Como fica registado?",
        ago(13),
      ],
      [
        "SUPPORT",
        'Obrigado. A equipa financeira registou o pagamento como "Confirmado manualmente". Não é necessária mais nenhuma ação.',
        ago(12),
      ],
    ],
  });
  addTicket({
    id: "TCK-000012",
    userId: "AGR-000151",
    subject: "Erro ao adicionar vídeo à publicação",
    category: "technical",
    priority: "medium",
    status: "in_progress",
    assignee: "STF-02",
    productId: "PRD-000115",
    createdAt: ago(1, 8),
    updatedAt: ago(1, 2),
    msgs: [
      [
        "AGR-000151",
        "Ao tentar adicionar um vídeo dos cachos de banana aparece um erro.",
        ago(1, 8),
      ],
      [
        "SUPPORT",
        "Olá Sr. Domingos. No protótipo os vídeos têm um limite de 1,2 MB. Pode experimentar um vídeo mais curto (5 a 10 segundos)?",
        ago(1, 2),
      ],
    ],
  });
  addTicket({
    id: "TCK-000014",
    userId: "BUY-000038",
    subject: "Pedido de tomate sem resposta",
    category: "order",
    priority: "high",
    status: "open",
    assignee: "STF-05",
    orderId: "ORD-000047",
    createdAt: ago(0, 5),
    updatedAt: ago(0, 5),
    msgs: [
      [
        "BUY-000038",
        "O pedido ORD-000047 está sem resposta há mais de um dia. O tomate é perecível e precisamos de saber se avançamos.",
        ago(0, 5),
      ],
    ],
  });
  addTicket({
    id: "TCK-000015",
    userId: "BUY-000044",
    subject: "Pessoa a identificar-se como agente sem ID",
    category: "report",
    priority: "urgent",
    status: "open",
    assignee: "ADM-000001",
    createdAt: ago(0, 7),
    updatedAt: ago(0, 7),
    msgs: [
      [
        "BUY-000044",
        "Recebi uma chamada de alguém que disse ser agente AgroUpp e pediu um pagamento adiantado por transferência. Não indicou nenhum ID de agente.",
        ago(0, 7),
      ],
    ],
  });

  // ---------- Units ----------
  const units: Unit[] = [
    {
      id: "UNI-0001",
      name: "Unidade AgroUpp Fucaúma",
      type: "fixed",
      place: { ...P.fucauma, address: "Largo da aldeia, ao lado do posto de saúde (demo)" },
      coverage: "Fucaúma e aldeias num raio de 15 km",
      coverageKm: 15,
      agentId: "AG-000027",
      status: "operational",
      installedAt: day(-160),
      notes: "Unidade piloto com painel solar e router 4G. Ponto de recolha de cargas.",
      lastActivityAt: ago(0, 1),
      activity: [
        { at: ago(0, 7), text: "Recolha de 20 sacos de milho (ORD-000045)" },
        { at: ago(2), text: "Registo da agricultora Luísa Nhanga (AGR-000170)" },
        { at: ago(6), text: "Publicação de mandioca seca (PRD-000108)" },
      ],
    },
    {
      id: "UNI-0002",
      name: "Cabine Móvel Lucapa 01",
      type: "mobile",
      place: {
        ...P.lucapa,
        lat: -8.31,
        lng: 20.7,
        address: "Em deslocação para Camissombo (demo)",
      },
      coverage: "Lucapa Sede, Camissombo e Capaia (rota semanal)",
      coverageKm: 40,
      agentId: "AG-000031",
      status: "moving",
      installedAt: day(-120),
      notes:
        "Carrinha adaptada com balança e tablet. Rota: seg. Lucapa, qua. Camissombo, sex. Capaia.",
      lastActivityAt: ago(0, 5),
      activity: [
        { at: ago(0, 5), text: "Saída de Lucapa Sede para Camissombo" },
        { at: ago(2), text: "Publicação de couve e gimboa (PRD-000118)" },
        { at: ago(3), text: "Publicação de tomate (PRD-000117)" },
      ],
    },
    {
      id: "UNI-0003",
      name: "Ponto de Atendimento Xá-Cassau",
      type: "point",
      place: { ...P.xacassau, address: "Loja comunitária na estrada principal (demo)" },
      coverage: "Comuna de Xá-Cassau",
      coverageKm: 12,
      agentId: "AG-000035",
      status: "offline",
      installedAt: day(-20),
      notes: "Sem cobertura 4G estável; sincronização feita em Lucapa.",
      lastActivityAt: ago(3),
      activity: [{ at: ago(3), text: "Última sincronização bem-sucedida" }],
    },
    {
      id: "UNI-0004",
      name: "Ponto de Atendimento Mercado de Lucapa",
      type: "point",
      place: {
        ...P.lucapa,
        lat: -8.4215,
        lng: 20.7489,
        address: "Mercado municipal, banca 12 (demo)",
      },
      coverage: "Lucapa Sede",
      coverageKm: 5,
      status: "maintenance",
      installedAt: day(-90),
      notes:
        "Tablet em reparação. Sem agente atribuído desde a transferência da agente Teresa para a cabine móvel.",
      lastActivityAt: ago(18),
      activity: [{ at: ago(18), text: "Entrada em manutenção (tablet avariado)" }],
    },
  ];

  // ---------- Logs derived from seeded records ----------
  for (const usr of users)
    addLog(
      usr.createdAt,
      usr.registeredBy ?? usr.id,
      usr.registeredBy ? "Agricultor registado por agente" : "Conta criada",
      `${usr.name} (${usr.id}) registado como ${usr.role}`,
      { userId: usr.id },
    );
  for (const p of products) {
    const by = p.agentId
      ? `pelo agente ${p.agentId} em representação de ${p.farmerId}`
      : `pelo agricultor ${p.farmerId}`;
    addLog(
      p.createdAt,
      p.publishedBy,
      p.agentId ? "Produto criado por agente" : "Produto criado",
      `${p.name} (${p.id}) publicado ${by}`,
      { productId: p.id, userId: p.farmerId },
    );
  }
  for (const o of orders)
    for (const e of o.events)
      addLog(e.at, e.via ?? e.by, "Pedido", `${o.id}: ${e.text}`, {
        orderId: o.id,
        productId: o.productId,
        userId: o.farmerId,
      });
  for (const t of transports)
    for (const e of t.events)
      addLog(e.at, e.by, "Transporte", `${t.id}: ${e.text}`, {
        transportId: t.id,
        orderId: t.orderId,
      });
  for (const unit of units)
    addLog(
      new Date(unit.installedAt).getTime(),
      "ADM-000001",
      "Unidade criada",
      `${unit.name} (${unit.id}) registada`,
      { unitId: unit.id },
    );
  logs.sort((a, b) => a.at - b.at);

  // ---------- Notifications ----------
  addNtf("AGR-000145", {
    type: "transport",
    title: "Transporte em curso",
    body: "ORD-000045: 20 sacos de milho a caminho de Malanje (45%).",
    at: ago(0, 1),
    link: "/farmer/transports/TRP-000010",
    tone: "info",
  });
  addNtf("AGR-000145", {
    type: "order",
    title: "Pedido confirmado",
    body: "ORD-000046 — 10 sacos de mandioca seca reservados para a Cantina Escolar.",
    at: ago(1, 20),
    link: "/farmer/orders/ORD-000046",
    tone: "success",
    read: true,
  });
  addNtf("AG-000027", {
    type: "agent",
    title: "Pedido de publicação",
    body: "Maria Cassule (AGR-000146) pede publicação de feijão catarino.",
    at: ago(1, 3),
    link: "/agent/dashboard",
    tone: "info",
  });
  addNtf("AG-000027", {
    type: "order",
    title: "Contraproposta pendente",
    body: "ORD-000048 aguarda resposta do Mercado Central à proposta de 41 500 Kz.",
    at: ago(1, 5),
    link: "/agent/orders/ORD-000048",
    tone: "info",
    read: true,
  });
  addNtf("AG-000027", {
    type: "user",
    title: "Registo em verificação",
    body: "Luísa Nhanga (AGR-000170) aguarda verificação da administração.",
    at: ago(2),
    link: "/agent/farmers/AGR-000170",
    tone: "warning",
    read: true,
  });
  addNtf("AG-000031", {
    type: "agent",
    title: "Agricultora sem resposta",
    body: "ORD-000047 (tomate) aguarda resposta da Rosa Tchimbili há mais de 24 h.",
    at: ago(0, 2),
    link: "/agent/orders/ORD-000047",
    tone: "warning",
  });
  addNtf("AG-000031", {
    type: "chat",
    title: "Mensagem do comprador",
    body: 'Supermercado Kambamba: "O pedido de tomate ainda não teve resposta..."',
    at: ago(0, 4),
    link: "/agent/communication",
    tone: "info",
  });
  addNtf("AG-000031", {
    type: "system",
    title: "Falha de sincronização",
    body: "1 atualização local por sincronizar.",
    at: ago(0, 5),
    link: "/agent/sync",
    tone: "danger",
  });
  addNtf("BUY-000034", {
    type: "transport",
    title: "Viagem iniciada",
    body: "ORD-000045: o transportador saiu de Fucaúma com 20 sacos de milho.",
    at: ago(0, 6.5),
    link: "/buyer/transports/TRP-000010",
    tone: "info",
  });
  addNtf("BUY-000034", {
    type: "order",
    title: "Contraproposta recebida",
    body: "ORD-000048: a agricultora propõe 41 500 Kz por saco de feijão.",
    at: ago(1, 5),
    link: "/buyer/orders/ORD-000048",
    tone: "warning",
  });
  addNtf("BUY-000038", {
    type: "order",
    title: "Pedido enviado",
    body: "ORD-000047 enviado à agricultora Rosa Tchimbili.",
    at: ago(1, 2),
    link: "/buyer/orders/ORD-000047",
    tone: "success",
    read: true,
  });
  addNtf("BUY-000038", {
    type: "chat",
    title: "Resposta da agente",
    body: "Teresa Kalunga (AG-000031) respondeu sobre o pedido de tomate.",
    at: ago(0, 2.8),
    link: "/buyer/chat",
    tone: "info",
  });
  addNtf("BUY-000041", {
    type: "order",
    title: "Pedido confirmado",
    body: "ORD-000046: a recolha é organizada por si (transporte próprio).",
    at: ago(1, 20),
    link: "/buyer/orders/ORD-000046",
    tone: "success",
  });
  addNtf("BUY-000041", {
    type: "order",
    title: "Pedido enviado",
    body: "ORD-000051 enviado ao agricultor Domingos Samakaka.",
    at: ago(0, 2),
    link: "/buyer/orders/ORD-000051",
    tone: "success",
    read: true,
  });
  addNtf("BUY-000044", {
    type: "transport",
    title: "2 propostas de transporte",
    body: "ORD-000049: propostas de 55 000 Kz e 70 000 Kz recebidas.",
    at: ago(0, 8),
    link: "/buyer/orders/ORD-000049",
    tone: "info",
  });
  addNtf("AGR-000151", {
    type: "order",
    title: "Novo pedido",
    body: "ORD-000051: Cantina Escolar de Lucapa pede 10 sacos de batata-doce.",
    at: ago(0, 2),
    link: "/farmer/orders/ORD-000051",
    tone: "info",
  });
  addNtf("AGR-000151", {
    type: "transport",
    title: "Propostas de transporte",
    body: "ORD-000049 tem 2 propostas de transportadores.",
    at: ago(0, 8),
    link: "/farmer/orders/ORD-000049",
    tone: "info",
    read: true,
  });
  addNtf("TR-000018", {
    type: "transport",
    title: "Viagem em curso",
    body: "TRP-000010 Fucaúma → Malanje. Atualize a posição durante a viagem.",
    at: ago(0, 6.5),
    link: "/transporter/trips/TRP-000010",
    tone: "info",
    read: true,
  });
  addNtf("TR-000021", {
    type: "transport",
    title: "Nova solicitação",
    body: "Lucapa → Dundo · 30 cachos de banana (450 kg).",
    at: ago(1, 6),
    link: "/transporter/requests",
    tone: "info",
    read: true,
  });
  addNtf("TR-000025", {
    type: "transport",
    title: "Nova solicitação",
    body: "Lucapa → Dundo · 30 cachos de banana (450 kg).",
    at: ago(1, 6),
    link: "/transporter/requests",
    tone: "info",
    read: true,
  });
  addNtf("ADM-000001", {
    type: "support",
    title: "Denúncia recebida",
    body: "TCK-000015: pessoa a identificar-se como agente sem ID.",
    at: ago(0, 7),
    link: "/admin/support/TCK-000015",
    tone: "danger",
  });
  addNtf("ADM-000001", {
    type: "support",
    title: "Ticket prioritário",
    body: "TCK-000014: pedido de tomate sem resposta (ORD-000047).",
    at: ago(0, 5),
    link: "/admin/support/TCK-000014",
    tone: "warning",
  });
  addNtf("ADM-000001", {
    type: "system",
    title: "Ponto sem conexão",
    body: "UNI-0003 Xá-Cassau sem sincronizar há 3 dias.",
    at: ago(1),
    link: "/admin/units",
    tone: "warning",
  });
  addNtf("ADM-000001", {
    type: "user",
    title: "Novo agricultor (assistido)",
    body: "Luísa Nhanga (AGR-000170) registada pelo agente AG-000027 — verificar.",
    at: ago(2),
    link: "/admin/users/AGR-000170",
    tone: "info",
  });
  addNtf("ADM-000001", {
    type: "order",
    title: "Pedido cancelado",
    body: "ORD-000050 cancelado pelo comprador.",
    at: ago(2),
    link: "/admin/orders/ORD-000050",
    tone: "warning",
    read: true,
  });
  addNtf("ADM-000001", {
    type: "user",
    title: "Novo agente pendente",
    body: "Mateus Txissola (AG-000035) aguarda aprovação.",
    at: ago(4),
    link: "/admin/users/AG-000035",
    tone: "info",
    read: true,
  });

  // ---------- Expenses ----------
  const expenses = [] as DB["expenses"];
  let exp = 0;
  for (let i = 0; i < 6; i++) {
    const at = ago(i * 30 + 3);
    expenses.push({
      id: `EXP-${String(++exp).padStart(4, "0")}`,
      at,
      category: "Logística",
      description: "Combustível — Cabine Móvel Lucapa 01",
      amount: 15000,
      unitId: "UNI-0002",
    });
    expenses.push({
      id: `EXP-${String(++exp).padStart(4, "0")}`,
      at: at + H,
      category: "Comunicações",
      description: "Dados móveis e saldo dos agentes",
      amount: 8000,
    });
    expenses.push({
      id: `EXP-${String(++exp).padStart(4, "0")}`,
      at: at + 2 * H,
      category: "Unidades",
      description: "Internet 4G — Unidade Fucaúma",
      amount: 6000,
      unitId: "UNI-0001",
    });
  }
  expenses.push({
    id: `EXP-${String(++exp).padStart(4, "0")}`,
    at: ago(18),
    category: "Manutenção",
    description: "Reparação de tablet — Ponto Mercado de Lucapa",
    amount: 20000,
    unitId: "UNI-0004",
  });

  const devices: DB["devices"] = {
    "AG-000027": {
      ...emptyDevice(ago(0, 0.7)),
      syncLog: [{ at: ago(0, 0.7), ok: true, text: "3 itens sincronizados" }],
    },
    "AG-000031": {
      ...emptyDevice(ago(0, 5)),
      queue: [
        {
          id: "OFF-000001",
          kind: "update_product",
          label: "Atualizar stock — Couve e gimboa (PRD-000118): 40 → 36 caixas",
          payload: {
            productId: "PRD-000118",
            patch: { quantityTotal: 36 },
            farmerId: "AGR-000158",
          },
          createdAt: ago(0, 5.2),
          status: "error",
          error: "Falha de rede: tempo de ligação esgotado",
          attempts: 1,
        },
      ],
      syncLog: [{ at: ago(0, 5), ok: false, text: "Falha de rede — 1 item por sincronizar" }],
    },
    "AG-000035": emptyDevice(ago(3)),
  };

  const statusOf = (s: TransportStatus) => s;
  void statusOf;

  // ---------- Optional IBANs (farmers and transporters) ----------
  const setIban = (id: string, iban: string, holder: string, daysAgo: number) => {
    const usr = userById(id);
    usr.iban = { iban: iban.replace(/\s/g, ""), holder, updatedAt: ago(daysAgo) };
  };
  setIban("AGR-000151", "AO06 0040 0000 7712 3456 1018 2", "Domingos Samakaka", 90);
  setIban("AGR-000162", "AO06 0055 0000 4421 7789 1013 5", "Pedro Muacassange", 40);
  setIban("TR-000018", "AO06 0006 0000 9182 7364 5012 7", "António Kapalo", 100);
  setIban("TR-000021", "AO06 0010 0000 3344 5566 7710 8", "Transportes Lunda, Lda", 120);

  // ---------- Payments by reference and wallet ledger ----------
  // Only orders whose payment is confirmed credit the wallets. Credits stay pending
  // until the buyer confirms receipt (order completed), then become available.
  const walletTx: WalletTx[] = [];
  let wtx = 0;
  for (const o of orders) {
    const t = transports.find((x) => x.id === o.transportId);
    const productValue = o.agreedQuantity * o.agreedUnitPrice;
    const transportValue = o.transportMode === "agroupp" ? (t?.finalAmount ?? 0) : 0;
    const f = computeFinance(
      o.fees ?? fees,
      productValue,
      transportValue,
      !!o.agentId,
      t?.payer ?? "buyer",
    );
    if (o.id === "ORD-000046") {
      o.paymentRef = {
        entity: PAY_ENTITY,
        reference: paymentReferenceFor(o.id),
        amount: f.buyerTotal,
        createdAt: ago(1, 19),
        expiresAt: ago(1, 19) + 3 * D,
      };
    }
    if (!["paid", "manual_confirmed"].includes(o.payment)) continue;
    const paidAt = (o.confirmedAt ?? o.createdAt) + (o.transportMode === "agroupp" ? 10 : 3) * H;
    o.paymentRef = {
      entity: PAY_ENTITY,
      reference: paymentReferenceFor(o.id),
      amount: f.buyerTotal,
      createdAt: paidAt - 2 * H,
      expiresAt: paidAt + 3 * D,
      paidAt,
      method: "reference",
      confirmedBy: o.payment === "manual_confirmed" ? "STF-03" : "system",
    };
    const released = o.status === "completed";
    const p = productById(o.productId);
    const farmerDeductions = [
      ...(f.farmerService
        ? [
            {
              label: `Taxa de serviço AgroUpp (${f.fees.saleCommissionPct}%)`,
              amount: f.farmerService,
            },
          ]
        : []),
      ...(f.farmerTransport
        ? [{ label: "Transporte (parte do agricultor)", amount: f.farmerTransport }]
        : []),
    ];
    walletTx.push({
      id: `WTX-${String(++wtx).padStart(6, "0")}`,
      userId: o.farmerId,
      type: "sale",
      amount: f.farmerNet,
      gross: f.productValue,
      deductions: farmerDeductions,
      status: released ? "available" : "pending",
      orderId: o.id,
      description: `Venda ${o.id} — ${o.agreedQuantity} × ${p.unit} de ${p.name}`,
      createdAt: paidAt,
      releasedAt: released ? o.completedAt : undefined,
    });
    if (t?.transporterId && f.transportValue > 0) {
      walletTx.push({
        id: `WTX-${String(++wtx).padStart(6, "0")}`,
        userId: t.transporterId,
        type: "transport",
        amount: f.transporterNet,
        gross: f.transportValue,
        deductions: [
          {
            label: `Taxa de intermediação AgroUpp (${f.fees.transportFeePct}%)`,
            amount: f.transportFee,
          },
        ],
        status: released ? "available" : "pending",
        orderId: o.id,
        transportId: t.id,
        description: `Transporte ${t.id} — ${t.origin.label} → ${t.destination.label}`,
        createdAt: paidAt,
        releasedAt: released ? o.completedAt : undefined,
      });
    }
  }

  // ---------- Withdrawal history ----------
  const withdrawals: Withdrawal[] = [];
  let wdr = 0;
  const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const codeFor = (n: number) => {
    let x = n * 7919 + 104729;
    let c = "";
    for (let i = 0; i < 8; i++) {
      c += CODE_CHARS[x % CODE_CHARS.length];
      x = Math.floor(x / CODE_CHARS.length) + (i + 3) * 131;
    }
    return `${c.slice(0, 4)}-${c.slice(4)}`;
  };
  const endOfDay = (ts: number) => {
    const d = new Date(ts);
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  };
  type Step = [WithdrawalStatus, number, string, string];
  const addW = (
    w: Omit<Withdrawal, "id" | "history" | "updatedAt" | "fee" | "net" | "status"> & {
      steps: Step[];
      fee?: number;
    },
  ) => {
    const id = `WDR-${String(++wdr).padStart(6, "0")}`;
    const fee = w.fee ?? 0;
    const { steps, ...rest } = w;
    const last = steps[steps.length - 1];
    const wd: Withdrawal = {
      ...rest,
      id,
      fee,
      net: w.amount - fee,
      status: last[0],
      updatedAt: last[1],
      history: steps.map(([status, at, by, text]) => ({ status, at, by, text })),
    };
    if (wd.method === "qr") {
      wd.code = codeFor(wdr);
      wd.expiresAt = endOfDay(wd.createdAt);
    }
    if (last[0] === "completed") {
      wd.completedAt = last[1];
      if (wd.method === "transfer") wd.receiptRef = `TRF-${id.slice(4)}-AGP`;
    }
    withdrawals.push(wd);
    for (const [status, at, by, text] of steps)
      addLog(
        at,
        by,
        `Financeiro: ${status === "generated" ? "QR Code gerado" : status === "requested" ? "Transferência solicitada" : "Levantamento atualizado"}`,
        `${id}: ${text}`,
        { withdrawalId: id, userId: wd.userId },
      );
    return id;
  };
  const qrSteps = (
    created: number,
    userId: string,
    unit: string,
    agent: string,
    done?: number,
  ): Step[] => [
    ["generated", created, userId, `QR Code gerado`],
    ["awaiting", created + 60_000, "system", `A aguardar levantamento na unidade ${unit}`],
    ...(done
      ? ([
          [
            "validated",
            done - 10 * 60_000,
            agent,
            `Código validado na unidade ${unit} pelo agente ${agent}`,
          ],
          ["completed", done, agent, `Dinheiro entregue ao titular na unidade ${unit}`],
        ] as Step[])
      : []),
  ];
  const trSteps = (
    created: number,
    userId: string,
    processing?: number,
    end?: [WithdrawalStatus, number, string],
  ): Step[] => [
    ["requested", created, userId, "Solicitação de transferência criada"],
    ...(processing
      ? ([
          [
            "processing",
            processing,
            "STF-03",
            "Transferência em processamento (prazo estimado: 3 a 4 dias)",
          ],
        ] as Step[])
      : []),
    ...(end ? ([[end[0], end[1], "STF-03", end[2]]] as Step[]) : []),
  ];
  const T = 500;
  addW({
    userId: "AGR-000145",
    method: "transfer",
    amount: 300000,
    fee: T,
    createdAt: ago(25),
    createdBy: "AGR-000145",
    target: "third",
    iban: "AO06004000005321456710156",
    beneficiary: "Manuel João Manuel",
    relationship: "Filho",
    authorizedAt: ago(25),
    steps: trSteps(ago(25), "AGR-000145", ago(24, 20), [
      "completed",
      ago(22),
      "Transferência concluída para Manuel João Manuel",
    ]),
  });
  addW({
    userId: "AGR-000145",
    method: "qr",
    amount: 50000,
    createdAt: ago(10, 4),
    createdBy: "AGR-000145",
    unitId: "UNI-0001",
    validatedAt: ago(10, 1.2),
    validatedBy: "AG-000027",
    validatedUnitId: "UNI-0001",
    steps: qrSteps(ago(10, 4), "AGR-000145", "UNI-0001", "AG-000027", ago(10, 1)),
  });
  addW({
    userId: "AGR-000146",
    method: "transfer",
    amount: 600000,
    fee: T,
    createdAt: ago(30),
    createdBy: "AGR-000146",
    target: "third",
    iban: "AO06005100002468135790114",
    beneficiary: "Ana Cassule",
    relationship: "Filha",
    authorizedAt: ago(30),
    steps: trSteps(ago(30), "AGR-000146", ago(29, 18), [
      "completed",
      ago(27),
      "Transferência concluída para Ana Cassule",
    ]),
  });
  addW({
    userId: "AGR-000146",
    method: "qr",
    amount: 50000,
    createdAt: ago(6, 5),
    createdBy: "AGR-000146",
    unitId: "UNI-0001",
    validatedAt: ago(6, 2.2),
    validatedBy: "AG-000027",
    validatedUnitId: "UNI-0001",
    steps: qrSteps(ago(6, 5), "AGR-000146", "UNI-0001", "AG-000027", ago(6, 2)),
  });
  addW({
    userId: "AGR-000151",
    method: "transfer",
    amount: 300000,
    fee: T,
    createdAt: ago(60),
    createdBy: "AGR-000151",
    target: "own",
    iban: "AO06004000007712345610182",
    beneficiary: "Domingos Samakaka",
    steps: trSteps(ago(60), "AGR-000151", ago(59, 20), [
      "completed",
      ago(57),
      "Transferência concluída",
    ]),
  });
  addW({
    userId: "AGR-000151",
    method: "qr",
    amount: 30000,
    createdAt: ago(4, 6),
    createdBy: "AGR-000151",
    unitId: "UNI-0004",
    steps: [
      ...qrSteps(ago(4, 6), "AGR-000151", "UNI-0004", ""),
      [
        "expired",
        endOfDay(ago(4, 6)),
        "system",
        "Código expirado sem levantamento. Valor devolvido ao saldo disponível.",
      ],
    ],
  });
  addW({
    userId: "AGR-000151",
    method: "transfer",
    amount: 100000,
    fee: T,
    createdAt: ago(1, 5),
    createdBy: "AGR-000151",
    target: "own",
    iban: "AO06004000007712345610182",
    beneficiary: "Domingos Samakaka",
    steps: trSteps(ago(1, 5), "AGR-000151", ago(0, 20)),
  });
  addW({
    userId: "AGR-000158",
    method: "qr",
    amount: 40000,
    createdAt: ago(0, 0.4),
    createdBy: "AGR-000158",
    unitId: "UNI-0002",
    steps: qrSteps(ago(0, 0.4), "AGR-000158", "UNI-0002", ""),
  });
  addW({
    userId: "AGR-000162",
    method: "transfer",
    amount: 200000,
    fee: T,
    createdAt: ago(15),
    createdBy: "AGR-000162",
    target: "other",
    iban: "AO06004500001111222233334",
    beneficiary: "Pedro Muacassange",
    steps: trSteps(ago(15), "AGR-000162", ago(14, 20), [
      "rejected",
      ago(13),
      "Rejeitada: o IBAN indicado não corresponde ao titular. Valor devolvido ao saldo disponível.",
    ]),
    rejectReason: "O IBAN indicado não corresponde ao titular.",
  });
  addW({
    userId: "AGR-000162",
    method: "transfer",
    amount: 200000,
    fee: T,
    createdAt: ago(12),
    createdBy: "AGR-000162",
    target: "own",
    iban: "AO06005500004421778910135",
    beneficiary: "Pedro Muacassange",
    steps: trSteps(ago(12), "AGR-000162", ago(11, 20), [
      "completed",
      ago(9),
      "Transferência concluída",
    ]),
  });
  addW({
    userId: "AGR-000162",
    method: "qr",
    amount: 20000,
    createdAt: ago(3, 5),
    createdBy: "AGR-000162",
    unitId: "UNI-0001",
    cancelReason: "Cancelado pelo utilizador antes do levantamento",
    steps: [
      ...qrSteps(ago(3, 5), "AGR-000162", "UNI-0001", ""),
      [
        "cancelled",
        ago(3, 3),
        "AGR-000162",
        "Cancelado pelo utilizador. Valor devolvido ao saldo disponível.",
      ],
    ],
  });
  addW({
    userId: "TR-000018",
    method: "transfer",
    amount: 300000,
    fee: T,
    createdAt: ago(20),
    createdBy: "TR-000018",
    target: "own",
    iban: "AO06000600009182736450127",
    beneficiary: "António Kapalo",
    steps: trSteps(ago(20), "TR-000018", ago(19, 20), [
      "completed",
      ago(17),
      "Transferência concluída",
    ]),
  });
  addW({
    userId: "TR-000018",
    method: "qr",
    amount: 45000,
    createdAt: ago(5, 6),
    createdBy: "TR-000018",
    unitId: "UNI-0002",
    validatedAt: ago(5, 3.2),
    validatedBy: "AG-000031",
    validatedUnitId: "UNI-0002",
    steps: qrSteps(ago(5, 6), "TR-000018", "UNI-0002", "AG-000031", ago(5, 3)),
  });
  addW({
    userId: "TR-000021",
    method: "transfer",
    amount: 250000,
    fee: T,
    createdAt: ago(30),
    createdBy: "TR-000021",
    target: "own",
    iban: "AO06001000003344556677108",
    beneficiary: "Transportes Lunda, Lda",
    steps: trSteps(ago(30), "TR-000021", ago(29, 18), [
      "completed",
      ago(26),
      "Transferência concluída",
    ]),
  });
  addW({
    userId: "TR-000025",
    method: "qr",
    amount: 50000,
    createdAt: ago(8, 5),
    createdBy: "TR-000025",
    unitId: "UNI-0001",
    validatedAt: ago(8, 2.2),
    validatedBy: "AG-000027",
    validatedUnitId: "UNI-0001",
    steps: qrSteps(ago(8, 5), "TR-000025", "UNI-0001", "AG-000027", ago(8, 2)),
  });
  logs.sort((a, b) => a.at - b.at);

  addNtf("AGR-000145", {
    type: "payment",
    title: "Pagamento confirmado",
    body: "ORD-000045: 240 000 Kz pendentes na sua carteira até o comprador confirmar a receção.",
    at: ago(3, 12),
    link: "/farmer/wallet",
    tone: "success",
  });
  addNtf("TR-000018", {
    type: "payment",
    title: "Saldo pendente",
    body: "ORD-000045: 165 600 Kz do transporte TRP-000010 ficam pendentes até à confirmação de receção.",
    at: ago(3, 12),
    link: "/transporter/wallet",
    tone: "info",
  });
  addNtf("AGR-000158", {
    type: "payment",
    title: "QR Code gerado",
    body: "Levantamento de 40 000 Kz (WDR-000008) válido até ao fim do dia na Cabine Móvel Lucapa 01.",
    at: ago(0, 0.4),
    link: "/farmer/wallet?w=WDR-000008",
    tone: "info",
  });
  addNtf("AGR-000151", {
    type: "payment",
    title: "Transferência em processamento",
    body: "WDR-000007: 100 000 Kz para o seu IBAN. Prazo estimado: 3 a 4 dias.",
    at: ago(0, 20),
    link: "/farmer/wallet?w=WDR-000007",
    tone: "info",
  });
  addNtf("ADM-000001", {
    type: "payment",
    title: "Transferência em processamento",
    body: "WDR-000007 — Domingos Samakaka, 100 000 Kz.",
    at: ago(0, 20),
    link: "/admin/wallets?w=WDR-000007",
    tone: "info",
  });
  addNtf("BUY-000041", {
    type: "payment",
    title: "Referência de pagamento disponível",
    body: "ORD-000046: pague 94 500 Kz por referência (simulado). O valor fica retido até confirmar a receção.",
    at: ago(1, 19),
    link: "/buyer/orders/ORD-000046",
    tone: "warning",
  });

  return {
    version: DB_VERSION,
    seededAt: now,
    users,
    products,
    orders,
    transports,
    conversations,
    messages,
    notifications,
    logs,
    units,
    tickets,
    expenses,
    favorites: {
      "BUY-000034": ["PRD-000110", "PRD-000108", "PRD-000117"],
      "BUY-000041": ["PRD-000114", "PRD-000120"],
    },
    devices,
    requests: [
      {
        id: "REQ-000001",
        farmerId: "AGR-000146",
        agentId: "AG-000027",
        kind: "publish",
        text: "Tenho cerca de 8 sacos de feijão catarino. Pode vir fotografar e publicar?",
        at: ago(1, 3),
        status: "open",
      },
      {
        id: "REQ-000002",
        farmerId: "AGR-000170",
        agentId: "AG-000027",
        kind: "visit",
        text: "Colheita de batata-doce na próxima semana, cerca de 20 sacos. Peço visita para registar.",
        at: ago(0, 20),
        status: "open",
      },
    ],
    walletTx,
    withdrawals,
    settings: defaultSettings(now),
    counters: {
      AGR: 170,
      BUY: 44,
      AG: 35,
      TR: 25,
      PRD: 121,
      ORD: 51,
      TRP: trpN,
      TCK: 15,
      UNI: 4,
      CNV: cnv,
      MSG: msg,
      NTF: ntf,
      LOG: lg,
      EXP: exp,
      REQ: 2,
      OFF: 1,
      PRP: 100,
      OFR: 100,
      CTA: 100,
      WTX: wtx,
      WDR: wdr,
    },
  };
}

export const CATEGORY_LIST: Category[] = [
  "Cereais",
  "Tubérculos",
  "Leguminosas",
  "Hortícolas",
  "Frutas",
  "Produtos diversos",
];
