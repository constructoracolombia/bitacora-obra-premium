"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Search, X, Check } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase-client";
import { cn } from "@/lib/utils";

// Checklist de hitos de obra por proyecto (2026-11-30, pedido explícito de
// Javier: "falto Hitos (es como bitácora de la cuenta admin con todo lo que
// está en la sección bitácora)") -- port 1:1 de construapps/src/app/
// dashboard/bitacora/hitos/page.tsx (la misma cuenta fundador lee esta
// misma tabla proyectos_hitos desde ese otro repo, sobre la misma instancia
// de Supabase), acá con llamadas directas al cliente en vez de pasar por
// una API route, mismo patrón que el resto de páginas de esta app.
const HITOS_OBRA = ["Estuco", "Mortero", "Enchape", "Carpintería", "Mesón/Barra", "Divisiones vidrio", "Drywall", "Última mano"] as const;
type HitoObra = (typeof HITOS_OBRA)[number];

interface Proyecto {
  id: string;
  cliente_nombre: string;
  direccion: string | null;
  estado: string;
  fecha_inicio: string | null;
}

interface HitoFila {
  proyecto_id: string;
  hito: string;
  completado: boolean;
  material_listo: boolean;
}

type EstadoHito = { material: boolean; terminado: boolean };
type Tipo = "material" | "terminado";

const ESTADOS = ["ACTIVO", "TODOS", "PAUSADO", "FINALIZADO"] as const;

const ESTADO_BADGE: Record<string, string> = {
  ACTIVO: "bg-green-50 text-green-700 ring-1 ring-green-200",
  PAUSADO: "bg-yellow-50 text-yellow-700 ring-1 ring-yellow-200",
  FINALIZADO: "bg-gray-50 text-gray-600 ring-1 ring-gray-200",
};

const formatoCOP = (valor: number) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    minimumFractionDigits: 0,
  }).format(valor);

function claveHito(proyectoId: string, hito: string) {
  return `${proyectoId}::${hito}`;
}

