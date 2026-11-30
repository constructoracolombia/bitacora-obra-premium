'use client'

import { useState, useEffect } from 'react'
import { HelpCircle, X, ChevronDown, ChevronUp, Lightbulb } from 'lucide-react'

type Paso = {
  titulo: string
  desc: string
}

type Props = {
  id: string       // clave única para localStorage
  titulo: string
  pasos: Paso[]
  tip?: string
}

export default function GuiaUso({ id, titulo, pasos, tip }: Props) {
  const clave = `guia_cerrada_${id}`
  const [visible, setVisible]     = useState(false)
  const [expandida, setExpandida] = useState(true)

  useEffect(() => {
    setVisible(localStorage.getItem(clave) !== 'true')
  }, [clave])

  function cerrar() {
    localStorage.setItem(clave, 'true')
    setVisible(false)
  }

  function reabrir() {
    localStorage.removeItem(clave)
    setVisible(true)
    setExpandida(true)
  }

  if (!visible) {
    return (
      <button
        onClick={reabrir}
        className="mb-5 flex items-center gap-1.5 text-xs text-gray-700 hover:text-blue-700 transition-colors"
      >
        <HelpCircle size={13} />
        ¿Cómo funciona esta sección?
      </button>
    )
  }

  return (
    <div className="mb-5 bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
      {/* Header de la guía */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
        <button
          onClick={() => setExpandida(v => !v)}
          className="flex items-center gap-2.5 text-sm font-semibold text-gray-900 hover:text-blue-700 transition-colors"
        >
          <span className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-100 flex items-center justify-center">
            <HelpCircle size={15} className="text-blue-700" />
          </span>
          {titulo}
          {expandida
            ? <ChevronUp size={14} className="text-gray-700" />
            : <ChevronDown size={14} className="text-gray-700" />}
        </button>
        <button
          onClick={cerrar}
          title="Ocultar guía"
          className="text-gray-600 hover:text-gray-900 transition-colors p-1 -mr-1 rounded hover:bg-gray-100"
        >
          <X size={15} />
        </button>
      </div>

      {/* Pasos */}
      {expandida && (
        <div className="px-5 py-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {pasos.map((paso, i) => (
              <div key={i} className="relative flex-1 min-w-0">
                <div className="h-full rounded-lg border border-gray-200 bg-gray-50 px-3.5 py-3">
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className="flex-shrink-0 w-5 h-5 rounded-full bg-gradient-to-br from-blue-600 to-blue-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                      {i + 1}
                    </div>
                    <p className="text-xs font-semibold text-gray-900 leading-tight">{paso.titulo}</p>
                  </div>
                  <p className="text-xs text-gray-700 leading-relaxed">{paso.desc}</p>
                </div>

                {/* Flecha entre pasos (solo desktop, no en el último) */}
                {i < pasos.length - 1 && (
                  <div className="hidden sm:flex absolute top-1/2 -right-3 -translate-y-1/2 z-10 items-center justify-center w-5 h-5 rounded-full bg-white border border-gray-300 text-gray-700">
                    <span className="text-[10px] leading-none">→</span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Tip opcional */}
          {tip && (
            <div className="mt-3 flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
              <Lightbulb size={14} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-900 leading-relaxed">
                <span className="font-semibold">Tip:</span> {tip}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
