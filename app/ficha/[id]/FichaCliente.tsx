"use client";

import React, { useState, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { formatFechaImagen } from "@/lib/imageUtils";
import { parsearObservaciones } from "@/lib/observaciones";
import HistorialEstadosModal, { HistorialEstadoItem } from "@/app/components/HistorialEstadosModal";

interface ImagenItem {
  id: number;
  url: string;
  usuarioId: number;
  createdAt?: string | Date | null;
}

interface FichaClienteProps {
  usuario: {
    id: number;
    nroUsuario: string;
    nombre: string;
    domicilio: string | null;
    medidor: string | null;
    ruta: string | null;
    latitud: number | null;
    longitud: number | null;
    maps?: string | null;
    observaciones?: string | null;
    estado?: { id: number; nombre: string } | null;
    historialEstados?: HistorialEstadoItem[];
    estadoDepto?: { id: number; nombre: string } | null;
    tarifa?: { id: number; nombre: string } | null;
    esDepartamento?: boolean;
    fechaVtoFormatted?: string;
    tituloTarea?: string | null;
    listadoTitulo?: string | null;
    completado?: boolean;
    idListadoItem?: number | null;
    idListado?: number | null;
  };
  configEstado: {
    key: string;
    nombre: string;
    bg: string;
    text: string;
    border: string;
    dotColor?: string;
  };
  imagenes: ImagenItem[];
}

async function comprimirImagenAJpeg(file: File): Promise<File> {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const img = new window.Image();
      img.onload = () => {
        try {
          const MAX_DIM = 1920;
          let { width, height } = img;
          if (width > MAX_DIM || height > MAX_DIM) {
            if (width >= height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(file);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(url);
              if (!blob) {
                resolve(file);
                return;
              }
              const baseName = (file.name || "foto").replace(/\.[^.]+$/, "");
              const converted = new File([blob], `${baseName}.jpg`, {
                type: "image/jpeg",
              });
              resolve(converted);
            },
            "image/jpeg",
            0.85
          );
        } catch {
          URL.revokeObjectURL(url);
          resolve(file);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    } catch {
      resolve(file);
    }
  });
}

