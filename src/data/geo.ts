import type { Stop } from "./types";

// Approximate coordinates for demonstration purposes only.
export interface MunicipalityInfo {
  name: string;
  lat: number;
  lng: number;
  communes?: { name: string; lat: number; lng: number; localities?: string[] }[];
}

export const PROVINCES: Record<string, MunicipalityInfo[]> = {
  "Lunda Norte": [
    {
      name: "Lucapa",
      lat: -8.4197,
      lng: 20.7447,
      communes: [
        {
          name: "Lucapa",
          lat: -8.4197,
          lng: 20.7447,
          localities: ["Fucaúma", "Lucapa Sede", "Bairro do Aeroporto", "Calonda"],
        },
        {
          name: "Camissombo",
          lat: -8.135,
          lng: 20.648,
          localities: ["Camissombo Sede", "Aldeia de Cassanguidi"],
        },
        {
          name: "Capaia",
          lat: -8.358,
          lng: 20.188,
          localities: ["Capaia Sede", "Aldeia de Mussungue"],
        },
        {
          name: "Xá-Cassau",
          lat: -8.626,
          lng: 20.878,
          localities: ["Xá-Cassau Sede", "Aldeia de Txicumbi"],
        },
      ],
    },
    {
      name: "Chitato (Dundo)",
      lat: -7.3725,
      lng: 20.8333,
      communes: [
        {
          name: "Dundo",
          lat: -7.3725,
          lng: 20.8333,
          localities: ["Dundo Centro", "Bairro Sassamba"],
        },
      ],
    },
    { name: "Cambulo", lat: -7.73, lng: 21.15 },
    { name: "Capenda-Camulemba", lat: -9.4167, lng: 18.4333 },
    { name: "Caungula", lat: -8.42, lng: 18.62 },
    { name: "Cuango", lat: -9.145, lng: 17.98 },
    { name: "Cuílo", lat: -7.93, lng: 19.5 },
    { name: "Lóvua", lat: -7.32, lng: 20.15 },
    { name: "Lubalo", lat: -9.07, lng: 19.27 },
    { name: "Xá-Muteba", lat: -9.58, lng: 17.82 },
  ],
  "Lunda Sul": [
    {
      name: "Saurimo",
      lat: -9.6608,
      lng: 20.3916,
      communes: [
        {
          name: "Saurimo",
          lat: -9.6608,
          lng: 20.3916,
          localities: ["Saurimo Centro", "Bairro Txizainga"],
        },
      ],
    },
    { name: "Cacolo", lat: -10.13, lng: 19.26 },
    { name: "Dala", lat: -11.04, lng: 20.2 },
    { name: "Muconda", lat: -10.6, lng: 21.32 },
  ],
  Malanje: [
    {
      name: "Malanje",
      lat: -9.5402,
      lng: 16.341,
      communes: [
        {
          name: "Malanje",
          lat: -9.5402,
          lng: 16.341,
          localities: ["Malanje Centro", "Mercado Central"],
        },
      ],
    },
    { name: "Cacuso", lat: -9.42, lng: 15.75 },
    { name: "Calandula", lat: -9.1, lng: 15.97 },
    { name: "Cangandala", lat: -9.8, lng: 16.43 },
  ],
  Luanda: [
    { name: "Luanda", lat: -8.8383, lng: 13.2344 },
    { name: "Viana", lat: -8.9035, lng: 13.3744 },
    { name: "Belas", lat: -8.995, lng: 13.25 },
    { name: "Cacuaco", lat: -8.7833, lng: 13.3667 },
  ],
  Bengo: [{ name: "Caxito", lat: -8.5785, lng: 13.6643 }],
  Benguela: [
    { name: "Benguela", lat: -12.5763, lng: 13.4055 },
    { name: "Lobito", lat: -12.3644, lng: 13.5366 },
  ],
  Bié: [{ name: "Cuíto", lat: -12.3833, lng: 16.9333 }],
  Cabinda: [{ name: "Cabinda", lat: -5.55, lng: 12.2 }],
  "Cuando Cubango": [{ name: "Menongue", lat: -14.6585, lng: 17.691 }],
  "Cuanza Norte": [{ name: "Ndalatando", lat: -9.2978, lng: 14.9116 }],
  "Cuanza Sul": [{ name: "Sumbe", lat: -11.2061, lng: 13.8437 }],
  Cunene: [{ name: "Ondjiva", lat: -17.0667, lng: 15.7333 }],
  Huambo: [{ name: "Huambo", lat: -12.7761, lng: 15.7392 }],
  Huíla: [{ name: "Lubango", lat: -14.9172, lng: 13.4925 }],
  Moxico: [{ name: "Luena", lat: -11.7833, lng: 19.9167 }],
  Namibe: [{ name: "Moçâmedes", lat: -15.1961, lng: 12.1522 }],
  Uíge: [{ name: "Uíge", lat: -7.6087, lng: 15.0613 }],
  Zaire: [{ name: "Mbanza Kongo", lat: -6.2675, lng: 14.24 }],
};

export const PROVINCE_NAMES = Object.keys(PROVINCES);

export const FUCAUMA = { lat: -8.352, lng: 20.822 };
export const LUCAPA = { lat: -8.4197, lng: 20.7447 };

export function municipalitiesOf(province: string) {
  return PROVINCES[province] ?? [];
}