export default function HitosPage() {
  const router = useRouter();
  const supabase = getSupabaseClient();
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [hitos, setHitos] = useState<Map<string, EstadoHito>>(new Map());
  const [pagados, setPagados] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<string>("ACTIVO");
  const [busqueda, setBusqueda] = useState("");
  const [actividadFiltro, setActividadFiltro] = useState<"TODAS" | HitoObra>("TODAS");
  const [guardando, setGuardando] = useState<string | null>(null); // `${clave}:${tipo}` en vuelo

  async function cargar() {
    setLoading(true);
    const [proyRes, hitosRes, cobrosRes] = await Promise.all([
      supabase.from("proyectos_maestro").select("id, cliente_nombre, direccion, estado, fecha_inicio").order("created_at", { ascending: false }),
      supabase.from("proyectos_hitos").select("proyecto_id, hito, completado, completado_en, material_listo, material_listo_en"),
      // "Pagado" -- dinero ya cobrado a ese cliente. Un proyecto puede tener
      // varias cuentas (contrato + adicionales), así que se suma monto_cobrado.
      supabase.from("cuentas_por_cobrar").select("proyecto_id, monto_cobrado").not("proyecto_id", "is", null),
    ]);
    setProyectos((proyRes.data ?? []) as Proyecto[]);

    const mapa = new Map<string, EstadoHito>();
    for (const fila of (hitosRes.data ?? []) as HitoFila[]) {
      mapa.set(claveHito(fila.proyecto_id, fila.hito), { material: fila.material_listo, terminado: fila.completado });
    }
    setHitos(mapa);

    const pagadoPorProyecto: Record<string, number> = {};
    for (const fila of (cobrosRes.data ?? []) as { proyecto_id: string | null; monto_cobrado: number | null }[]) {
      if (!fila.proyecto_id) continue;
      pagadoPorProyecto[fila.proyecto_id] = (pagadoPorProyecto[fila.proyecto_id] ?? 0) + Number(fila.monto_cobrado ?? 0);
    }
    setPagados(pagadoPorProyecto);

    setLoading(false);
  }

  useEffect(() => {
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function aplicar(mapa: Map<string, EstadoHito>, proyectoId: string, hito: string, tipo: Tipo, valor: boolean) {
    const next = new Map(mapa);
    const clave = claveHito(proyectoId, hito);
    const actual = next.get(clave) ?? { material: false, terminado: false };
    next.set(clave, { ...actual, [tipo]: valor });
    return next;
  }

  async function toggle(proyectoId: string, hito: HitoObra, tipo: Tipo, valorActual: boolean) {
    const clave = `${claveHito(proyectoId, hito)}:${tipo}`;
    setGuardando(clave);
    setHitos((prev) => aplicar(prev, proyectoId, hito, tipo, !valorActual));

    const payload: Record<string, unknown> = { proyecto_id: proyectoId, hito };
    if (tipo === "material") {
      payload.material_listo = !valorActual;
      payload.material_listo_en = !valorActual ? new Date().toISOString() : null;
    } else {
      payload.completado = !valorActual;
      payload.completado_en = !valorActual ? new Date().toISOString() : null;
    }
    const { error } = await supabase.from("proyectos_hitos").upsert(payload, { onConflict: "proyecto_id,hito" });
    setGuardando(null);

    if (error) {
      // Revertir el optimista si el servidor rechazó el cambio.
      setHitos((prev) => aplicar(prev, proyectoId, hito, tipo, valorActual));
      alert("Error: " + error.message);
    }
  }

  const proyectosFiltrados = useMemo(
    () =>
      proyectos
        .filter((p) => filtro === "TODOS" || p.estado === filtro)
        .filter((p) => p.cliente_nombre.toLowerCase().includes(busqueda.toLowerCase()) || (p.direccion ?? "").toLowerCase().includes(busqueda.toLowerCase()))
        // "Falta X" -- solo proyectos donde esa actividad todavía no quedó
        // Terminada (sin importar si el material ya llegó o no).
        .filter((p) => actividadFiltro === "TODAS" || !hitos.get(claveHito(p.id, actividadFiltro))?.terminado),
    [proyectos, filtro, busqueda, actividadFiltro, hitos],
  );

  return (
    <div className="min-h-screen bg-white p-4 sm:p-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex items-center gap-3">
          <ClipboardCheck className="size-6 text-[#007AFF]" />
          <h1 className="text-2xl font-semibold text-gray-900">Hitos de Obra</h1>
        </div>

        <div className="mb-5 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o dirección..."
              className="h-11 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-9 text-gray-900 placeholder:text-gray-400 focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/10 sm:h-10"
            />
            {busqueda && (
              <button onClick={() => setBusqueda("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <div className="flex gap-2 overflow-x-auto">
                {ESTADOS.map((e) => (
                  <button
                    key={e}
                    onClick={() => setFiltro(e)}
                    className={cn(
                      "shrink-0 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors sm:py-1.5",
                      filtro === e ? "bg-[#007AFF] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200",
                    )}
                  >
                    {e === "TODOS" ? "Todos" : e.charAt(0) + e.slice(1).toLowerCase() + "s"}
                  </button>
                ))}
              </div>
              <select
                value={actividadFiltro}
                onChange={(e) => setActividadFiltro(e.target.value as "TODAS" | HitoObra)}
                className={cn(
                  "h-11 rounded-lg border px-3 text-sm font-medium sm:h-auto sm:py-1.5",
                  actividadFiltro === "TODAS" ? "border-gray-200 bg-gray-100 text-gray-600" : "border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]",
                )}
              >
                <option value="TODAS">Falta alguna actividad...</option>
                {HITOS_OBRA.map((hito) => (
                  <option key={hito} value={hito}>Falta: {hito}</option>
                ))}
              </select>
            </div>
            <div className="hidden shrink-0 items-center gap-3 text-xs text-gray-500 sm:flex">
              <span className="inline-flex items-center gap-1"><span className="inline-block size-3 rounded border border-amber-400 bg-amber-400" /> Material</span>
              <span className="inline-flex items-center gap-1"><span className="inline-block size-3 rounded border border-green-500 bg-green-500" /> Terminado</span>
            </div>
          </div>
          {actividadFiltro !== "TODAS" && (
            <p className="text-xs text-gray-500">
              Mostrando <span className="font-semibold text-[#007AFF]">{proyectosFiltrados.length}</span> proyecto{proyectosFiltrados.length !== 1 ? "s" : ""} a los que les falta terminar <span className="font-semibold">{actividadFiltro}</span>.
            </p>
          )}
        </div>

        {loading && (
          <div className="flex items-center justify-center py-20">
            <div className="h-7 w-7 animate-spin rounded-full border-4 border-[#007AFF] border-r-transparent" />
          </div>
        )}

        {!loading && proyectosFiltrados.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <ClipboardCheck className="mb-3 size-14 text-gray-200" />
            <p className="text-sm text-gray-500">{busqueda ? `Sin resultados para "${busqueda}"` : "No hay proyectos en este filtro"}</p>
          </div>
        )}

        {!loading && proyectosFiltrados.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-gray-200">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50">
                    <th rowSpan={2} className="px-4 py-3 text-left font-medium text-gray-500 align-bottom">Proyecto</th>
                    <th rowSpan={2} className="px-4 py-3 text-left font-medium text-gray-500 align-bottom">Estado</th>
                    {HITOS_OBRA.map((hito) => (
                      <th key={hito} colSpan={2} className="border-l border-gray-200 px-2 py-2 text-center font-medium text-gray-500">
                        <span className="block max-w-[90px] leading-tight mx-auto">{hito}</span>
                      </th>
                    ))}
                    <th rowSpan={2} className="border-l border-gray-200 px-3 py-3 text-center font-medium text-gray-500 align-bottom">Pagado</th>
                    <th rowSpan={2} className="border-l border-gray-200 px-3 py-3 text-center font-medium text-gray-500 align-bottom">Avance</th>
                  </tr>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    {HITOS_OBRA.map((hito) => (
                      <Fragment key={hito}>
                        <th className="border-l border-gray-200 px-1.5 py-1.5 text-center text-[10px] font-medium text-gray-400">Mat.</th>
                        <th className="px-1.5 py-1.5 text-center text-[10px] font-medium text-gray-400">Term.</th>
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {proyectosFiltrados.map((proyecto, i) => {
                    const estadosHito = HITOS_OBRA.map((hito) => hitos.get(claveHito(proyecto.id, hito)) ?? { material: false, terminado: false });
                    const totalTerminados = estadosHito.filter((h) => h.terminado).length;
                    const todoListo = totalTerminados === HITOS_OBRA.length;
                    return (
                      <tr key={proyecto.id} className={cn("border-b border-gray-100 last:border-0", i % 2 === 0 ? "bg-white" : "bg-gray-50/40")}>
                        <td onClick={() => router.push(`/proyectos/${proyecto.id}`)} className="cursor-pointer px-4 py-3.5 font-medium text-gray-900 hover:text-[#007AFF]">
                          {proyecto.cliente_nombre}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", ESTADO_BADGE[proyecto.estado] ?? "bg-gray-50 text-gray-600 ring-1 ring-gray-200")}>
                            {proyecto.estado.charAt(0) + proyecto.estado.slice(1).toLowerCase()}
                          </span>
                        </td>
                        {HITOS_OBRA.map((hito, idx) => {
                          const estado = estadosHito[idx];
                          const claveMaterial = `${claveHito(proyecto.id, hito)}:material`;
                          const claveTerminado = `${claveHito(proyecto.id, hito)}:terminado`;
                          return (
                            <Fragment key={hito}>
                              <td className="border-l border-gray-100 px-1.5 py-3.5 text-center">
                                <button
                                  onClick={() => void toggle(proyecto.id, hito, "material", estado.material)}
                                  disabled={guardando === claveMaterial}
                                  title={`${hito} — Material`}
                                  className={cn(
                                    "inline-flex size-5 items-center justify-center rounded-md border transition-colors disabled:opacity-50",
                                    estado.material ? "border-amber-400 bg-amber-400 text-white" : "border-gray-300 bg-white hover:border-amber-400",
                                  )}
                                >
                                  {estado.material && <Check className="size-3.5" />}
                                </button>
                              </td>
                              <td className="px-1.5 py-3.5 text-center">
                                <button
                                  onClick={() => void toggle(proyecto.id, hito, "terminado", estado.terminado)}
                                  disabled={guardando === claveTerminado}
                                  title={`${hito} — Terminado`}
                                  className={cn(
                                    "inline-flex size-5 items-center justify-center rounded-md border transition-colors disabled:opacity-50",
                                    estado.terminado ? "border-green-500 bg-green-500 text-white" : "border-gray-300 bg-white hover:border-green-500",
                                  )}
                                >
                                  {estado.terminado && <Check className="size-3.5" />}
                                </button>
                              </td>
                            </Fragment>
                          );
                        })}
                        <td className="border-l border-gray-100 px-3 py-3.5 text-center">
                          <span className="text-xs font-semibold tabular-nums text-green-700">
                            {formatoCOP(pagados[proyecto.id] ?? 0)}
                          </span>
                        </td>
                        <td className="border-l border-gray-100 px-3 py-3.5 text-center">
                          <span className={cn("text-xs font-semibold tabular-nums", todoListo ? "text-green-600" : "text-gray-500")}>
                            {totalTerminados}/{HITOS_OBRA.length}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