export default function FichaCliente({
  usuario,
  configEstado,
  imagenes,
}: FichaClienteProps) {
  const [listaImagenes, setListaImagenes] = useState<ImagenItem[]>(imagenes);
  const [fotoIndex, setFotoIndex] = useState(0);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [completado, setCompletado] = useState(!!usuario.completado);
  const [guardandoCompletado, setGuardandoCompletado] = useState(false);
  const [subiendoFotos, setSubiendoFotos] = useState(false);
  const [lat, setLat] = useState<number | null>(usuario.latitud);
  const [lon, setLon] = useState<number | null>(usuario.longitud);
  const [mapsUrl, setMapsUrl] = useState<string>(usuario.maps || "");
  const [mapsInput, setMapsInput] = useState<string>(usuario.maps || "");
  const [guardandoUbicacion, setGuardandoUbicacion] = useState(false);
  const [obteniendoGps, setObteniendoGps] = useState(false);
  const [showHistorialModal, setShowHistorialModal] = useState(false);
  const [avisoToast, setAvisoToast] = useState<{
    tipo: "done" | "undone" | "error";
    texto: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const camaraInputRef = useRef<HTMLInputElement | null>(null);
  const galeriaInputRef = useRef<HTMLInputElement | null>(null);

  const mostrarToast = (tipo: "done" | "undone" | "error", texto: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setAvisoToast({ tipo, texto });
    toastTimerRef.current = setTimeout(() => {
      setAvisoToast(null);
    }, 2800);
  };

  const tieneCoords = lat !== null && lon !== null;

  // URL para ver punto en Google Maps (coordenadas, enlace cargado o búsqueda por dirección en Zárate)
  const urlPuntoGmaps = tieneCoords
    ? `https://www.google.com/maps?q=${lat},${lon}`
    : mapsUrl && mapsUrl.startsWith("http")
      ? mapsUrl
      : usuario.domicilio
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${usuario.domicilio}, Zarate, Buenos Aires`)}`
        : "";

  const handlePrevFoto = () => {
    if (listaImagenes.length <= 1) return;
    setFotoIndex((prev) => (prev > 0 ? prev - 1 : listaImagenes.length - 1));
  };

  const handleNextFoto = () => {
    if (listaImagenes.length <= 1) return;
    setFotoIndex((prev) => (prev < listaImagenes.length - 1 ? prev + 1 : 0));
  };

  const handleSubirFotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setSubiendoFotos(true);
    let subidas = 0;
    let ultimoError = "";
    const nuevasImagenes: ImagenItem[] = [];

    try {
      for (const rawFile of Array.from(files)) {
        const archivo = await comprimirImagenAJpeg(rawFile);
        const formData = new FormData();
        formData.append("usuarioId", String(usuario.id));
        formData.append("archivo", archivo);

        const res = await fetch("/api/img", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          ultimoError = data?.error || "Error al subir la foto.";
          continue;
        }
        nuevasImagenes.push({
          id: data.id,
          url: data.url,
          usuarioId: data.usuarioId,
          createdAt: data.createdAt || new Date().toISOString(),
        });
        subidas++;
      }

      if (nuevasImagenes.length > 0) {
        setListaImagenes((prev) => {
          const updated = [...prev, ...nuevasImagenes];
          setFotoIndex(updated.length - 1);
          return updated;
        });
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate([25, 30, 35]);
          } catch {}
        }
        mostrarToast(
          "done",
          subidas === 1 ? "¡Foto guardada correctamente!" : `¡${subidas} fotos guardadas!`
        );
      } else if (ultimoError) {
        mostrarToast("error", ultimoError);
      }
    } catch (err) {
      console.error("Error al subir foto:", err);
      mostrarToast("error", "No se pudo subir la foto. Revisá tu conexión.");
    } finally {
      setSubiendoFotos(false);
      e.target.value = "";
    }
  };

  const handleGuardarUbicacionActual = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      mostrarToast("error", "Tu celular no permite obtener la ubicación GPS.");
      return;
    }

    setObteniendoGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const nuevaLat = Number(pos.coords.latitude.toFixed(6));
          const nuevaLon = Number(pos.coords.longitude.toFixed(6));
          const res = await fetch("/api/usuarios/ubicacion", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              usuarioId: usuario.id,
              latitud: nuevaLat,
              longitud: nuevaLon,
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            mostrarToast("error", data?.error || "No se pudo guardar la ubicación.");
            return;
          }
          setLat(data.usuario.latitud);
          setLon(data.usuario.longitud);
          setMapsUrl(data.usuario.maps || "");
          setMapsInput(data.usuario.maps || "");
          if ("vibrate" in navigator) {
            try {
              navigator.vibrate([25, 30, 35]);
            } catch {}
          }
          mostrarToast("done", "¡Ubicación de Maps guardada!");
        } catch (err) {
          console.error("Error al guardar GPS:", err);
          mostrarToast("error", "Error de conexión al guardar la ubicación.");
        } finally {
          setObteniendoGps(false);
        }
      },
      (err) => {
        setObteniendoGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          mostrarToast("error", "Activá el permiso de ubicación en el navegador.");
        } else {
          mostrarToast("error", "No se pudo obtener el GPS. Probá pegando el enlace.");
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleGuardarMapsManual = async () => {
    const valor = mapsInput.trim();
    if (!valor) {
      mostrarToast("error", "Pegá un enlace de Google Maps o coordenadas.");
      return;
    }
    setGuardandoUbicacion(true);
    try {
      const res = await fetch("/api/usuarios/ubicacion", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usuarioId: usuario.id,
          maps: valor,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        mostrarToast("error", data?.error || "No se pudo guardar la ubicación.");
        return;
      }
      if (data.usuario.latitud !== null && data.usuario.longitud !== null) {
        setLat(data.usuario.latitud);
        setLon(data.usuario.longitud);
      }
      setMapsUrl(data.usuario.maps || valor);
      setMapsInput(data.usuario.maps || valor);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate([25, 30, 35]);
        } catch {}
      }
      mostrarToast("done", "¡Dirección de Maps guardada!");
    } catch (err) {
      console.error("Error al guardar ubicación manual:", err);
      mostrarToast("error", "Error de conexión al guardar.");
    } finally {
      setGuardandoUbicacion(false);
    }
  };

  const handleCopiarEnlace = async () => {
    try {
      if (typeof window !== "undefined") {
        await navigator.clipboard.writeText(window.location.href);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 2500);
      }
    } catch {
      // fallback
    }
  };

  const handleToggleCompletado = async () => {
    const nuevoEstado = !completado;
    setCompletado(nuevoEstado);
    setGuardandoCompletado(true);
    mostrarToast(
      nuevoEstado ? "done" : "undone",
      nuevoEstado ? "¡Marcado como realizado!" : "Volvió a quedar pendiente"
    );
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(nuevoEstado ? [25, 30, 35] : 20);
      } catch {
        // ignorar
      }
    }

    try {
      if (usuario.idListadoItem) {
        await fetch("/api/listados/item", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemId: usuario.idListadoItem,
            completado: nuevoEstado,
          }),
        });
      }
      await fetch("/api/usuarios/completado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: usuario.id,
          completado: nuevoEstado,
        }),
      });
    } catch (e) {
      console.error("Error al guardar estado de completado:", e);
    } finally {
      setGuardandoCompletado(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "radial-gradient(circle at 50% 0%, #34966a 0%, #3eb187 60%, #3caf85 100%)",
        color: "#0f172a",
        padding: "28px 24px 60px 24px",
        fontFamily: "'Plus Jakarta Sans', 'Outfit', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        boxSizing: "border-box",
      }}
    >
      {/* Contenedor central ancho completo */}
      <div style={{ maxWidth: "1280px", margin: "0 auto" }}>

        {/* Cabecera institucional ancha */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "20px",
            padding: "16px 24px",
            background: "#ffffff",
            borderRadius: "18px",
            boxShadow: "0 10px 35px rgba(0, 0, 0, 0.18)",
            border: "1px solid rgba(226, 232, 240, 0.9)",
            flexWrap: "wrap",
            gap: "12px",
          }}
        >
          <Link
            href="/usuarios"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              color: "#334155",
              textDecoration: "none",
              fontSize: "14px",
              fontWeight: 700,
              background: "#f1f5f9",
              padding: "9px 16px",
              borderRadius: "10px",
              border: "1px solid #cbd5e1",
              transition: "all 0.15s ease",
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" />
              <polyline points="12 19 5 12 12 5" />
            </svg>
            <span>Volver al listado</span>
          </Link>

          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "16px", fontWeight: "800", color: "#107c41", letterSpacing: "0.5px" }}>
              CEZ ZÁRATE
            </div>
            <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>
              Ficha Técnica de Inspección
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopiarEnlace}
            style={{
              background: copiado ? "#15803d" : "#107c41",
              color: "#ffffff",
              border: "none",
              padding: "9px 18px",
              borderRadius: "10px",
              fontSize: "13.5px",
              fontWeight: 700,
              cursor: "pointer",
              transition: "all 0.2s ease",
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              boxShadow: "0 2px 8px rgba(16, 124, 65, 0.3)",
            }}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
            <span>{copiado ? "Enlace copiado" : "Compartir"}</span>
          </button>
        </div>

        {/* Banner de Tarea Asignada (si viene de un listado de cuadrilla) */}
        {usuario.tituloTarea && (
          <div
            className="ficha-task-banner"
            style={{
              background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
              color: "#ffffff",
              padding: "16px 20px",
              borderRadius: "16px",
              marginBottom: "20px",
              boxShadow: "0 8px 24px rgba(15, 23, 42, 0.25)",
              border: "1.5px solid rgba(255, 255, 255, 0.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span style={{ fontSize: "24px" }}>📋</span>
              <div>
                <div style={{ fontSize: "11.5px", textTransform: "uppercase", letterSpacing: "0.8px", color: "#94a3b8", fontWeight: 800 }}>
                  {usuario.listadoTitulo ? `Listado: ${usuario.listadoTitulo}` : "Tarea Asignada a Cuadrilla"}
                </div>
                <div style={{ fontSize: "18.5px", fontWeight: 900, color: "#38bdf8", letterSpacing: "0.3px" }}>
                  {usuario.tituloTarea}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={guardandoCompletado}
              onClick={handleToggleCompletado}
              style={{
                background: completado ? "#16a34a" : "#ffffff",
                color: completado ? "#ffffff" : "#0f172a",
                border: completado ? "none" : "2px solid #cbd5e1",
                padding: "11px 20px",
                borderRadius: "12px",
                fontWeight: 800,
                fontSize: "14px",
                cursor: guardandoCompletado ? "wait" : "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                boxShadow: completado ? "0 4px 14px rgba(22, 163, 74, 0.4)" : "none",
                minHeight: "44px",
              }}
            >
              <span>{completado ? "✓ TAREA REALIZADA" : "Marcar como Realizada"}</span>
            </button>
          </div>
        )}

        {/* Layout en 2 columnas amplias */}
        <div
          className="ficha-grid-layout"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
            gap: "24px",
            alignItems: "start",
          }}
        >
          {/* COLUMNA 1: Datos Principales del Usuario y Acciones */}
          <div
            className="ficha-card-block"
            style={{
              background: "#ffffff",
              borderRadius: "18px",
              padding: "26px",
              boxShadow: "0 10px 35px rgba(0, 0, 0, 0.22)",
              border: "1px solid rgba(226, 232, 240, 0.9)",
            }}
          >
            {/* Estado y Nro de Usuario */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "16px",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "8px",
                  background: configEstado.bg,
                  color: configEstado.text,
                  border: `1.5px solid ${configEstado.border}`,
                  padding: "6px 16px",
                  borderRadius: "30px",
                  fontSize: "13px",
                  fontWeight: "800",
                  letterSpacing: "0.3px",
                }}
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    backgroundColor: configEstado.dotColor || "#ffffff",
                    display: "inline-block",
                  }}
                />
                <span>{usuario.estado?.nombre || "Sin Estado"}</span>
              </div>

              <span
                style={{
                  fontSize: "14px",
                  color: "#0b5c30",
                  fontWeight: "800",
                  background: "#dcfce7",
                  border: "1px solid #bbf7d0",
                  padding: "5px 12px",
                  borderRadius: "8px",
                  letterSpacing: "0.3px",
                }}
              >
                Usuario #{usuario.nroUsuario}
              </span>
            </div>

            {/* Titular */}
            <h1
              style={{
                fontSize: "24px",
                fontWeight: "800",
                color: "#0f172a",
                margin: "0 0 18px 0",
                lineHeight: "1.3",
                letterSpacing: "-0.01em",
              }}
            >
              {usuario.nombre}
            </h1>

            {/* Datos detallados */}
            <div
              style={{
                display: "grid",
                gap: "12px",
                background: "#f8fafc",
                padding: "18px 20px",
                borderRadius: "14px",
                border: "1.5px solid #e2e8f0",
                fontSize: "14.5px",
                marginBottom: "20px",
              }}
            >
              <div style={{ display: "flex", gap: "10px" }}>
                <span style={{ color: "#64748b", minWidth: "100px", fontWeight: "600" }}>Domicilio:</span>
                <span style={{ fontWeight: "800", color: "#0f172a" }}>{usuario.domicilio || "—"}</span>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <span style={{ color: "#64748b", minWidth: "100px", fontWeight: "600" }}>Medidor:</span>
                <span style={{ fontWeight: "800", color: "#b45309" }}>{usuario.medidor || "—"}</span>
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <span style={{ color: "#64748b", minWidth: "100px", fontWeight: "600" }}>Ruta:</span>
                <span style={{ fontWeight: "700", color: "#0f172a" }}>{usuario.ruta || "—"}</span>
              </div>

              <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ color: "#64748b", minWidth: "100px", fontWeight: "600" }}>Historial:</span>
                <button
                  type="button"
                  onClick={() => setShowHistorialModal(true)}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontWeight: "700",
                    color: "#0f172a",
                    background: "#ffffff",
                    border: "1.5px solid #cbd5e1",
                    padding: "5px 12px",
                    borderRadius: "10px",
                    fontSize: "13px",
                    cursor: "pointer",
                  }}
                >
                  <span>🕒 Ver cambios de estado</span>
                  <span
                    style={{
                      background: (usuario.historialEstados?.length || 0) > 0 ? "#107c41" : "#94a3b8",
                      color: "#ffffff",
                      borderRadius: "999px",
                      padding: "0 7px",
                      fontSize: "11.5px",
                      fontWeight: 800,
                    }}
                  >
                    {usuario.historialEstados?.length || 0}
                  </span>
                  <span style={{ fontSize: "10px", opacity: 0.75 }}>▾</span>
                </button>
              </div>

              {usuario.fechaVtoFormatted && (
                <div style={{ display: "flex", gap: "10px" }}>
                  <span style={{ color: "#64748b", minWidth: "100px", fontWeight: "600" }}>Vencimiento:</span>
                  <span style={{ fontWeight: "800", color: "#b91c1c" }}>{usuario.fechaVtoFormatted}</span>
                </div>
              )}

              {usuario.esDepartamento && (
                <div style={{ display: "flex", gap: "10px" }}>
                  <span style={{ color: "#64748b", minWidth: "100px", fontWeight: "600" }}>Inmueble:</span>
                  <span style={{ color: "#7e22ce", fontWeight: "700" }}>{usuario.estadoDepto?.nombre || "Departamento"}</span>
                </div>
              )}

              {usuario.tarifa && (
                <div style={{ display: "flex", gap: "10px" }}>
                  <span style={{ color: "#64748b", minWidth: "100px", fontWeight: "600" }}>Tarifa:</span>
                  <span style={{ color: "#334155", fontWeight: "600" }}>{usuario.tarifa.nombre}</span>
                </div>
              )}

              {usuario.observaciones && (() => {
                const parsed = parsearObservaciones(usuario.observaciones);
                return (
                  <div style={{ marginTop: "6px", paddingTop: "10px", borderTop: "1px dashed #cbd5e1" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                      <span style={{ color: "#64748b", fontSize: "12px", fontWeight: "700" }}>Observaciones Técnicas:</span>
                      <span style={{ fontSize: "11px", color: "#64748b", background: "#f1f5f9", padding: "2px 8px", borderRadius: "12px", fontWeight: 600 }}>
                        {parsed.length} {parsed.length === 1 ? "observación" : "observaciones"} (más nueva primero)
                      </span>
                    </div>
                    {parsed.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                        {parsed.map((obs, idx) => (
                          <div
                            key={obs.id || idx}
                            style={{
                              background: idx === 0 ? "#f8fafc" : "#ffffff",
                              padding: "10px 12px",
                              borderRadius: "8px",
                              border: idx === 0 ? "1.5px solid #cbd5e1" : "1px solid #e2e8f0",
                              boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                              <span style={{ fontSize: "11px", fontWeight: 700, color: idx === 0 ? "#2563eb" : "#64748b" }}>
                                {idx === 0 ? "⭐ Obs más reciente" : `Obs #${idx + 1}`}
                              </span>
                              <span style={{ fontSize: "11.5px", fontWeight: 600, color: "#475569" }}>
                                📅 {obs.fecha}
                              </span>
                            </div>
                            <div style={{ color: "#334155", fontSize: "13px", lineHeight: "1.4" }}>
                              {obs.texto}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ color: "#334155", fontSize: "13.5px", fontStyle: "italic", background: "#ffffff", padding: "10px 12px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                        {usuario.observaciones}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* BOTONES DE ACCIÓN */}
            <div style={{ display: "grid", gap: "12px" }}>
              {/* Botón de Marcar como Realizado en la Ficha */}
              <button
                type="button"
                disabled={guardandoCompletado}
                onClick={handleToggleCompletado}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "10px",
                  background: completado
                    ? "linear-gradient(135deg, #15803d, #16a34a)"
                    : "#ffffff",
                  color: completado ? "#ffffff" : "#166534",
                  border: completado ? "none" : "2px solid #86efac",
                  padding: "16px 20px",
                  borderRadius: "14px",
                  fontWeight: "800",
                  fontSize: "16px",
                  cursor: guardandoCompletado ? "wait" : "pointer",
                  boxShadow: completado ? "0 6px 18px rgba(22, 163, 74, 0.35)" : "none",
                  transition: "all 0.15s ease",
                  minHeight: "52px",
                }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                  {completado ? <path d="M20 6 9 17l-5-5" /> : <circle cx="12" cy="12" r="9" />}
                </svg>
                <span>{completado ? "✓ USUARIO / TAREA COMPLETADA" : "Marcar Usuario como Realizado"}</span>
              </button>

              {/* Botón Ver punto en Maps */}
              {urlPuntoGmaps ? (
                <a
                  href={urlPuntoGmaps}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "10px",
                    background: "linear-gradient(135deg, #0284c7, #0369a1)",
                    color: "#ffffff",
                    padding: "16px 20px",
                    borderRadius: "14px",
                    fontWeight: "800",
                    fontSize: "15.5px",
                    textDecoration: "none",
                    boxShadow: "0 6px 18px rgba(2, 132, 199, 0.25)",
                    transition: "all 0.15s ease",
                    textAlign: "center",
                    minHeight: "52px",
                  }}
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <span>Ver en Maps</span>
                </a>
              ) : (
                <div
                  style={{
                    background: "#fee2e2",
                    border: "1px solid #fecaca",
                    padding: "12px",
                    borderRadius: "10px",
                    textAlign: "center",
                    color: "#991b1b",
                    fontSize: "13.5px",
                    fontWeight: 700,
                  }}
                >
                  Este suministro no cuenta con dirección ni coordenadas GPS cargadas.
                </div>
              )}

              {/* CARGAR O ACTUALIZAR UBICACIÓN DE MAPS */}
              <div
                style={{
                  marginTop: "6px",
                  padding: "16px",
                  borderRadius: "14px",
                  background: "#f8fafc",
                  border: "1.5px solid #cbd5e1",
                  display: "flex",
                  flexDirection: "column",
                  gap: "10px",
                }}
              >
                <div style={{ fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>
                  📍 Cargar ubicación en Google Maps
                </div>
                <button
                  type="button"
                  disabled={obteniendoGps || guardandoUbicacion}
                  onClick={handleGuardarUbicacionActual}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    minHeight: "50px",
                    padding: "12px 16px",
                    borderRadius: "12px",
                    border: "none",
                    background: "#107c41",
                    color: "#ffffff",
                    fontWeight: 800,
                    fontSize: "15px",
                    cursor: obteniendoGps ? "wait" : "pointer",
                    boxShadow: "0 3px 10px rgba(16, 124, 65, 0.25)",
                  }}
                >
                  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
                  </svg>
                  <span>
                    {obteniendoGps ? "Obteniendo GPS..." : "Guardar mi ubicación actual"}
                  </span>
                </button>

                <div style={{ fontSize: "12.5px", color: "#64748b", fontWeight: 700, textAlign: "center" }}>
                  o pegá el enlace de Google Maps:
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <input
                    type="text"
                    value={mapsInput}
                    onChange={(e) => setMapsInput(e.target.value)}
                    placeholder="Pegar link de Maps o coordenadas..."
                    style={{
                      flex: "1 1 180px",
                      minHeight: "46px",
                      padding: "10px 12px",
                      borderRadius: "10px",
                      border: "1.5px solid #cbd5e1",
                      fontSize: "16px",
                      background: "#ffffff",
                      color: "#0f172a",
                      outline: "none",
                    }}
                  />
                  <button
                    type="button"
                    disabled={guardandoUbicacion || obteniendoGps}
                    onClick={handleGuardarMapsManual}
                    style={{
                      minHeight: "46px",
                      padding: "10px 16px",
                      borderRadius: "10px",
                      border: "none",
                      background: "#1e293b",
                      color: "#ffffff",
                      fontWeight: 800,
                      fontSize: "14.5px",
                      cursor: guardandoUbicacion ? "wait" : "pointer",
                    }}
                  >
                    {guardandoUbicacion ? "Guardando..." : "Guardar"}
                  </button>
                </div>

                {tieneCoords && (
                  <div style={{ fontSize: "12px", color: "#15803d", fontWeight: 700 }}>
                    ✓ Coordenadas guardadas: {lat}, {lon}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* COLUMNA 2: Galería de Fotos con Carga desde Cámara o Celular */}
          <div
            className="ficha-card-block"
            style={{
              background: "#ffffff",
              borderRadius: "18px",
              padding: "26px",
              border: "1px solid rgba(226, 232, 240, 0.9)",
              boxShadow: "0 10px 35px rgba(0, 0, 0, 0.22)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#107c41" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <h2 style={{ fontSize: "18px", fontWeight: "800", color: "#0f172a", margin: 0 }}>
                  Fotos de Inspección
                </h2>
              </div>
              <span
                style={{
                  background: listaImagenes.length > 0 ? "#dcfce7" : "#f1f5f9",
                  color: listaImagenes.length > 0 ? "#166534" : "#64748b",
                  border: listaImagenes.length > 0 ? "1px solid #bbf7d0" : "1px solid #e2e8f0",
                  padding: "4px 12px",
                  borderRadius: "20px",
                  fontSize: "13px",
                  fontWeight: "800",
                }}
              >
                {listaImagenes.length} {listaImagenes.length === 1 ? "foto" : "fotos"}
              </span>
            </div>

            {/* Botones grandes para sacar foto con cámara o subir del celular */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "10px",
                marginBottom: "16px",
              }}
            >
              <input
                ref={camaraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleSubirFotos}
                style={{ display: "none" }}
              />
              <input
                ref={galeriaInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleSubirFotos}
                style={{ display: "none" }}
              />

              <button
                type="button"
                disabled={subiendoFotos}
                onClick={() => camaraInputRef.current?.click()}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  minHeight: "52px",
                  padding: "12px 10px",
                  borderRadius: "12px",
                  border: "none",
                  background: "#107c41",
                  color: "#ffffff",
                  fontWeight: 800,
                  fontSize: "14.5px",
                  cursor: subiendoFotos ? "wait" : "pointer",
                  boxShadow: "0 3px 10px rgba(16, 124, 65, 0.25)",
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>{subiendoFotos ? "Subiendo..." : "Sacar foto"}</span>
              </button>

              <button
                type="button"
                disabled={subiendoFotos}
                onClick={() => galeriaInputRef.current?.click()}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  minHeight: "52px",
                  padding: "12px 10px",
                  borderRadius: "12px",
                  border: "2px solid #cbd5e1",
                  background: "#f8fafc",
                  color: "#0f172a",
                  fontWeight: 800,
                  fontSize: "14.5px",
                  cursor: subiendoFotos ? "wait" : "pointer",
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                <span>{subiendoFotos ? "Subiendo..." : "Subir del celular"}</span>
              </button>
            </div>

            {listaImagenes.length === 0 ? (
              <div
                style={{
                  padding: "40px 20px",
                  textAlign: "center",
                  background: "#f8fafc",
                  borderRadius: "14px",
                  border: "1.5px dashed #cbd5e1",
                  color: "#64748b",
                }}
              >
                <div style={{ fontSize: "15px", fontWeight: "700", color: "#0f172a", marginBottom: "4px" }}>
                  Sin fotos registradas
                </div>
                <div style={{ fontSize: "13px", color: "#64748b" }}>
                  Tocá &quot;Sacar foto&quot; o &quot;Subir del celular&quot; para cargar la primera foto.
                </div>
              </div>
            ) : (
              <div>
                {/* VISOR PRINCIPAL CON BOTONES LATERALES */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    height: "380px",
                    borderRadius: "14px",
                    overflow: "hidden",
                    backgroundColor: "#0f172a",
                    border: "1.5px solid #cbd5e1",
                    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.12)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {/* Foto actual */}
                  {listaImagenes[fotoIndex] && (
                    <Image
                      src={listaImagenes[fotoIndex].url}
                      alt={`Foto inspección ${fotoIndex + 1}`}
                      fill
                      unoptimized
                      sizes="(max-width: 768px) 100vw, 600px"
                      style={{ objectFit: "contain", cursor: "pointer" }}
                      onClick={() => setSelectedImageIndex(fotoIndex)}
                      priority
                    />
                  )}

                  {/* Botón Lateral Izquierdo (<) */}
                  {listaImagenes.length > 1 && (
                    <button
                      type="button"
                      onClick={handlePrevFoto}
                      aria-label="Foto anterior"
                      title="Foto anterior"
                      style={{
                        position: "absolute",
                        left: "12px",
                        top: "50%",
                        transform: "translateY(-50%)",
                        background: "rgba(15, 23, 42, 0.8)",
                        color: "#ffffff",
                        border: "1.5px solid rgba(255, 255, 255, 0.35)",
                        width: "48px",
                        height: "48px",
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        backdropFilter: "blur(6px)",
                        boxShadow: "0 4px 14px rgba(0, 0, 0, 0.4)",
                        transition: "all 0.15s ease",
                        zIndex: 10,
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="15 18 9 12 15 6" />
                      </svg>
                    </button>
                  )}

                  {/* Botón Lateral Derecho (>) */}
                  {listaImagenes.length > 1 && (
                    <button
                      type="button"
                      onClick={handleNextFoto}
                      aria-label="Foto siguiente"
                      title="Foto siguiente"
                      style={{
                        position: "absolute",
                        right: "12px",
                        top: "50%",
                        transform: "translateY(-50%)",
                        background: "rgba(15, 23, 42, 0.8)",
                        color: "#ffffff",
                        border: "1.5px solid rgba(255, 255, 255, 0.35)",
                        width: "48px",
                        height: "48px",
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        backdropFilter: "blur(6px)",
                        boxShadow: "0 4px 14px rgba(0, 0, 0, 0.4)",
                        transition: "all 0.15s ease",
                        zIndex: 10,
                      }}
                    >
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  )}

                  {/* Contador de foto */}
                  <div
                    style={{
                      position: "absolute",
                      top: "12px",
                      left: "12px",
                      background: "rgba(0, 0, 0, 0.72)",
                      color: "#ffffff",
                      padding: "5px 12px",
                      borderRadius: "20px",
                      fontSize: "12.5px",
                      fontWeight: 800,
                      backdropFilter: "blur(4px)",
                      border: "1px solid rgba(255, 255, 255, 0.2)",
                      zIndex: 10,
                    }}
                  >
                    Foto {fotoIndex + 1} de {listaImagenes.length}
                  </div>

                  {/* Fecha de la foto */}
                  {listaImagenes[fotoIndex]?.createdAt && (
                    <div
                      style={{
                        position: "absolute",
                        bottom: "12px",
                        left: "12px",
                        background: "rgba(0, 0, 0, 0.72)",
                        color: "#e2e8f0",
                        padding: "5px 10px",
                        borderRadius: "8px",
                        fontSize: "11.5px",
                        fontWeight: 600,
                        backdropFilter: "blur(4px)",
                        zIndex: 10,
                      }}
                    >
                      {formatFechaImagen(listaImagenes[fotoIndex])}
                    </div>
                  )}

                  {/* Botón Ampliar Pantalla Completa */}
                  <button
                    type="button"
                    onClick={() => setSelectedImageIndex(fotoIndex)}
                    style={{
                      position: "absolute",
                      bottom: "12px",
                      right: "12px",
                      background: "rgba(0, 0, 0, 0.75)",
                      color: "#ffffff",
                      border: "1px solid rgba(255, 255, 255, 0.25)",
                      padding: "7px 14px",
                      borderRadius: "8px",
                      fontSize: "12.5px",
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      backdropFilter: "blur(4px)",
                      zIndex: 10,
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="15 3 21 3 21 9" />
                      <polyline points="9 21 3 21 3 15" />
                      <line x1="21" y1="3" x2="14" y2="10" />
                      <line x1="3" y1="21" x2="10" y2="14" />
                    </svg>
                    <span>Ampliar</span>
                  </button>
                </div>

                {/* Tira inferior de miniaturas */}
                {listaImagenes.length > 1 && (
                  <div
                    style={{
                      display: "flex",
                      gap: "8px",
                      overflowX: "auto",
                      paddingTop: "12px",
                      paddingBottom: "4px",
                    }}
                  >
                    {listaImagenes.map((img, idx) => (
                      <button
                        key={img.id || idx}
                        type="button"
                        onClick={() => setFotoIndex(idx)}
                        style={{
                          position: "relative",
                          width: "64px",
                          height: "64px",
                          flexShrink: 0,
                          borderRadius: "10px",
                          overflow: "hidden",
                          border: idx === fotoIndex ? "3px solid #107c41" : "1.5px solid #cbd5e1",
                          padding: 0,
                          cursor: "pointer",
                          background: "#0f172a",
                          opacity: idx === fotoIndex ? 1 : 0.6,
                          transition: "all 0.15s ease",
                        }}
                      >
                        <Image
                          src={img.url}
                          alt={`Miniatura ${idx + 1}`}
                          fill
                          unoptimized
                          sizes="64px"
                          style={{ objectFit: "cover" }}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* MODAL LIGHTBOX PANTALLA COMPLETA CON BOTONES LATERALES */}
      {selectedImageIndex !== null && listaImagenes[selectedImageIndex] && (
        <div
          onClick={() => setSelectedImageIndex(null)}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.94)",
            zIndex: 99999,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
            backdropFilter: "blur(8px)",
          }}
        >
          {/* Botón cerrar */}
          <button
            type="button"
            onClick={() => setSelectedImageIndex(null)}
            style={{
              position: "absolute",
              top: "20px",
              right: "20px",
              background: "rgba(255, 255, 255, 0.2)",
              color: "#ffffff",
              border: "none",
              borderRadius: "50%",
              width: "48px",
              height: "48px",
              fontSize: "22px",
              fontWeight: 800,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 100000,
            }}
          >
            ✕
          </button>

          {/* Flecha Lateral Izquierda Fullscreen */}
          {listaImagenes.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedImageIndex((prev) =>
                  prev !== null ? (prev > 0 ? prev - 1 : listaImagenes.length - 1) : 0
                );
              }}
              aria-label="Foto anterior"
              style={{
                position: "absolute",
                left: "16px",
                top: "50%",
                transform: "translateY(-50%)",
                background: "rgba(255, 255, 255, 0.25)",
                color: "#ffffff",
                border: "none",
                borderRadius: "50%",
                width: "52px",
                height: "52px",
                fontSize: "24px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 100000,
                backdropFilter: "blur(6px)",
              }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>
          )}

          {/* Flecha Lateral Derecha Fullscreen */}
          {listaImagenes.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedImageIndex((prev) =>
                  prev !== null ? (prev < listaImagenes.length - 1 ? prev + 1 : 0) : 0
                );
              }}
              aria-label="Foto siguiente"
              style={{
                position: "absolute",
                right: "16px",
                top: "50%",
                transform: "translateY(-50%)",
                background: "rgba(255, 255, 255, 0.25)",
                color: "#ffffff",
                border: "none",
                borderRadius: "50%",
                width: "52px",
                height: "52px",
                fontSize: "24px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 100000,
                backdropFilter: "blur(6px)",
              }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          )}

          {/* Imagen en grande */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ position: "relative", width: "100%", maxWidth: "1000px", height: "75vh", maxHeight: "750px" }}
          >
            <Image
              src={listaImagenes[selectedImageIndex].url}
              alt="Foto inspección en pantalla completa"
              fill
              unoptimized
              sizes="100vw"
              style={{ objectFit: "contain" }}
              priority
            />
          </div>

          {/* Info y fecha debajo */}
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ marginTop: "16px", textAlign: "center", color: "#e2e8f0", fontSize: "14px", display: "flex", gap: "14px", alignItems: "center" }}
          >
            <span style={{ background: "rgba(255,255,255,0.2)", padding: "5px 14px", borderRadius: "20px", fontWeight: 800 }}>
              Foto {selectedImageIndex + 1} de {listaImagenes.length}
            </span>
            {listaImagenes[selectedImageIndex].createdAt && (
              <span style={{ background: "rgba(255,255,255,0.15)", padding: "5px 14px", borderRadius: "20px", fontWeight: 600 }}>
                Fecha: {formatFechaImagen(listaImagenes[selectedImageIndex])}
              </span>
            )}
            <a
              href={listaImagenes[selectedImageIndex].url}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "#38bdf8", textDecoration: "underline", fontWeight: 700, fontSize: "13px" }}
            >
              Abrir archivo original ↗
            </a>
          </div>
        </div>
      )}

      {/* Aviso flotante claro al marcar como realizado, subir fotos o guardar ubicación */}
      {avisoToast && (
        <div
          role="status"
          aria-live="polite"
          className="ficha-toast-aviso"
          style={{
            position: "fixed",
            left: "50%",
            bottom: "22px",
            transform: "translateX(-50%)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: "12px",
            width: "calc(100% - 28px)",
            maxWidth: "400px",
            padding: "14px 18px",
            borderRadius: "16px",
            color: "#ffffff",
            background:
              avisoToast.tipo === "done"
                ? "linear-gradient(135deg, #15803d, #16a34a)"
                : avisoToast.tipo === "error"
                  ? "linear-gradient(135deg, #b91c1c, #dc2626)"
                  : "linear-gradient(135deg, #334155, #1e293b)",
            border:
              avisoToast.tipo === "done"
                ? "2px solid #86efac"
                : avisoToast.tipo === "error"
                  ? "2px solid #fca5a5"
                  : "2px solid #94a3b8",
            boxShadow: "0 12px 32px rgba(15, 23, 42, 0.32)",
            fontWeight: 800,
            fontSize: "15.5px",
            pointerEvents: "none",
          }}
        >
          <span
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              background: "rgba(255,255,255,0.22)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              fontSize: "18px",
            }}
          >
            {avisoToast.tipo === "done" ? "✓" : avisoToast.tipo === "error" ? "✕" : "↺"}
          </span>
          <span>{avisoToast.texto}</span>
        </div>
      )}

      <HistorialEstadosModal
        isOpen={showHistorialModal}
        onClose={() => setShowHistorialModal(false)}
        nroUsuario={usuario.nroUsuario}
        nombreUsuario={usuario.nombre}
        estadoActual={usuario.estado?.nombre || "Sin Estado"}
        historial={usuario.historialEstados || []}
      />

      {/* Estilos responsive optimizados para celular */}
      <style>{`
        @keyframes fichaToastIn {
          from {
            opacity: 0;
            transform: translate(-50%, 20px) scale(0.95);
          }
          to {
            opacity: 1;
            transform: translate(-50%, 0) scale(1);
          }
        }
        .ficha-toast-aviso {
          animation: fichaToastIn 0.25s cubic-bezier(0.22, 1, 0.36, 1);
        }
        @media (max-width: 768px) {
          .ficha-grid-layout {
            grid-template-columns: 1fr !important;
            gap: 16px !important;
          }
          .ficha-card-block {
            padding: 18px 14px !important;
            border-radius: 14px !important;
          }
          .ficha-task-banner {
            flex-direction: column !important;
            align-items: stretch !important;
            padding: 14px 16px !important;
          }
          .ficha-task-banner button {
            width: 100% !important;
            justify-content: center !important;
          }
        }
      `}</style>
    </div>
  );
}
