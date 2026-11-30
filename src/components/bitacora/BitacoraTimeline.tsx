"use client";

import { useState } from "react";
import { Pencil, Trash2, PlayCircle, X, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

// Timeline de Bitácora (2026-11-30, pedido explícito de Javier: "mejora esta
// app con las mejoras que ha tenido la sección de bitácora de ConstruApps")
// -- port 1:1 del mismo componente de construapps/src/components/bitacora/
// BitacoraTimeline.tsx, para no mantener dos implementaciones del agrupado
// por fecha + riel + tarjetas + lightbox. Reemplaza el ListaAvances plano
// que tenía /bitacora.
export type BitacoraTimelineEntry = {
  id: string;
  fecha: string; // YYYY-MM-DD
  titulo: string;
  descripcion: string | null;
  proyectoNombre: string;
  proyectoEstado?: "ACTIVO" | "PAUSADO" | "FINALIZADO";
  imagenes: string[];
  videoUrl?: string | null;
};

const ESTADO_DOT: Record<string, string> = {
  ACTIVO: "bg-emerald-500",
  PAUSADO: "bg-amber-500",
  FINALIZADO: "bg-gray-400",
};

function formatearEncabezadoFecha(fecha: string): string {
  const d = new Date(`${fecha}T00:00:00`);
  const texto = d.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export default function BitacoraTimeline<T>({
  entradas,
  loading,
  emptyLabel = "Sin avances registrados. Agrega el primero con el botón de arriba.",
  getItem,
  onEditar,
  onEliminar,
}: {
  entradas: T[];
  loading: boolean;
  emptyLabel?: string;
  getItem: (e: T) => BitacoraTimelineEntry;
  onEditar: (e: T) => void;
  onEliminar: (e: T) => void;
}) {
  const [lightbox, setLightbox] = useState<{ imagenes: string[]; indice: number } | null>(null);

  if (loading) return <div className="flex justify-center py-16 text-sm text-gray-400">Cargando...</div>;
  if (entradas.length === 0) return <div className="py-16 text-center text-sm text-gray-400">{emptyLabel}</div>;

  // Agrupa por fecha preservando el orden recibido (ya viene ordenado por
  // fecha desc desde el llamador) -- entradas de la misma fecha llegan
  // contiguas, así que un solo barrido alcanza.
  const grupos: { fecha: string; filas: { raw: T; item: BitacoraTimelineEntry }[] }[] = [];
  for (const raw of entradas) {
    const item = getItem(raw);
    const grupoActual = grupos[grupos.length - 1];
    if (grupoActual && grupoActual.fecha === item.fecha) grupoActual.filas.push({ raw, item });
    else grupos.push({ fecha: item.fecha, filas: [{ raw, item }] });
  }

  return (
    <div className="space-y-5">
      {grupos.map((grupo) => (
        <div key={grupo.fecha}>
          <div className="mb-2.5 flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-blue-500" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{formatearEncabezadoFecha(grupo.fecha)}</h3>
          </div>
          <div className="relative pl-7">
            {grupo.filas.length > 1 && <div className="absolute bottom-3 left-[9px] top-3 w-px bg-gray-200" />}
            {grupo.filas.map(({ raw, item }) => (
              <div key={item.id} className="relative py-1.5 first:pt-0 last:pb-0">
                <span className="absolute left-[9px] top-[1.65rem] size-2.5 -translate-x-1/2 rounded-full border-2 border-white bg-blue-500 shadow-[0_0_0_3px_rgba(59,130,246,0.15)]" />
                <TarjetaAvance item={item} onEditar={() => onEditar(raw)} onEliminar={() => onEliminar(raw)} onAbrirFoto={(idx) => setLightbox({ imagenes: item.imagenes, indice: idx })} />
              </div>
            ))}
          </div>
        </div>
      ))}

      {lightbox && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4" onClick={() => setLightbox(null)}>
          <button onClick={() => setLightbox(null)} className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"><X className="size-5" /></button>
          {lightbox.imagenes.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setLightbox((lb) => lb && { ...lb, indice: (lb.indice - 1 + lb.imagenes.length) % lb.imagenes.length }); }}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:left-6"
            ><ChevronLeft className="size-5" /></button>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox.imagenes[lightbox.indice]} alt="" className="max-h-[85vh] max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          {lightbox.imagenes.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setLightbox((lb) => lb && { ...lb, indice: (lb.indice + 1) % lb.imagenes.length }); }}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 sm:right-6"
            ><ChevronRight className="size-5" /></button>
          )}
        </div>
      )}
    </div>
  );
}

function TarjetaAvance({ item, onEditar, onEliminar, onAbrirFoto }: {
  item: BitacoraTimelineEntry; onEditar: () => void; onEliminar: () => void; onAbrirFoto: (indice: number) => void;
}) {
  const [expandida, setExpandida] = useState(false);
  const cuerpo = item.descripcion;
  const esLargo = (cuerpo?.length ?? 0) > 140;
  const cuerpoMostrado = esLargo && !expandida ? `${cuerpo!.slice(0, 140).trimEnd()}…` : cuerpo;

  return (
    <div className="group rounded-xl border border-gray-200 bg-white px-3.5 py-3 transition-colors hover:border-gray-300">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
              {item.proyectoEstado && <span className={cn("size-1.5 rounded-full", ESTADO_DOT[item.proyectoEstado])} />}
              {item.proyectoNombre}
            </span>
            {item.videoUrl && <PlayCircle className="size-3.5 shrink-0 text-blue-500" />}
          </div>
          <p className="text-sm font-medium leading-snug text-gray-900">{item.titulo}</p>
          {cuerpo && (
            <p className="mt-0.5 text-xs leading-relaxed text-gray-500">
              {cuerpoMostrado}{" "}
              {esLargo && (
                <button onClick={() => setExpandida((v) => !v)} className="font-medium text-blue-600 hover:text-blue-700">
                  {expandida ? "Ver menos" : "Ver más"}
                </button>
              )}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center opacity-70 transition-opacity group-hover:opacity-100">
          <button onClick={onEditar} className="flex size-7 items-center justify-center rounded-lg text-gray-300 hover:bg-blue-50 hover:text-blue-600"><Pencil className="size-3.5" /></button>
          <button onClick={onEliminar} className="flex size-7 items-center justify-center rounded-lg text-gray-300 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-3.5" /></button>
        </div>
      </div>

      {item.imagenes.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {item.imagenes.map((url, idx) => (
            <button key={idx} onClick={() => onAbrirFoto(idx)} className="size-14 shrink-0 overflow-hidden rounded-lg border border-gray-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
