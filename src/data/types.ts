export type Role = "admin" | "agent" | "farmer" | "buyer" | "transporter";

export interface Place {
  province: string;
  municipality: string;
  commune: string;
  locality: string;
  address?: string;
  lat: number;
  lng: number;
  gpsSource?: "device" | "map" | "manual";
}

export type AccountStatus = "active" | "pending" | "suspended";
export type Verification = "verified" | "pending" | "rejected" | "unverified";

export interface FarmerProfile {
  accessType: "autonomous" | "assisted";
  agentId?: string;
  farmLocation: string;
  farmArea: string;
  crops: string[];
  hasSmartphone: boolean;
  representation: {
    allowPublish: boolean;
    allowNegotiationRelay: boolean;
    allowPhoneShare: boolean;
    consentMethod?: string;
    consentAt?: number;
  };
}

export interface AgentProfile {
  unitId?: string;
  zone: string;
  commissionPct?: number;
}

export interface BuyerProfile {
  kind: "individual" | "retail" | "wholesale" | "institutional" | "processor";
  company?: string;
  contactPerson?: string;
  nif?: string;
  interests: string[];
}

export interface TransporterProfile {
  kind: "individual" | "owner" | "company";
  company?: string;
  vehicleType: string;
  capacityKg: number;
  plate: string;
  documents: string[];
  available: boolean;
  zones: string[];
  availableFrom?: string;
  availabilityNote?: string;
}

export interface User {
  id: string;
  role: Role;
  name: string;
  phone: string;
  email?: string;
  password: string;
  place: Place;
  status: AccountStatus;
  verification: Verification;
  idDocument?: string;
  photo?: string;
  title?: string;
  createdAt: number;
  lastActiveAt: number;
  sharePhone: boolean;
  iban?: BankAccount;
  registeredBy?: string;
  adminNotes?: string;
  farmer?: FarmerProfile;
  agent?: AgentProfile;
  buyer?: BuyerProfile;
  transporter?: TransporterProfile;
}

export type Category =
  | "Cereais"
  | "Tubérculos"
  | "Leguminosas"
  | "Hortícolas"
  | "Frutas"
  | "Produtos diversos";
export type ProductStatus = "active" | "sold_out" | "removed";

export interface Product {
  id: string;
  farmerId: string;
  agentId?: string;
  publishedBy: string;
  name: string;
  category: Category;
  variety: string;
  description: string;
  unit: string;
  unitWeightKg: number;
  quantityTotal: number;
  price: number;
  negotiable: boolean;
  availability: "immediate" | "scheduled";
  availableFrom?: string;
  harvestDate: string;
  condition: string;
  quality: string;
  storage: string;
  place: Place;
  pickupPoint: string;
  notes?: string;
  photos: string[];
  demoPhoto?: boolean;
  video?: string;
  status: ProductStatus;
  createdAt: number;
  updatedAt: number;
}

export type OrderStatus =
  | "draft"
  | "sent"
  | "awaiting_farmer"
  | "accepted"
  | "negotiating"
  | "awaiting_confirmation"
  | "confirmed"
  | "awaiting_transport"
  | "pickup"
  | "in_transit"
  | "delivered"
  | "completed"
  | "cancelled"
  | "disputed";

export interface Proposal {
  id: string;
  by: string;
  role: Role;
  quantity: number;
  unitPrice: number;
  note?: string;
  at: number;
  via?: string;
  status: "pending" | "accepted" | "rejected" | "superseded";
}

export interface OrderEvent {
  at: number;
  by: string;
  text: string;
  status?: OrderStatus;
  via?: string;
}

export interface ContactAttempt {
  id: string;
  agentId: string;
  at: number;
  channel: "call" | "sms" | "visit" | "notification";
  result: "reached" | "no_answer" | "callback" | "unavailable" | "sent";
  target: "farmer" | "buyer";
  note: string;
}

export type PaymentStatus =
  | "to_confirm"
  | "pending"
  | "manual_confirmed"
  | "paid"
  | "disputed"
  | "refunded";

export interface FeeSnapshot {
  saleCommissionPct: number;
  servicePayer: "buyer" | "farmer" | "split";
  transportFeePct: number;
  agentCommissionPct: number;
}

export interface Stop {
  label: string;
  province: string;
  municipality: string;
  lat: number;
  lng: number;
}

