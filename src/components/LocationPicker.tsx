import { useState } from "react";
import { Crosshair, MapPinned } from "lucide-react";
import type { Place } from "../data/types";
import { communesOf, localityCoords, municipalitiesOf, PROVINCE_NAMES } from "../data/geo";
import { Button, Field, Input, Select } from "./ui";
import { MapView } from "./MapView";
import { toast } from "../store/db";

export const emptyPlace = (): Place => ({
  province: "Lunda Norte",
  municipality: "Lucapa",
  commune: "Lucapa",
  locality: "Fucaúma",
  address: "",
  lat: -8.352,
  lng: 20.822,
  gpsSource: "manual",
});

export function LocationPicker({
  value,
  onChange,
  showMap = true,
  compact,
}: {
  value: Place;
  onChange: (p: Place) => void;
  showMap?: boolean;
  compact?: boolean;
}) {
  const [mapOpen, setMapOpen] = useState(false);
  const munis = municipalitiesOf(value.province);
  const communes = communesOf(value.province, value.municipality);
  const localities = communes.find((c) => c.name === value.commune)?.localities ?? [];
  const set = (patch: Partial<Place>) => {
    const next = { ...value, ...patch };
    if (patch.province || patch.municipality || patch.commune || patch.locality) {
      const c = localityCoords(next.province, next.municipality, next.commune, next.locality);
      next.lat = c.lat;
      next.lng = c.lng;
      next.gpsSource = "manual";
    }
    onChange(next);
  };
  const useGps = () => {
    if (!navigator.geolocation) return toast("GPS não disponível neste dispositivo.", "error");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          ...value,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          gpsSource: "device",
        });
        toast("Localização GPS do dispositivo registada.");
      },
      () => toast("Não foi possível obter o GPS. Selecione no mapa.", "warning"),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };
  return (
    <div className="space-y-3">
      <div className={compact ? "grid grid-cols-2 gap-3" : "grid grid-cols-1 gap-3 sm:grid-cols-2"}>
        <Field label="Província" required>
          <Select
            value={value.province}
            onChange={(e) => {
              const m = municipalitiesOf(e.target.value)[0];
              const c = m ? communesOf(e.target.value, m.name)[0] : undefined;
              set({
                province: e.target.value,
                municipality: m?.name ?? "",
                commune: c?.name ?? "",
                locality: c?.localities?.[0] ?? "",
              });
            }}
          >
            {PROVINCE_NAMES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Município" required>
          <Select
            value={value.municipality}
            onChange={(e) => {
              const c = communesOf(value.province, e.target.value)[0];
              set({
                municipality: e.target.value,
                commune: c?.name ?? e.target.value,
                locality: c?.localities?.[0] ?? "",
              });
            }}
          >
            {munis.map((m) => (
              <option key={m.name}>{m.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Comuna" required>
          <Select
            value={value.commune}
            onChange={(e) =>
              set({
                commune: e.target.value,
                locality: communes.find((c) => c.name === e.target.value)?.localities?.[0] ?? "",
              })
            }
          >
            {communes.map((c) => (
              <option key={c.name}>{c.name}</option>
            ))}
          </Select>
        </Field>
        <Field label="Bairro, aldeia ou localidade" required>
          <Input
            list="agro-localities"
            value={value.locality}
            onChange={(e) => set({ locality: e.target.value })}
            placeholder="Ex.: Fucaúma"
          />
          <datalist id="agro-localities">
            {localities.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </Field>
      </div>
      <Field
        label="Endereço ou descrição da localização"
        hint="Pontos de referência que ajudem agentes e transportadores a chegar."
      >
        <Input
          value={value.address ?? ""}
          onChange={(e) => onChange({ ...value, address: e.target.value })}
          placeholder="Ex.: junto à escola primária, casa de adobe com portão verde"
        />
      </Field>
      {showMap && (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-stone-600">
              <span className="font-semibold text-stone-800">Coordenadas: </span>
              <span className="font-mono">
                {value.lat.toFixed(4)}, {value.lng.toFixed(4)}
              </span>
              <span className="ml-2 text-stone-500">
                (
                {value.gpsSource === "device"
                  ? "GPS do dispositivo"
                  : value.gpsSource === "map"
                    ? "selecionado no mapa"
                    : "aproximado pela localidade"}
                )
              </span>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                icon={<Crosshair className="size-3.5" />}
                onClick={useGps}
              >
                Usar GPS
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={<MapPinned className="size-3.5" />}
                onClick={() => setMapOpen((v) => !v)}
              >
                {mapOpen ? "Fechar mapa" : "Escolher no mapa"}
              </Button>
            </div>
          </div>
          {mapOpen && (
            <div className="mt-3">
              <MapView
                className="h-64"
                markers={[
                  {
                    id: "sel",
                    lat: value.lat,
                    lng: value.lng,
                    kind: "pin",
                    label: "Localização selecionada",
                  },
                ]}
                fitKey={`${value.province}-${value.municipality}-${value.commune}`}
                onMapClick={(lat, lng) => onChange({ ...value, lat, lng, gpsSource: "map" })}
              />
              <p className="mt-1.5 text-[11px] text-stone-500">
                Toque no mapa para marcar a localização exata.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