export function municipalityInfo(province: string, municipality: string) {
  return municipalitiesOf(province).find((m) => m.name === municipality);
}

export function communesOf(province: string, municipality: string) {
  const m = municipalityInfo(province, municipality);
  return (
    m?.communes ?? (m ? [{ name: m.name, lat: m.lat, lng: m.lng, localities: [] as string[] }] : [])
  );
}

export function localityCoords(
  province: string,
  municipality: string,
  commune: string,
  locality: string,
) {
  if (locality === "Fucaúma") return FUCAUMA;
  const c = communesOf(province, municipality).find((x) => x.name === commune);
  if (c) return { lat: c.lat, lng: c.lng };
  const m = municipalityInfo(province, municipality);
  return m ? { lat: m.lat, lng: m.lng } : LUCAPA;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Approximate road corridors (demo) used to draw plausible routes from the pilot area.
const CORRIDORS: Record<string, [number, number][]> = {
  Malanje: [
    [-8.4197, 20.7447],
    [-8.62, 20.3],
    [-8.86, 19.82],
    [-9.08, 19.28],
    [-9.28, 18.86],
    [-9.4167, 18.4333],
    [-9.52, 18.1],
    [-9.58, 17.82],
    [-9.6, 17.35],
    [-9.57, 16.85],
    [-9.5402, 16.341],
  ],
  Saurimo: [
    [-8.4197, 20.7447],
    [-8.72, 20.66],
    [-9.02, 20.58],
    [-9.33, 20.5],
    [-9.6608, 20.3916],
  ],
  "Chitato (Dundo)": [
    [-8.4197, 20.7447],
    [-8.12, 20.79],
    [-7.86, 20.84],
    [-7.62, 20.86],
    [-7.3725, 20.8333],
  ],
};

export function buildRoute(origin: Stop, destination: Stop): [number, number][] {
  const start: [number, number] = [origin.lat, origin.lng];
  const end: [number, number] = [destination.lat, destination.lng];
  const corridor = CORRIDORS[destination.municipality];
  const nearLucapa = haversineKm(origin, LUCAPA) < 40;
  if (corridor && nearLucapa) {
    const pts: [number, number][] = [start];
    if (haversineKm(origin, LUCAPA) > 1) pts.push(corridor[0]);
    pts.push(...corridor.slice(1, -1));
    pts.push(end);
    return pts;
  }
  // Fallback: gently curved line with intermediate points
  const pts: [number, number][] = [];
  const steps = 8;
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const bow = Math.sin(t * Math.PI) * 0.08;
    pts.push([start[0] + dx * t - dy * bow, start[1] + dy * t + dx * bow]);
  }
  return pts;
}

export function routeLengthKm(route: [number, number][]) {
  let d = 0;
  for (let i = 1; i < route.length; i++)
    d += haversineKm(
      { lat: route[i - 1][0], lng: route[i - 1][1] },
      { lat: route[i][0], lng: route[i][1] },
    );
  // Roads are longer than straight segments
  return Math.round(d * 1.18);
}

export function pointAlong(route: [number, number][], progress: number): [number, number] {
  if (route.length === 0) return [LUCAPA.lat, LUCAPA.lng];
  if (progress <= 0) return route[0];
  if (progress >= 100) return route[route.length - 1];
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    const d = haversineKm(
      { lat: route[i - 1][0], lng: route[i - 1][1] },
      { lat: route[i][0], lng: route[i][1] },
    );
    segs.push(d);
    total += d;
  }
  let target = (progress / 100) * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i]) {
      const t = segs[i] === 0 ? 0 : target / segs[i];
      const a = route[i];
      const b = route[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    target -= segs[i];
  }
  return route[route.length - 1];
}

export function splitRoute(route: [number, number][], progress: number) {
  const pos = pointAlong(route, progress);
  if (route.length < 2) return { done: route, rest: route, pos };
  const total = route.length - 1;
  // find segment index of pos by progress through cumulative distance
  let acc = 0;
  const segs: number[] = [];
  for (let i = 1; i < route.length; i++) {
    const d = haversineKm(
      { lat: route[i - 1][0], lng: route[i - 1][1] },
      { lat: route[i][0], lng: route[i][1] },
    );
    segs.push(d);
    acc += d;
  }
  let target = (progress / 100) * acc;
  let idx = 0;
  for (; idx < segs.length; idx++) {
    if (target <= segs[idx]) break;
    target -= segs[idx];
  }
  idx = Math.min(idx, total - 1);
  const done = [...route.slice(0, idx + 1), pos];
  const rest = [pos, ...route.slice(idx + 1)];
  return { done, rest, pos };
}

export function nearestLabel(pos: [number, number]) {
  const candidates: { name: string; lat: number; lng: number }[] = [];
  for (const [prov, list] of Object.entries(PROVINCES)) {
    if (!["Lunda Norte", "Lunda Sul", "Malanje"].includes(prov)) continue;
    for (const m of list) candidates.push({ name: m.name, lat: m.lat, lng: m.lng });
  }
  let best = candidates[0];
  let bd = Infinity;
  for (const c of candidates) {
    const d = haversineKm({ lat: pos[0], lng: pos[1] }, c);
    if (d < bd) {
      bd = d;
      best = c;
    }
  }
  return bd < 12 ? `Em ${best.name}` : `A ${Math.round(bd)} km de ${best.name}`;
}
