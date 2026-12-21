"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import Link from "next/link";
import "../css/cuadrillaListado.css";

export interface UsuarioItem {
  id: number;
  nroUsuario: string;
  nombre: string;
  domicilio?: string | null;
  medidor?: string | null;
  ruta?: string | null;
  latitud?: number | null;
  longitud?: number | null;
  maps?: string | null;
  paraCorte?: boolean;
  fechaCorte?: string | Date | null;
  completado?: boolean;
  observaciones?: string | null;
  tarifa?: { id: number; nombre: string } | null;
  estado?: { id: number; nombre: string } | null;
}

export interface ListadoItemType {
  id: number;
  idListado: number;
  idUsuario: number;
  orden: number;
  titulo?: string | null;
  completado: boolean;
  fechaCompletado?: string | null;
  usuario: UsuarioItem;
}

export interface ListadoCuadrillaType {
  id: number;
  titulo: string;
  descripcion?: string | null;
  idCuadrilla: number;
  completado?: boolean;
  fechaCompletado?: string | null;
  terminado?: boolean;
  fechaTerminado?: string | null;
  createdAt: string;
  items: ListadoItemType[];
  stats?: {
    total: number;
    completados: number;
    pendientes: number;
    porcentaje: number;
  };
}

interface VistaCuadrillaProps {
  currentUser: {
    email?: string;
    name?: string;
    role?: string;
    esAdmin?: boolean;
    cuadrillaNombre?: string | null;
    cuadrillaId?: number | null;
  } | null;
  usuarios: UsuarioItem[];
  cargando: boolean;
  onRefresh: () => void;
}

function formatearFechaCorte(fecha?: string | Date | null): string {
  if (!fecha) return "";
  try {
    const d = new Date(fecha);
    if (isNaN(d.getTime())) return "";
    const dia = String(d.getDate()).padStart(2, "0");
    const mes = String(d.getMonth() + 1).padStart(2, "0");
    const anio = d.getFullYear();
    return `${dia}/${mes}/${anio}`;
  } catch {
    return "";
  }
}

function getTituloBadgeStyle(titulo?: string | null) {
  if (!titulo) return null;
  const t = titulo.toLowerCase();
  if (t.includes("corte")) {
    return { bg: "#fee2e2", color: "#991b1b", border: "#fca5a5", icon: "✂️" };
  }
  if (t.includes("recon") || t.includes("rehab")) {
    return { bg: "#e0f2fe", color: "#0369a1", border: "#7dd3fc", icon: "⚡" };
  }
  if (t.includes("retir")) {
    return { bg: "#ffedd5", color: "#c2410c", border: "#fdba74", icon: "📦" };
  }
  if (t.includes("inspec") || t.includes("verif")) {
    return { bg: "#dcfce7", color: "#166534", border: "#86efac", icon: "🔍" };
  }
  return { bg: "#f1f5f9", color: "#334155", border: "#cbd5e1", icon: "📋" };
}