export interface Order {
  id: string;
  productId: string;
  farmerId: string;
  buyerId: string;
  agentId?: string;
  quantity: number;
  unitPrice: number;
  listPrice: number;
  agreedQuantity: number;
  agreedUnitPrice: number;
  conditions: string;
  desiredDate: string;
  notes: string;
  transportMode: "own" | "agroupp";
  transportId?: string;
  destination: Stop;
  proposals: Proposal[];
  status: OrderStatus;
  chatOpen: boolean;
  conversationId?: string;
  events: OrderEvent[];
  contactAttempts: ContactAttempt[];
  delivery?: {
    quantity: number;
    condition: string;
    date: string;
    notes: string;
    proof?: string;
    by: string;
    at: number;
  };
  rating?: { farmer?: number; transporter?: number; comment?: string };
  payment: PaymentStatus;
  paymentRef?: PaymentReference;
  fees?: FeeSnapshot;
  cancelReason?: string;
  dispute?: { by: string; reason: string; at: number; ticketId?: string; resolution?: string };
  createdAt: number;
  updatedAt: number;
  confirmedAt?: number;
  completedAt?: number;
}

export type TransportStatus =
  | "pending_order"
  | "open"
  | "awaiting_transporter"
  | "confirmed"
  | "to_origin"
  | "at_origin"
  | "picked_up"
  | "started"
  | "in_transit"
  | "arrived"
  | "delivered"
  | "completed"
  | "cancelled";

export interface TransportOffer {
  id: string;
  transporterId: string;
  amount: number;
  vehicle: string;
  pickupDate: string;
  note: string;
  lastBy: "transporter" | "requester";
  status: "pending" | "agreed" | "selected" | "rejected" | "withdrawn";
  history: {
    by: string;
    side: "transporter" | "requester";
    amount: number;
    note?: string;
    at: number;
  }[];
  createdAt: number;
}

export interface GpsPing {
  at: number;
  progress: number;
  lat: number;
  lng: number;
  label: string;
}

export interface Transport {
  id: string;
  orderId: string;
  requestedBy: string;
  origin: Stop;
  destination: Stop;
  route: [number, number][];
  distanceKm: number;
  pickupDate: string;
  cargoType: string;
  quantityLabel: string;
  weightKg: number;
  budget?: number;
  payer: "buyer" | "farmer" | "shared";
  conditions: string;
  offers: TransportOffer[];
  declinedBy: string[];
  transporterId?: string;
  finalAmount?: number;
  status: TransportStatus;
  progress: number;
  simRunning: boolean;
  pings: GpsPing[];
  events: { at: number; by: string; status?: TransportStatus; text: string }[];
  pickupAt?: number;
  startedAt?: number;
  etaAt?: number;
  deliveryEvidence?: { photo: string; at: number; by: string; note?: string };
  createdAt: number;
  updatedAt: number;
}

export interface Conversation {
  id: string;
  participants: string[];
  context?: { type: "order" | "product" | "transport" | "support"; id: string };
  title?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  at: number;
  readBy: string[];
  relayFor?: string;
  attachment?: Attachment;
  deletedAt?: number;
}

export type NotificationType =
  | "order"
  | "transport"
  | "chat"
  | "product"
  | "system"
  | "support"
  | "agent"
  | "user"
  | "payment";

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  at: number;
  read: boolean;
  link?: string;
  tone?: "info" | "success" | "warning" | "danger";
  key?: string;
  actorId?: string;
}

export interface LogEntry {
  id: string;
  at: number;
  actorId: string;
  action: string;
  description: string;
  refs: {
    productId?: string;
    orderId?: string;
    userId?: string;
    transportId?: string;
    unitId?: string;
    ticketId?: string;
    withdrawalId?: string;
  };
}

export type UnitStatus = "operational" | "maintenance" | "disabled" | "offline" | "moving";

export interface Unit {
  id: string;
  name: string;
  type: "fixed" | "mobile" | "point";
  place: Place;
  coverage: string;
  coverageKm: number;
  agentId?: string;
  status: UnitStatus;
  installedAt: string;
  notes: string;
  lastActivityAt: number;
  activity: { at: number; text: string }[];
}

export type TicketCategory =
  | "account"
  | "product"
  | "order"
  | "transport"
  | "payment"
  | "agent"
  | "report"
  | "technical";
export type TicketStatus = "open" | "in_progress" | "forwarded" | "resolved" | "closed";

export interface Ticket {
  id: string;
  userId: string;
  subject: string;
  category: TicketCategory;
  priority: "low" | "medium" | "high" | "urgent";
  status: TicketStatus;
  assignee: string;
  orderId?: string;
  productId?: string;
  reportedUserId?: string;
  conversationId: string;
  notes: { by: string; text: string; at: number }[];
  history: { at: number; by: string; text: string }[];
  createdAt: number;
  updatedAt: number;
}

