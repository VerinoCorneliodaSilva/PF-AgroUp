import { useEffect, useMemo, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Circle,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import {
  Building2,
  Caravan,
  Flag,
  MapPin,
  Package,
  Sprout,
  Store,
  Truck,
  UserRound,
  ClipboardList,
} from "lucide-react";
import { cn } from "./ui";

export type MarkerKind =
  | "unit"
  | "mobile"
  | "point"
  | "agent"
  | "farmer"
  | "product"
  | "order"
  | "truck"
  | "origin"
  | "destination"
  | "pin";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: MarkerKind;
  label?: string;
  color?: string;
  pulse?: boolean;
  selected?: boolean;
  onClick?: () => void;
}

export interface MapLine {
  id: string;
  points: [number, number][];
  color?: string;
  dashed?: boolean;
  weight?: number;
  opacity?: number;
}

const KIND_STYLE: Record<MarkerKind, { color: string; Icon: typeof Truck }> = {
  unit: { color: "#123c29", Icon: Building2 },
  mobile: { color: "#1f5e40", Icon: Caravan },
  point: { color: "#4f8f68", Icon: Store },
  agent: { color: "#69a034", Icon: UserRound },
  farmer: { color: "#7a5c2e", Icon: Sprout },
  product: { color: "#b7791f", Icon: Package },
  order: { color: "#475569", Icon: ClipboardList },
  truck: { color: "#d97706", Icon: Truck },
  origin: { color: "#123c29", Icon: MapPin },
  destination: { color: "#b91c1c", Icon: Flag },
  pin: { color: "#123c29", Icon: MapPin },
};

const iconCache = new Map<string, L.DivIcon>();
function iconFor(kind: MarkerKind, color?: string, selected?: boolean, pulse?: boolean) {
  const key = `${kind}|${color}|${selected}|${pulse}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const s = KIND_STYLE[kind];
  const c = color ?? s.color;
  const size = kind === "truck" ? 34 : selected ? 32 : 26;
  const svg = renderToStaticMarkup(
    <s.Icon color="white" size={kind === "truck" ? 18 : 14} strokeWidth={2.2} />,
  );
  const html = `<div style="position:relative;width:${size}px;height:${size}px">
    ${pulse ? `<span class="agro-pulse" style="position:absolute;inset:0;border-radius:9999px;background:${c};opacity:.5"></span>` : ""}
    <div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${c};display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.28);border:2px solid ${selected ? "#facc15" : "white"}">${svg}</div>
  </div>`;
  const icon = L.divIcon({
    html,
    className: "agro-pin",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
  iconCache.set(key, icon);
  return icon;
}

function FitBounds({ points, fitKey }: { points: [number, number][]; fitKey?: string }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => {
      map.invalidateSize();
      if (points.length === 1) map.setView(points[0], 12);
      else if (points.length > 1)
        map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 13 });
    }, 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, map]);
  return null;
}

function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onClick(e.latlng.lat, e.latlng.lng) });
  return null;
}

export function MapView({
  markers = [],
  lines = [],
  circles = [],
  className,
  fitKey,
  onMapClick,
  children,
  center = [-8.42, 20.74],
  zoom = 9,
  wheelZoom = false,
}: {
  markers?: MapMarker[];
  lines?: MapLine[];
  circles?: { id: string; lat: number; lng: number; radiusKm: number; color?: string }[];
  className?: string;
  fitKey?: string;
  onMapClick?: (lat: number, lng: number) => void;
  children?: ReactNode;
  center?: [number, number];
  zoom?: number;
  wheelZoom?: boolean;
}) {
  const points = useMemo(() => {
    const p: [number, number][] = markers.map((m) => [m.lat, m.lng]);
    lines.forEach((l) => p.push(...l.points));
    return p;
  }, [markers, lines]);
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-stone-200 bg-stone-100",
        className,
      )}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom
        className="h-full w-full"
        style={{ minHeight: 200 }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
        />
        {circles.map((c) => (
          <Circle
            key={c.id}
            center={[c.lat, c.lng]}
            radius={c.radiusKm * 1000}
            pathOptions={{
              color: c.color ?? "#1f5e40",
              weight: 1,
              fillOpacity: 0.06,
              dashArray: "4 4",
            }}
          />
        ))}
        {lines.map((l) => (
          <Polyline
            key={l.id}
            positions={l.points}
            pathOptions={{
              color: l.color ?? "#1f5e40",
              weight: l.weight ?? 4,
              dashArray: l.dashed ? "6 8" : undefined,
              opacity: l.opacity ?? 0.9,
              lineCap: "round",
            }}
          />
        ))}
        {markers.map((m) => (
          <Marker
            key={m.id}
            position={[m.lat, m.lng]}
            icon={iconFor(m.kind, m.color, m.selected, m.pulse)}
            eventHandlers={m.onClick ? { click: m.onClick } : undefined}
            zIndexOffset={m.kind === "truck" ? 1000 : m.selected ? 500 : 0}
          >
            {m.label && (
              <Tooltip direction="top" offset={[0, -14]} opacity={0.95}>
                <span className="text-xs font-semibold">{m.label}</span>
              </Tooltip>
            )}
          </Marker>
        ))}
        <FitBounds points={points} fitKey={fitKey} />
        {onMapClick && <ClickHandler onClick={onMapClick} />}
      </MapContainer>
      {children}
    </div>
  );
}

export function MapLegend({ items }: { items: { kind: MarkerKind; label: string }[] }) {
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex max-w-[70%] flex-wrap gap-x-3 gap-y-1 rounded-lg bg-white/95 px-3 py-2 text-[11px] font-semibold text-stone-700 shadow">
      {items.map((i) => (
        <span key={i.kind + i.label} className="inline-flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-full"
            style={{ background: KIND_STYLE[i.kind].color }}
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}