export default function VistaCuadrilla({
  currentUser,
  cargando: cargandoGeneral,
}: VistaCuadrillaProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<"todos" | "pendientes" | "completados">("todos");
  const [paginaActual, setPaginaActual] = useState(1);
  const [listados, setListados] = useState<ListadoCuadrillaType[]>([]);
  const [cargandoListados, setCargandoListados] = useState(true);
  const [selectedListadoId, setSelectedListadoId] = useState<number | null>(null);
  const [actualizandoListado, setActualizandoListado] = useState(false);

  // Clave: idUsuario -> estado completado
  const [completadosMap, setCompletadosMap] = useState<Record<number, boolean>>({});
  // Animación visual al marcar como realizado
  const [animatingIds, setAnimatingIds] = useState<Record<number, "done" | "undone">>({});
  const [toastAviso, setToastAviso] = useState<{
    id: number;
    tipo: "done" | "undone" | "error";
    titulo: string;
    subtitulo?: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mostrarAviso = useCallback(
    (tipo: "done" | "undone" | "error", titulo: string, subtitulo?: string) => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToastAviso({ id: Date.now(), tipo, titulo, subtitulo });
      toastTimerRef.current = setTimeout(() => {
        setToastAviso(null);
      }, 2600);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const ITEMS_PER_PAGE = 40;

  // Cargar listados asignados a esta cuadrilla
  const fetchListados = useCallback(async () => {
    setCargandoListados(true);
    try {
      const res = await fetch("/api/listados");
      if (res.ok) {
        const data: ListadoCuadrillaType[] = await res.json();
        setListados(data);
        setSelectedListadoId((prev) => {
          if (data.length === 0) return null;
          if (prev !== null && data.some((l) => l.id === prev)) return prev;
          return data[0].id;
        });
      }
    } catch (err) {
      console.error("Error al cargar listados:", err);
    } finally {
      setCargandoListados(false);
    }
  }, []);

  useEffect(() => {
    fetchListados();
  }, [fetchListados]);

  const handleRefreshAll = () => {
    fetchListados();
  };

  // Listado activo (solo listados asignados)
  const activeListado = useMemo(() => {
    if (listados.length === 0) return null;
    if (selectedListadoId === null) return listados[0] || null;
    return listados.find((l) => l.id === selectedListadoId) || listados[0] || null;
  }, [listados, selectedListadoId]);

  // Lista base: únicamente los usuarios del listado asignado activo
  const displayUsuarios = useMemo(() => {
    if (!activeListado) return [];
    return activeListado.items.map((it) => ({
      ...it.usuario,
      tituloIndividual: it.titulo,
      completado: it.completado,
      _itemId: it.id,
      _idListado: activeListado.id,
      _orden: it.orden,
    }));
  }, [activeListado]);

  // Alternar estado completado con la API sincronizada
  const handleToggleCompletado = async (
    idUsuario: number,
    estadoActual: boolean,
    itemId?: number,
    idListado?: number,
    etiquetaUsuario?: string
  ) => {
    const nuevoEstado = !estadoActual;
    setCompletadosMap((prev) => ({ ...prev, [idUsuario]: nuevoEstado }));

    // Vibración suave en celular (si el dispositivo la soporta)
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(nuevoEstado ? [25, 30, 35] : 20);
      } catch {
        // ignorar
      }
    }

    // Activar animación en la tarjeta (dura 750ms para que se vea claro incluso en filtro "Faltan")
    setAnimatingIds((prev) => ({ ...prev, [idUsuario]: nuevoEstado ? "done" : "undone" }));
    setTimeout(() => {
      setAnimatingIds((prev) => {
        const next = { ...prev };
        delete next[idUsuario];
        return next;
      });
    }, 750);

    // Mostrar cartel claro de confirmación abajo
    if (nuevoEstado) {
      mostrarAviso("done", "¡Marcado como realizado!", etiquetaUsuario);
    } else {
      mostrarAviso("undone", "Volvió a quedar pendiente", etiquetaUsuario);
    }

    if (idListado) {
      setListados((prev) =>
        prev.map((l) => {
          if (l.id !== idListado) return l;
          const updatedItems = l.items.map((it) =>
            it.idUsuario === idUsuario ? { ...it, completado: nuevoEstado } : it
          );
          const total = updatedItems.length;
          const completados = updatedItems.filter((i) => i.completado).length;
          return {
            ...l,
            items: updatedItems,
            stats: {
              total,
              completados,
              pendientes: total - completados,
              porcentaje: total > 0 ? Math.round((completados / total) * 100) : 0,
            },
          };
        })
      );
    }

    try {
      if (idListado) {
        const res = await fetch("/api/listados/item", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            itemId,
            idListado,
            idUsuario,
            completado: nuevoEstado,
          }),
        });
        if (!res.ok) throw new Error("Error en servidor");
      } else {
        const res = await fetch("/api/usuarios/completado", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: idUsuario, completado: nuevoEstado }),
        });
        if (!res.ok) throw new Error("Error en servidor");
      }
    } catch (err) {
      console.error("Error al actualizar estado completado:", err);
      setCompletadosMap((prev) => ({ ...prev, [idUsuario]: estadoActual }));
      mostrarAviso("error", "No se pudo guardar", "Revisá tu conexión e intentá de nuevo.");
      fetchListados();
    }
  };

  // Alternar estado completado de la lista entera desde la cuadrilla
  const handleToggleListadoCompletado = async (listadoId: number, estadoActual: boolean) => {
    const nuevoEstado = !estadoActual;
    const confirmMsg = nuevoEstado
      ? "¿Confirmas que tu cuadrilla terminó TODA esta lista?\n\nAl marcarla como terminada, le avisará al administrador."
      : "¿Querés volver a abrir esta lista como en curso?";
    if (!window.confirm(confirmMsg)) return;

    setActualizandoListado(true);
    try {
      const res = await fetch("/api/listados", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idListado: listadoId, completado: nuevoEstado }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al actualizar estado");
      setListados((prev) =>
        prev.map((l) =>
          l.id === listadoId
            ? {
                ...l,
                completado: nuevoEstado,
                fechaCompletado: nuevoEstado ? new Date().toISOString() : null,
              }
            : l
        )
      );
    } catch (err: any) {
      console.error("Error:", err);
      alert(err.message || "No se pudo actualizar el estado de la lista.");
    } finally {
      setActualizandoListado(false);
    }
  };

  // Filtrado por texto y por estado (mantiene visible un instante la tarjeta recién marcada para ver la animación)
  const usuariosFiltrados = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return displayUsuarios.filter((u) => {
      const isCompletado =
        completadosMap[u.id] !== undefined ? completadosMap[u.id] : !!u.completado;
      const isAnimating = !!animatingIds[u.id];

      if (!isAnimating) {
        if (filtroEstado === "completados" && !isCompletado) return false;
        if (filtroEstado === "pendientes" && isCompletado) return false;
      }

      if (!term) return true;
      const nro = (u.nroUsuario || "").toLowerCase();
      const nom = (u.nombre || "").toLowerCase();
      const dom = (u.domicilio || "").toLowerCase();
      const rut = (u.ruta || "").toLowerCase();
      const med = (u.medidor || "").toLowerCase();
      return (
        nro.includes(term) ||
        nom.includes(term) ||
        dom.includes(term) ||
        rut.includes(term) ||
        med.includes(term)
      );
    });
  }, [displayUsuarios, searchTerm, filtroEstado, completadosMap, animatingIds]);

  useEffect(() => {
    setPaginaActual(1);
  }, [searchTerm, filtroEstado, selectedListadoId]);

  const totalPaginas = Math.ceil(usuariosFiltrados.length / ITEMS_PER_PAGE) || 1;
  const usuariosPaginados = useMemo(() => {
    const start = (paginaActual - 1) * ITEMS_PER_PAGE;
    return usuariosFiltrados.slice(start, start + ITEMS_PER_PAGE);
  }, [usuariosFiltrados, paginaActual]);

  const totalCompletados = useMemo(() => {
    return displayUsuarios.filter((u) => {
      return completadosMap[u.id] !== undefined ? completadosMap[u.id] : !!u.completado;
    }).length;
  }, [displayUsuarios, completadosMap]);

  const totalPendientes = displayUsuarios.length - totalCompletados;

  const porcentajeProgreso =
    displayUsuarios.length > 0
      ? Math.round((totalCompletados / displayUsuarios.length) * 100)
      : 0;

  return (
    <div className="cuadrilla-view-container">
      <div className="cuadrilla-main-card">
        {/* Cabecera simple y clara */}
        <header className="cuadrilla-header-bar">
          <div className="cuadrilla-title-block">
            <span className="cuadrilla-kicker">MIS LISTAS DE TRABAJO</span>
            <h1>{currentUser?.cuadrillaNombre || "Mi Cuadrilla"}</h1>
          </div>

          <div className="cuadrilla-header-actions">
            <button
              type="button"
              onClick={handleRefreshAll}
              className="cuadrilla-btn-header"
              title="Actualizar listas"
              disabled={cargandoGeneral || cargandoListados}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
              <span>Actualizar</span>
            </button>
            <a
              href="/api/auth/logout"
              className="cuadrilla-btn-header cuadrilla-btn-logout"
              title="Cerrar sesión"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Salir</span>
            </a>
          </div>
        </header>

        {/* Estado cargando o sin listas */}
        {cargandoListados && listados.length === 0 ? (
          <div className="cuadrilla-empty-state">
            <div className="cuadrilla-empty-title">Cargando listas...</div>
            <p className="cuadrilla-empty-text">
              Buscando listas asignadas para tu cuadrilla.
            </p>
          </div>
        ) : listados.length === 0 ? (
          <div className="cuadrilla-empty-state">
            <div className="cuadrilla-empty-icon">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              </svg>
            </div>
            <div className="cuadrilla-empty-title">Aún no hay listas asignadas</div>
            <p className="cuadrilla-empty-text">
              Cuando te asignen una lista de trabajo, aparecerá aquí automáticamente.
            </p>
          </div>
        ) : (
          <>
            {/* Selector de Listas (solo visible cuando hay más de 1 lista, claro y sin scroll oculto) */}
            {listados.length > 1 && (
              <section className="cuadrilla-selector-section" aria-label="Listas asignadas">
                <div className="cuadrilla-section-label">
                  Toca una lista para verla ({listados.length}):
                </div>
                <div className="cuadrilla-listados-grid">
                  {listados.map((l) => {
                    const isActive = activeListado?.id === l.id;
                    const comp = l.stats ? l.stats.completados : l.items.filter((i) => i.completado).length;
                    const tot = l.stats ? l.stats.total : l.items.length;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setSelectedListadoId(l.id)}
                        className={`cuadrilla-listado-choice ${isActive ? "active" : ""} ${l.completado ? "is-done" : ""}`}
                      >
                        <div className="cuadrilla-choice-left">
                          {l.completado && <span className="cuadrilla-choice-check">✓</span>}
                          <span className="cuadrilla-choice-title">{l.titulo}</span>
                        </div>
                        <span className="cuadrilla-choice-count">
                          {comp}/{tot}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Resumen de la Lista Activa */}
            {activeListado && (
              <section
                className={`cuadrilla-banner-listado ${activeListado.completado ? "is-done" : ""}`}
                aria-label="Resumen de lista activa"
              >
                <div className="cuadrilla-banner-top">
                  <div className="cuadrilla-banner-title-wrap">
                    <span className={`cuadrilla-banner-tag ${activeListado.completado ? "is-done" : ""}`}>
                      {activeListado.completado ? "✓ Lista terminada" : "Lista activa"}
                    </span>
                    <h2 className="cuadrilla-banner-title">{activeListado.titulo}</h2>
                  </div>
                  <div className="cuadrilla-banner-stats">
                    <strong>{totalCompletados}</strong> de <strong>{displayUsuarios.length}</strong> hechos ({porcentajeProgreso}%)
                  </div>
                </div>

                {activeListado.descripcion && (
                  <p className="cuadrilla-banner-desc">{activeListado.descripcion}</p>
                )}

                <div className="cuadrilla-banner-progress-wrap" aria-hidden="true">
                  <div
                    className={`cuadrilla-banner-progress-bar ${activeListado.completado ? "is-done" : ""}`}
                    style={{ width: `${porcentajeProgreso}%` }}
                  />
                </div>

                <div className="cuadrilla-banner-footer">
                  <div className="cuadrilla-banner-status-row">
                    {activeListado.completado ? (
                      <span className="cuadrilla-status-chip is-done">
                        ✓ Enviada como terminada
                      </span>
                    ) : (
                      <span className="cuadrilla-status-chip">
                        Faltan {totalPendientes} {totalPendientes === 1 ? "usuario" : "usuarios"}
                      </span>
                    )}
                    {activeListado.terminado && (
                      <span className="cuadrilla-status-chip is-locked">
                        🔒 Cerrada por admin
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={actualizandoListado}
                    onClick={() =>
                      handleToggleListadoCompletado(activeListado.id, !!activeListado.completado)
                    }
                    className={`cuadrilla-btn-terminar-lista ${activeListado.completado ? "is-done" : ""}`}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>
                      {actualizandoListado
                        ? "Guardando..."
                        : activeListado.completado
                          ? "Reabrir lista"
                          : "Dar por terminado"}
                    </span>
                  </button>
                </div>
              </section>
            )}

            {/* Buscador grande + 3 botones de filtro claros */}
            <section className="cuadrilla-controls-block" aria-label="Buscar y filtrar">
              <div className="cuadrilla-search-box">
                <span className="cuadrilla-search-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </span>
                <input
                  type="text"
                  className="cuadrilla-search-input"
                  placeholder="Buscar calle, nombre o N° de usuario..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="cuadrilla-search-clear"
                    onClick={() => setSearchTerm("")}
                    aria-label="Borrar búsqueda"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="cuadrilla-filter-segment" role="group" aria-label="Filtrar por estado">
                <button
                  type="button"
                  onClick={() => setFiltroEstado("todos")}
                  className={`cuadrilla-filter-btn ${filtroEstado === "todos" ? "active" : ""}`}
                >
                  <span>Todos</span>
                  <strong>{displayUsuarios.length}</strong>
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroEstado("pendientes")}
                  className={`cuadrilla-filter-btn ${filtroEstado === "pendientes" ? "active" : ""}`}
                >
                  <span>Faltan</span>
                  <strong>{totalPendientes}</strong>
                </button>
                <button
                  type="button"
                  onClick={() => setFiltroEstado("completados")}
                  className={`cuadrilla-filter-btn ${filtroEstado === "completados" ? "active" : ""}`}
                >
                  <span>Hechos</span>
                  <strong>{totalCompletados}</strong>
                </button>
              </div>
            </section>

            {/* Paginación superior solo si hay varias páginas */}
            {totalPaginas > 1 && (
              <div className="cuadrilla-pagination-bar">
                <button
                  type="button"
                  disabled={paginaActual <= 1}
                  onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
                  className="cuadrilla-page-btn"
                >
                  ← Anterior
                </button>
                <span className="cuadrilla-page-info">
                  Página {paginaActual} de {totalPaginas}
                </span>
                <button
                  type="button"
                  disabled={paginaActual >= totalPaginas}
                  onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
                  className="cuadrilla-page-btn"
                >
                  Siguiente →
                </button>
              </div>
            )}

            {/* Tarjetas de Usuarios */}
            <div className="cuadrilla-list-wrap">
              {usuariosPaginados.length === 0 ? (
                <div className="cuadrilla-empty-state">
                  <div className="cuadrilla-empty-title">
                    {displayUsuarios.length === 0
                      ? "Esta lista no tiene usuarios"
                      : "No hay resultados"}
                  </div>
                  <p className="cuadrilla-empty-text">
                    {displayUsuarios.length === 0
                      ? "Todavía no se agregaron usuarios en este listado."
                      : "Probá borrando la búsqueda o cambiando el filtro de arriba."}
                  </p>
                </div>
              ) : (
                usuariosPaginados.map((u, idx) => {
                  const isCompletado =
                    completadosMap[u.id] !== undefined
                      ? completadosMap[u.id]
                      : !!u.completado;
                  const fichaUrl = `/ficha/${encodeURIComponent(u.nroUsuario || String(u.id))}?uid=${u.id}`;
                  const navUrl =
                    u.latitud && u.longitud
                      ? `https://www.google.com/maps?q=${u.latitud},${u.longitud}`
                      : u.maps && u.maps.startsWith("http")
                        ? u.maps
                        : u.domicilio
                          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${u.domicilio}, Zarate, Buenos Aires`)}`
                          : null;

                  const ordenNumero = (u as any)._orden || (paginaActual - 1) * ITEMS_PER_PAGE + idx + 1;
                  const animState = animatingIds[u.id];
                  const isLeaving =
                    (animState === "done" && filtroEstado === "pendientes") ||
                    (animState === "undone" && filtroEstado === "completados");

                  return (
                    <article
                      key={u.id}
                      className={`cuadrilla-list-item ${isCompletado ? "is-completado" : ""} ${
                        animState === "done" ? "just-completed" : ""
                      } ${isLeaving ? "is-leaving" : ""}`}
                    >
                      <div className="cuadrilla-item-info">
                        {/* Fila 1: Número de orden + N° de usuario + Estado (Pendiente / Realizado) */}
                        <div className="cuadrilla-card-top-row">
                          <div className="cuadrilla-card-id-group">
                            <span className="cuadrilla-order-num">#{ordenNumero}</span>
                            <span className="cuadrilla-item-nro">
                              N° {u.nroUsuario || u.id}
                            </span>
                          </div>
                          <span className={`cuadrilla-done-pill ${isCompletado ? "is-done" : ""}`}>
                            {isCompletado ? "✓ Realizado" : "Pendiente"}
                          </span>
                        </div>

                        {/* Dirección destacada */}
                        <div className="cuadrilla-address-block">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                            <circle cx="12" cy="10" r="3" />
                          </svg>
                          <div className="cuadrilla-address-text">
                            <span className="cuadrilla-address-label">Dirección</span>
                            <div className="cuadrilla-address-value">
                              {u.domicilio || "Sin domicilio cargado"}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Botones grandes y claros */}
                      <div className="cuadrilla-item-actions">
                        {navUrl && (
                          <a
                            href={navUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="cuadrilla-btn-gps"
                          >
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                              <circle cx="12" cy="10" r="3" />
                            </svg>
                            <span>Ver en Maps</span>
                          </a>
                        )}

                        <Link href={fichaUrl} className="cuadrilla-btn-abrir-ficha">
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                            <circle cx="12" cy="13" r="4" />
                          </svg>
                          <span>Ver Ficha</span>
                        </Link>

                        <button
                          type="button"
                          onClick={() =>
                            handleToggleCompletado(
                              u.id,
                              isCompletado,
                              (u as any)._itemId,
                              (u as any)._idListado,
                              u.domicilio || u.nombre || `Usuario ${u.nroUsuario || u.id}`
                            )
                          }
                          className={`cuadrilla-btn-completar ${isCompletado ? "is-active" : ""} ${
                            animState === "done" ? "just-popped" : ""
                          }`}
                        >
                          <svg
                            width="20"
                            height="20"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            {isCompletado ? (
                              <path d="M20 6 9 17l-5-5" />
                            ) : (
                              <circle cx="12" cy="12" r="9" />
                            )}
                          </svg>
                          <span>
                            {isCompletado ? "Realizado (tocar para deshacer)" : "Marcar como Realizado"}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>

            {/* Paginación Inferior */}
            {totalPaginas > 1 && (
              <div className="cuadrilla-pagination-bar bottom">
                <button
                  type="button"
                  disabled={paginaActual <= 1}
                  onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
                  className="cuadrilla-page-btn"
                >
                  ← Anterior
                </button>
                <span className="cuadrilla-page-info">
                  Página {paginaActual} de {totalPaginas}
                </span>
                <button
                  type="button"
                  disabled={paginaActual >= totalPaginas}
                  onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
                  className="cuadrilla-page-btn"
                >
                  Siguiente →
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Aviso flotante grande y claro al marcar como realizado */}
      {toastAviso && (
        <div
          key={toastAviso.id}
          role="status"
          aria-live="polite"
          className={`cuadrilla-toast is-${toastAviso.tipo}`}
        >
          <span className="cuadrilla-toast-icon" aria-hidden="true">
            {toastAviso.tipo === "done" ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            ) : toastAviso.tipo === "undone" ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 7v6h6" />
                <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            )}
          </span>
          <div className="cuadrilla-toast-body">
            <div className="cuadrilla-toast-title">{toastAviso.titulo}</div>
            {toastAviso.subtitulo && (
              <div className="cuadrilla-toast-sub">{toastAviso.subtitulo}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
