"use client";

import React, { useEffect } from "react";
import { createPortal } from "react-dom";

export interface HistorialEstadoItem {
  id: number;
  idEstadoAnterior?: number | null;
  estadoAnterior?: { id: number; nombre: string } | null;
  idEstadoNuevo?: number | null;
  estadoNuevo?: { id: number; nombre: string } | null;
  fecha: string | Date;
}

interface HistorialEstadosModalProps {
  isOpen: boolean;
  onClose: () => void;
  nroUsuario?: string;
  nombreUsuario?: string;
  estadoActual?: string | null;
  historial: HistorialEstadoItem[];
}

function formatearFechaHora(fecha: string | Date): string {
  try {
    const d = new Date(fecha);
    if (isNaN(d.getTime())) return "—";
    const dia = String(d.getDate()).padStart(2, "0");
    const mes = String(d.getMonth() + 1).padStart(2, "0");
    const anio = d.getFullYear();
    const hs = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${dia}/${mes}/${anio} · ${hs}:${min} hs`;
  } catch {
    return "—";
  }
}

export default function HistorialEstadosModal({
  isOpen,
  onClose,
  nroUsuario,
  nombreUsuario,
  estadoActual,
  historial,
}: HistorialEstadosModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100000,
        background: "rgba(15, 23, 42, 0.65)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "520px",
          maxHeight: "85vh",
          background: "#ffffff",
          borderRadius: "18px",
          boxShadow: "0 20px 50px rgba(15, 23, 42, 0.35)",
          border: "1px solid #e2e8f0",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          fontFamily: "'Plus Jakarta Sans', 'Outfit', system-ui, sans-serif",
        }}
      >
        {/* Cabecera */}
        <div
          style={{
            padding: "18px 22px",
            borderBottom: "1.5px solid #f1f5f9",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: "12px",
            background: "#f8fafc",
          }}
        >
          <div>
            <div
              style={{
                fontSize: "11px",
                fontWeight: 800,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                color: "#107c41",
                marginBottom: "4px",
              }}
            >
              Registro de movimientos
            </div>
            <h3
              style={{
                margin: 0,
                fontSize: "18px",
                fontWeight: 800,
                color: "#0f172a",
                lineHeight: 1.25,
              }}
            >
              Historial de Estados
            </h3>
            {(nroUsuario || nombreUsuario) && (
              <div
                style={{
                  marginTop: "4px",
                  fontSize: "13px",
                  fontWeight: 600,
                  color: "#475569",
                }}
              >
                {nroUsuario ? `Usuario #${nroUsuario}` : ""}
                {nroUsuario && nombreUsuario ? " — " : ""}
                {nombreUsuario || ""}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar historial"
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              background: "#ffffff",
              color: "#334155",
              fontSize: "16px",
              fontWeight: 800,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Estado actual destacado */}
        {estadoActual && (
          <div
            style={{
              padding: "10px 22px",
              background: "#f0fdf4",
              borderBottom: "1px solid #dcfce7",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              fontSize: "13px",
            }}
          >
            <span style={{ color: "#166534", fontWeight: 700 }}>Estado actual:</span>
            <span
              style={{
                background: "#107c41",
                color: "#ffffff",
                padding: "3px 10px",
                borderRadius: "999px",
                fontWeight: 800,
                fontSize: "12px",
              }}
            >
              {estadoActual}
            </span>
          </div>
        )}

        {/* Lista de cambios */}
        <div
          style={{
            padding: "18px 22px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          {historial.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "32px 16px",
                background: "#f8fafc",
                borderRadius: "14px",
                border: "1.5px dashed #cbd5e1",
                color: "#64748b",
              }}
            >
              <div style={{ fontSize: "15px", fontWeight: 800, color: "#0f172a", marginBottom: "4px" }}>
                Sin cambios registrados todavía
              </div>
              <div style={{ fontSize: "13px" }}>
                Cada vez que se cambie el estado de este usuario, quedará guardado aquí con su fecha y hora.
              </div>
            </div>
          ) : (
            historial.map((item, idx) => (
              <div
                key={item.id || idx}
                style={{
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: idx === 0 ? "#f8fafc" : "#ffffff",
                  border: idx === 0 ? "1.5px solid #cbd5e1" : "1px solid #e2e8f0",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                    fontSize: "12px",
                  }}
                >
                  <span style={{ fontWeight: 800, color: idx === 0 ? "#107c41" : "#64748b" }}>
                    {idx === 0 ? "Último cambio" : `Cambio #${historial.length - idx}`}
                  </span>
                  <span style={{ fontWeight: 700, color: "#475569" }}>
                    📅 {formatearFechaHora(item.fecha)}
                  </span>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <span
                    style={{
                      background: "#f1f5f9",
                      color: "#475569",
                      border: "1px solid #cbd5e1",
                      padding: "4px 10px",
                      borderRadius: "8px",
                      fontSize: "12.5px",
                      fontWeight: 700,
                    }}
                  >
                    {item.estadoAnterior?.nombre || "Sin estado"}
                  </span>
                  <span style={{ color: "#94a3b8", fontWeight: 900, fontSize: "14px" }}>→</span>
                  <span
                    style={{
                      background: "#dcfce7",
                      color: "#166534",
                      border: "1px solid #86efac",
                      padding: "4px 10px",
                      borderRadius: "8px",
                      fontSize: "12.5px",
                      fontWeight: 800,
                    }}
                  >
                    {item.estadoNuevo?.nombre || "Sin estado"}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pie */}
        <div
          style={{
            padding: "12px 22px",
            borderTop: "1.5px solid #f1f5f9",
            display: "flex",
            justifyContent: "flex-end",
            background: "#f8fafc",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "9px 20px",
              borderRadius: "10px",
              border: "none",
              background: "#0f172a",
              color: "#ffffff",
              fontSize: "13.5px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