export interface Expense {
  id: string;
  at: number;
  category: string;
  description: string;
  amount: number;
  unitId?: string;
}

export interface Staff {
  id: string;
  name: string;
  role: string;
}

export interface Settings {
  saleCommissionPct: number;
  servicePayer: "buyer" | "farmer" | "split";
  transportFeePct: number;
  agentCommissionPct: number;
  minOrderValue: number;
  negotiation: {
    maxRounds: number;
    proposalExpiryHours: number;
    farmerFinalConfirmation: boolean;
    allowConcurrentOrders: boolean;
    agentEscalationHours: number;
  };
  categories: { name: Category; units: string[]; active: boolean }[];
  regions: { province: string; municipality: string; active: boolean; pilot: boolean }[];
  notifications: {
    sms: boolean;
    push: boolean;
    email: boolean;
    orderStatus: boolean;
    transportStatus: boolean;
  };
  permissions: Record<Role, string[]>;
  policies: { terms: string; privacy: string; updatedAt: number };
  staff: Staff[];
  wallet: { transferFee: number; transferMin: number };
}

export interface OfflineItem {
  id: string;
  kind: "register_farmer" | "publish_product" | "update_product" | "contact_attempt";
  label: string;
  payload: any;
  createdAt: number;
  status: "pending" | "error" | "synced";
  error?: string;
  attempts: number;
  syncedAt?: number;
  resultId?: string;
}

export interface AgentDevice {
  online: boolean;
  failNextSync: boolean;
  lastSyncAt: number;
  queue: OfflineItem[];
  drafts: { id: string; label: string; data: any; savedAt: number }[];
  syncLog: { at: number; ok: boolean; text: string }[];
}

export interface PublicationRequest {
  id: string;
  farmerId: string;
  agentId: string;
  kind: "publish" | "visit" | "update";
  text: string;
  at: number;
  status: "open" | "done" | "cancelled";
  productId?: string;
}

export interface DB {
  version: number;
  seededAt: number;
  users: User[];
  products: Product[];
  orders: Order[];
  transports: Transport[];
  conversations: Conversation[];
  messages: Message[];
  notifications: Notification[];
  logs: LogEntry[];
  units: Unit[];
  tickets: Ticket[];
  expenses: Expense[];
  favorites: Record<string, string[]>;
  devices: Record<string, AgentDevice>;
  requests: PublicationRequest[];
  walletTx: WalletTx[];
  withdrawals: Withdrawal[];
  settings: Settings;
  counters: Record<string, number>;
}

export interface BankAccount {
  iban: string;
  holder: string;
  updatedAt: number;
}

export interface Attachment {
  kind: "image" | "file" | "audio";
  name: string;
  mime: string;
  size: number;
  data: string;
  duration?: number;
}

export interface PaymentReference {
  entity: string;
  reference: string;
  amount: number;
  createdAt: number;
  expiresAt: number;
  paidAt?: number;
  method?: "reference" | "proof";
  proof?: { name: string; mime: string; data: string; at: number };
  confirmedBy?: string;
  rejectedReason?: string;
}

export type WalletTxType = "sale" | "transport" | "adjustment";

// Credits into a wallet. Withdrawals are debited separately (see Withdrawal).
export interface WalletTx {
  id: string;
  userId: string;
  type: WalletTxType;
  amount: number;
  gross?: number;
  deductions?: { label: string; amount: number }[];
  status: "pending" | "available" | "cancelled";
  orderId?: string;
  transportId?: string;
  description: string;
  reason?: string;
  by?: string;
  createdAt: number;
  releasedAt?: number;
  cancelledAt?: number;
}

export type WithdrawalStatus =
  | "generated"
  | "awaiting"
  | "validated"
  | "requested"
  | "processing"
  | "completed"
  | "expired"
  | "rejected"
  | "cancelled";

export interface Withdrawal {
  id: string;
  userId: string;
  method: "qr" | "transfer";
  amount: number;
  fee: number;
  net: number;
  status: WithdrawalStatus;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  createdBy: string;
  // QR (presencial)
  code?: string;
  unitId?: string;
  expiresAt?: number;
  validatedAt?: number;
  validatedBy?: string;
  validatedUnitId?: string;
  // Bank transfer
  target?: "own" | "other" | "third";
  iban?: string;
  beneficiary?: string;
  relationship?: string;
  authorizedAt?: number;
  receiptRef?: string;
  rejectReason?: string;
  cancelReason?: string;
  history: { at: number; by: string; status: WithdrawalStatus; text: string }[];
}
