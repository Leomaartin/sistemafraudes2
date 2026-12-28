"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { ToastContainer, toast } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import "../css/materiales.css";

interface MaterialItem {
  id: number;
  nombre: string;
  cantidad: number;
  unidad: string;
  descripcion: string | null;
  imagen: string | null;
  motivo: string | null;
  createdAt?: string;
  _count?: { movimientos: number };
}

interface MovimientoItem {
  id: number;
  materialId: number;
  usuarioId: number;
  cantidad: number;
  motivo: string;
  fecha: string;
  material: {
    id: number;
    nombre: string;
    unidad: string;
    imagen: string | null;
  };
  usuario: {
    id: number;
    nroUsuario: string;
    nombre: string;
    domicilio: string | null;
  };
}

interface UsuarioBusqueda {
  id: number;
  nroUsuario: string;
  nombre: string;
  domicilio: string | null;
}

type Subseccion = "stock" | "movimientos" | "mensual";
type ModoVistaStock = "tarjetas" | "tabla";

function getMesActualYYYYMM(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function cambiarMes(yyyyMm: string, delta: number): string {
  const [y, m] = yyyyMm.split("-").map(Number);
  const d = new Date(y, (m || 1) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatearNombreMes(yyyyMm: string): string {
  try {
    const [y, m] = yyyyMm.split("-").map(Number);
    const d = new Date(y, (m || 1) - 1, 1);
    const texto = d.toLocaleDateString("es-AR", { month: "long", year: "numeric" });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  } catch {
    return yyyyMm;
  }
}

function formatearFechaHora(fecha: string): string {
  try {
    const d = new Date(fecha);
    if (isNaN(d.getTime())) return "—";
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  } catch {
    return "—";
  }
}

export default function AdministracionMaterialesPage() {
  const [tab, setTab] = useState<Subseccion>("stock");
  const [modoVista, setModoVista] = useState<ModoVistaStock>("tarjetas");
  const [materiales, setMateriales] = useState<MaterialItem[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoItem[]>([]);
  const [movimientosMes, setMovimientosMes] = useState<MovimientoItem[]>([]);
  const [cargando, setCargando] = useState(true);
  const [cargandoMes, setCargandoMes] = useState(false);
  const [busqueda, setBusqueda] = useState("");

  // Usos mensuales
  const [mesSeleccionado, setMesSeleccionado] = useState<string>(getMesActualYYYYMM);
  const [busquedaMes, setBusquedaMes] = useState("");

  // Modal Crear / Editar material
  const [modalOpen, setModalOpen] = useState(false);
  const [editando, setEditando] = useState<MaterialItem | null>(null);
  const [guardandoMat, setGuardandoMat] = useState(false);
  const [formNombre, setFormNombre] = useState("");
  const [formCantidad, setFormCantidad] = useState("0");
  const [formUnidad, setFormUnidad] = useState("u.");
  const [formDescripcion, setFormDescripcion] = useState("");
  const [formMotivo, setFormMotivo] = useState("");
  const [formImagenFile, setFormImagenFile] = useState<File | null>(null);
  const [formImagenPreview, setFormImagenPreview] = useState<string | null>(null);
  const [eliminarImagenExistente, setEliminarImagenExistente] = useState(false);

  // Formulario de consumo por usuario
  const [userSearch, setUserSearch] = useState("");
  const [userResultados, setUserResultados] = useState<UsuarioBusqueda[]>([]);
  const [buscandoUsuarios, setBuscandoUsuarios] = useState(false);
  const [usuarioElegido, setUsuarioElegido] = useState<UsuarioBusqueda | null>(null);
  const [movMaterialId, setMovMaterialId] = useState<string>("");
  const [movCantidad, setMovCantidad] = useState<string>("");
  const [movMotivo, setMovMotivo] = useState<string>("");
  const [guardandoMov, setGuardandoMov] = useState(false);

  const cargarMovimientosMes = useCallback(async (mes: string) => {
    setCargandoMes(true);
    try {
      const res = await fetch(`/api/materiales/movimientos?mes=${encodeURIComponent(mes)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data: MovimientoItem[] = await res.json();
        setMovimientosMes(data);
      }
    } catch (err) {
      console.error("Error cargando usos mensuales:", err);
    } finally {
      setCargandoMes(false);
    }
  }, []);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    try {
      const [resMat, resMov] = await Promise.all([
        fetch("/api/materiales", { cache: "no-store" }),
        fetch("/api/materiales/movimientos", { cache: "no-store" }),
      ]);
      if (resMat.ok) {
        const dataMat: MaterialItem[] = await resMat.json();
        setMateriales(dataMat);
      }
      if (resMov.ok) {
        const dataMov: MovimientoItem[] = await resMov.json();
        setMovimientos(dataMov);
      }
      await cargarMovimientosMes(mesSeleccionado);
    } catch (err) {
      console.error("Error cargando materiales:", err);
      toast.error("No se pudieron cargar los materiales.");
    } finally {
      setCargando(false);
    }
  }, [cargarMovimientosMes, mesSeleccionado]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  useEffect(() => {
    cargarMovimientosMes(mesSeleccionado);
  }, [mesSeleccionado, cargarMovimientosMes]);

  // Buscador en vivo de usuarios para asignar material
  useEffect(() => {
    const q = userSearch.trim();
    if (q.length < 2) {
      setUserResultados([]);
      return;
    }
    const timer = setTimeout(async () => {
      setBuscandoUsuarios(true);
      try {
        const res = await fetch(`/api/usuariosapi?search=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setUserResultados(Array.isArray(data) ? data.slice(0, 15) : []);
        }
      } catch {
        // ignorar
      } finally {
        setBuscandoUsuarios(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [userSearch]);

  const materialesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return materiales;
    return materiales.filter(
      (m) =>
        m.nombre.toLowerCase().includes(q) ||
        (m.descripcion || "").toLowerCase().includes(q) ||
        (m.motivo || "").toLowerCase().includes(q)
    );
  }, [materiales, busqueda]);

  const stats = useMemo(() => {
    const total = materiales.length;
    const sinStock = materiales.filter((m) => m.cantidad <= 0).length;
    const stockBajo = materiales.filter((m) => m.cantidad > 0 && m.cantidad <= 5).length;
    return { total, sinStock, stockBajo };
  }, [materiales]);

  // Filtrado y resumen de usos mensuales
  const movimientosMesFiltrados = useMemo(() => {
    const q = busquedaMes.trim().toLowerCase();
    if (!q) return movimientosMes;
    return movimientosMes.filter(
      (mov) =>
        mov.material.nombre.toLowerCase().includes(q) ||
        mov.usuario.nroUsuario.toLowerCase().includes(q) ||
        mov.usuario.nombre.toLowerCase().includes(q) ||
        (mov.usuario.domicilio || "").toLowerCase().includes(q) ||
        mov.motivo.toLowerCase().includes(q)
    );
  }, [movimientosMes, busquedaMes]);

  const resumenMensual = useMemo(() => {
    const porMaterial = new Map<
      number,
      { nombre: string; unidad: string; totalCantidad: number; usos: number }
    >();
    const usuariosUnicos = new Set<number>();

    for (const mov of movimientosMesFiltrados) {
      usuariosUnicos.add(mov.usuarioId);
      const prev = porMaterial.get(mov.materialId);
      if (prev) {
        prev.totalCantidad = Number((prev.totalCantidad + mov.cantidad).toFixed(3));
        prev.usos += 1;
      } else {
        porMaterial.set(mov.materialId, {
          nombre: mov.material.nombre,
          unidad: mov.material.unidad,
          totalCantidad: mov.cantidad,
          usos: 1,
        });
      }
    }

    return {
      totalRegistros: movimientosMesFiltrados.length,
      totalUsuarios: usuariosUnicos.size,
      materialesResumen: Array.from(porMaterial.values()).sort(
        (a, b) => b.totalCantidad - a.totalCantidad
      ),
    };
  }, [movimientosMesFiltrados]);

  const abrirModalNuevo = () => {
    setEditando(null);
    setFormNombre("");
    setFormCantidad("0");
    setFormUnidad("u.");
    setFormDescripcion("");
    setFormMotivo("");
    setFormImagenFile(null);
    setFormImagenPreview(null);
    setEliminarImagenExistente(false);
    setModalOpen(true);
  };

  const abrirModalEditar = (m: MaterialItem) => {
    setEditando(m);
    setFormNombre(m.nombre);
    setFormCantidad(String(m.cantidad));
    setFormUnidad(m.unidad || "u.");
    setFormDescripcion(m.descripcion || "");
    setFormMotivo(m.motivo || "");
    setFormImagenFile(null);
    setFormImagenPreview(m.imagen || null);
    setEliminarImagenExistente(false);
    setModalOpen(true);
  };

  const handleSeleccionarImagen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormImagenFile(file);
    setEliminarImagenExistente(false);
    setFormImagenPreview(URL.createObjectURL(file));
  };

  const handleGuardarMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNombre.trim()) {
      toast.warning("Ingresá el nombre del material.");
      return;
    }
    const cantNum = Number(formCantidad);
    if (isNaN(cantNum) || cantNum < 0) {
      toast.warning("Ingresá una cantidad válida (0 o mayor).");
      return;
    }

    setGuardandoMat(true);
    try {
      const fd = new FormData();
      if (editando) fd.append("id", String(editando.id));
      fd.append("nombre", formNombre.trim());
      fd.append("cantidad", String(cantNum));
      fd.append("unidad", formUnidad.trim() || "u.");
      fd.append("descripcion", formDescripcion.trim());
      fd.append("motivo", formMotivo.trim());
      if (formImagenFile) {
        fd.append("imagen", formImagenFile);
      } else if (eliminarImagenExistente) {
        fd.append("eliminarImagen", "true");
      }

      const res = await fetch("/api/materiales", {
        method: editando ? "PUT" : "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Error al guardar el material.");
        return;
      }

      toast.success(editando ? "Material actualizado." : "Material creado correctamente.");
      setModalOpen(false);
      cargarDatos();
    } catch (err) {
      console.error(err);
      toast.error("Error de conexión al guardar.");
    } finally {
      setGuardandoMat(false);
    }
  };

  const handleEliminarMaterial = async (m: MaterialItem) => {
    const ok = window.confirm(
      `¿Seguro que querés eliminar "${m.nombre}"?\nTambién se eliminarán sus registros de movimientos.`
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/materiales?id=${m.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "No se pudo eliminar.");
        return;
      }
      toast.success(`"${m.nombre}" eliminado.`);
      cargarDatos();
    } catch {
      toast.error("Error al eliminar el material.");
    }
  };

  const handleRegistrarMovimiento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuarioElegido) {
      toast.warning("Buscá y seleccioná un usuario.");
      return;
    }
    if (!movMaterialId) {
      toast.warning("Seleccioná un material.");
      return;
    }
    const cantNum = Number(movCantidad);
    if (isNaN(cantNum) || cantNum <= 0) {
      toast.warning("Ingresá una cantidad mayor a 0.");
      return;
    }
    if (!movMotivo.trim()) {
      toast.warning("Ingresá el motivo (ej: Bajada nueva / reemplazo de acometida).");
      return;
    }

    setGuardandoMov(true);
    try {
      const res = await fetch("/api/materiales/movimientos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usuarioId: usuarioElegido.id,
          materialId: Number(movMaterialId),
          cantidad: cantNum,
          motivo: movMotivo.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "No se pudo registrar el consumo.");
        return;
      }

      toast.success("Consumo registrado y descontado del stock.");
      setMovCantidad("");
      setMovMotivo("");
      setUsuarioElegido(null);
      setUserSearch("");
      cargarDatos();
    } catch {
      toast.error("Error de conexión al registrar consumo.");
    } finally {
      setGuardandoMov(false);
    }
  };

  const handleAnularMovimiento = async (mov: MovimientoItem) => {
    const ok = window.confirm(
      `¿Anular este registro de ${mov.cantidad} ${mov.material.unidad} de "${mov.material.nombre}"?\nLa cantidad volverá automáticamente al stock.`
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/materiales/movimientos?id=${mov.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("No se pudo anular el movimiento.");
        return;
      }
      toast.success("Movimiento anulado y stock devuelto.");
      cargarDatos();
    } catch {
      toast.error("Error de conexión.");
    }
  };

  const irAAsignarMaterial = (materialId: number) => {
    setMovMaterialId(String(materialId));
    setTab("movimientos");
  };

  const materialSeleccionadoObj = materiales.find((m) => String(m.id) === movMaterialId);

  return (
    <div className="mat-shell">
      <ToastContainer position="top-right" autoClose={3000} theme="colored" />

      <div className="mat-wrapper">
        {/* Cabecera */}
        <header className="mat-header">
          <div>
            <h1 className="mat-header-title">Administración de Materiales</h1>
            <p className="mat-header-sub">
              Stock y gestión de materiales, descuentos por usuario y registro de usos mensuales
            </p>
          </div>
          <div className="mat-header-actions">
            <button type="button" className="mat-btn-secondary" onClick={cargarDatos}>
              ↻ Actualizar
            </button>
            <button type="button" className="mat-btn-primary" onClick={abrirModalNuevo}>
              + Nuevo Material
            </button>
          </div>
        </header>

        {/* Contenedor principal */}
        <div className="mat-main-card">
          {/* 3 Subsecciones */}
          <nav className="mat-tabs-bar" aria-label="Subsecciones de materiales">
            <button
              type="button"
              className={`mat-tab-btn ${tab === "stock" ? "active" : ""}`}
              onClick={() => setTab("stock")}
            >
              <span>📦 Stock y Materiales</span>
              <span className="mat-tab-badge">{materiales.length}</span>
            </button>
            <button
              type="button"
              className={`mat-tab-btn ${tab === "movimientos" ? "active" : ""}`}
              onClick={() => setTab("movimientos")}
            >
              <span>👤 Descontar en Usuario</span>
              <span className="mat-tab-badge">{movimientos.length}</span>
            </button>
            <button
              type="button"
              className={`mat-tab-btn ${tab === "mensual" ? "active" : ""}`}
              onClick={() => setTab("mensual")}
            >
              <span>📅 Usos Mensuales</span>
              <span className="mat-tab-badge">{movimientosMes.length}</span>
            </button>
          </nav>

          {/* ================= SUBSECCIÓN 1: STOCK + GESTIÓN (TARJETAS O TABLA) ================= */}
          {tab === "stock" && (
            <>
              <div className="mat-toolbar">
                <div className="mat-search-wrap">
                  <span className="mat-search-icon">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </span>
                  <input
                    type="text"
                    className="mat-search-input"
                    placeholder="Buscar material por nombre, descripción o motivo..."
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                  />
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                  <div className="mat-stats-pills">
                    <span className="mat-stat-pill">Total: {stats.total}</span>
                    {stats.stockBajo > 0 && (
                      <span className="mat-stat-pill warn">Stock bajo: {stats.stockBajo}</span>
                    )}
                    {stats.sinStock > 0 && (
                      <span className="mat-stat-pill danger">Sin stock: {stats.sinStock}</span>
                    )}
                  </div>

                  {/* Selector de visualización: Tarjetas (Tienda) vs Tabla */}
                  <div className="mat-view-toggle" role="group" aria-label="Cambiar visualización">
                    <button
                      type="button"
                      className={`mat-view-btn ${modoVista === "tarjetas" ? "active" : ""}`}
                      onClick={() => setModoVista("tarjetas")}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                        <rect x="3" y="3" width="7" height="7" rx="1" />
                        <rect x="14" y="3" width="7" height="7" rx="1" />
                        <rect x="3" y="14" width="7" height="7" rx="1" />
                        <rect x="14" y="14" width="7" height="7" rx="1" />
                      </svg>
                      <span>Tarjetas</span>
                    </button>
                    <button
                      type="button"
                      className={`mat-view-btn ${modoVista === "tabla" ? "active" : ""}`}
                      onClick={() => setModoVista("tabla")}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                        <line x1="8" y1="6" x2="21" y2="6" />
                        <line x1="8" y1="12" x2="21" y2="12" />
                        <line x1="8" y1="18" x2="21" y2="18" />
                        <line x1="3" y1="6" x2="3.01" y2="6" />
                        <line x1="3" y1="12" x2="3.01" y2="12" />
                        <line x1="3" y1="18" x2="3.01" y2="18" />
                      </svg>
                      <span>Tabla</span>
                    </button>
                  </div>
                </div>
              </div>

              {cargando ? (
                <div className="mat-empty-box">Cargando catálogo de materiales...</div>
              ) : materialesFiltrados.length === 0 ? (
                <div className="mat-empty-box">
                  <div style={{ fontSize: "17px", fontWeight: 800, color: "#0f172a", marginBottom: "6px" }}>
                    {materiales.length === 0
                      ? "Todavía no hay materiales cargados"
                      : "No se encontraron materiales"}
                  </div>
                  <p style={{ margin: "0 0 16px", fontSize: "14px" }}>
                    {materiales.length === 0
                      ? "Creá el primer material para comenzar a controlar tu stock."
                      : "Probá con otro término de búsqueda."}
                  </p>
                  {materiales.length === 0 && (
                    <button type="button" className="mat-btn-green" onClick={abrirModalNuevo}>
                      + Cargar primer material
                    </button>
                  )}
                </div>
              ) : modoVista === "tarjetas" ? (
                /* VISTA TARJETAS ESTILO TIENDA */
                <div className="mat-store-grid">
                  {materialesFiltrados.map((m) => {
                    const estadoStock =
                      m.cantidad <= 0 ? "out" : m.cantidad <= 5 ? "low" : "ok";
                    return (
                      <article key={m.id} className="mat-product-card">
                        <div className="mat-product-img-box">
                          {m.imagen ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={m.imagen} alt={m.nombre} className="mat-product-img" />
                          ) : (
                            <div className="mat-product-placeholder">
                              <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                                <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                                <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                                <line x1="12" y1="22.08" x2="12" y2="12" />
                              </svg>
                              <span>Sin foto</span>
                            </div>
                          )}
                          <span className={`mat-stock-badge ${estadoStock}`}>
                            {estadoStock === "out"
                              ? "Sin stock"
                              : estadoStock === "low"
                                ? "Stock bajo"
                                : "Disponible"}
                          </span>
                        </div>

                        <div className="mat-product-body">
                          <h3 className="mat-product-title">{m.nombre}</h3>
                          <p className="mat-product-desc">
                            {m.descripcion || "Sin descripción cargada."}
                          </p>
                          {m.motivo && (
                            <div className="mat-product-motivo">Uso: {m.motivo}</div>
                          )}

                          <div className="mat-product-stock-row">
                            <span className="mat-product-stock-label">Stock actual</span>
                            <div className="mat-product-stock-num">
                              {m.cantidad}
                              <span>{m.unidad}</span>
                            </div>
                          </div>

                          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
                            <button
                              type="button"
                              className="mat-btn-green"
                              disabled={m.cantidad <= 0}
                              onClick={() => irAAsignarMaterial(m.id)}
                              style={{ padding: "9px 12px", fontSize: "13px", width: "100%" }}
                            >
                              Descontar en usuario
                            </button>
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                              <button
                                type="button"
                                className="mat-btn-secondary"
                                onClick={() => abrirModalEditar(m)}
                                style={{ padding: "8px 10px", fontSize: "12.5px" }}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="mat-btn-danger"
                                onClick={() => handleEliminarMaterial(m)}
                                style={{ padding: "8px 10px", fontSize: "12.5px" }}
                              >
                                Eliminar
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                /* VISTA TABLA CRUD */
                <div className="mat-table-wrap">
                  <table className="mat-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Material</th>
                        <th>Stock</th>
                        <th>Descripción</th>
                        <th>Motivo habitual</th>
                        <th>Usos</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {materialesFiltrados.map((m) => (
                        <tr key={m.id}>
                          <td style={{ fontWeight: 800, color: "#64748b" }}>#{m.id}</td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                              {m.imagen ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={m.imagen} alt={m.nombre} className="mat-table-thumb" />
                              ) : (
                                <div className="mat-table-thumb">📦</div>
                              )}
                              <strong style={{ color: "#0f172a" }}>{m.nombre}</strong>
                            </div>
                          </td>
                          <td>
                            <span
                              style={{
                                fontWeight: 800,
                                padding: "4px 10px",
                                borderRadius: "999px",
                                background:
                                  m.cantidad <= 0
                                    ? "#fee2e2"
                                    : m.cantidad <= 5
                                      ? "#fef3c7"
                                      : "#dcfce7",
                                color:
                                  m.cantidad <= 0
                                    ? "#991b1b"
                                    : m.cantidad <= 5
                                      ? "#92400e"
                                      : "#166534",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {m.cantidad} {m.unidad}
                            </span>
                          </td>
                          <td style={{ maxWidth: "240px", color: "#475569" }}>
                            {m.descripcion || "—"}
                          </td>
                          <td style={{ color: "#475569" }}>{m.motivo || "—"}</td>
                          <td style={{ fontWeight: 700 }}>{m._count?.movimientos || 0}</td>
                          <td>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                              <button
                                type="button"
                                className="mat-btn-green"
                                disabled={m.cantidad <= 0}
                                style={{ padding: "7px 10px", fontSize: "12px" }}
                                onClick={() => irAAsignarMaterial(m.id)}
                              >
                                Descontar
                              </button>
                              <button
                                type="button"
                                className="mat-btn-secondary"
                                style={{ padding: "7px 10px", fontSize: "12px" }}
                                onClick={() => abrirModalEditar(m)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="mat-btn-danger"
                                style={{ padding: "7px 10px", fontSize: "12px" }}
                                onClick={() => handleEliminarMaterial(m)}
                              >
                                Eliminar
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          {/* ================= SUBSECCIÓN 2: DESCONTAR MATERIAL EN USUARIO ================= */}
          {tab === "movimientos" && (
            <div className="mat-mov-layout">
              <form className="mat-form-card" onSubmit={handleRegistrarMovimiento}>
                <h2 className="mat-form-title">Registrar material usado en usuario</h2>
                <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
                  Al guardar, la cantidad utilizada se descuenta automáticamente del stock y queda registrada en Usos Mensuales.
                </p>

                {/* Selector de Usuario */}
                <div className="mat-field">
                  <label>1. Usuario / Suministro *</label>
                  {usuarioElegido ? (
                    <div className="mat-user-selected-pill">
                      <div>
                        <div>
                          #{usuarioElegido.nroUsuario} — {usuarioElegido.nombre}
                        </div>
                        {usuarioElegido.domicilio && (
                          <div style={{ fontSize: "12px", fontWeight: 600, opacity: 0.85 }}>
                            {usuarioElegido.domicilio}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setUsuarioElegido(null);
                          setUserSearch("");
                        }}
                        style={{
                          border: "none",
                          background: "#ffffff",
                          color: "#065f46",
                          borderRadius: "8px",
                          padding: "4px 9px",
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        Cambiar
                      </button>
                    </div>
                  ) : (
                    <>
                      <input
                        type="text"
                        className="mat-input"
                        placeholder="Buscar por N° usuario, nombre o domicilio..."
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                      />
                      {buscandoUsuarios && (
                        <div style={{ fontSize: "12px", color: "#64748b" }}>Buscando usuarios...</div>
                      )}
                      {userResultados.length > 0 && (
                        <div className="mat-user-results">
                          {userResultados.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              className="mat-user-option"
                              onClick={() => {
                                setUsuarioElegido(u);
                                setUserResultados([]);
                              }}
                            >
                              <div style={{ fontWeight: 800, fontSize: "13.5px", color: "#0f172a" }}>
                                #{u.nroUsuario} — {u.nombre}
                              </div>
                              <div style={{ fontSize: "12px", color: "#64748b" }}>
                                {u.domicilio || "Sin domicilio"}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Selector de Material */}
                <div className="mat-field">
                  <label>2. Material utilizado *</label>
                  <select
                    className="mat-select"
                    value={movMaterialId}
                    onChange={(e) => setMovMaterialId(e.target.value)}
                  >
                    <option value="">-- Seleccionar material --</option>
                    {materiales.map((m) => (
                      <option key={m.id} value={m.id} disabled={m.cantidad <= 0}>
                        {m.nombre} (Stock: {m.cantidad} {m.unidad})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Cantidad */}
                <div className="mat-field">
                  <label>
                    3. Cantidad utilizada *{" "}
                    {materialSeleccionadoObj ? `(${materialSeleccionadoObj.unidad})` : ""}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    className="mat-input"
                    placeholder="Ej: 3"
                    value={movCantidad}
                    onChange={(e) => setMovCantidad(e.target.value)}
                  />
                </div>

                {/* Motivo */}
                <div className="mat-field">
                  <label>4. Motivo / Trabajo realizado *</label>
                  <textarea
                    rows={3}
                    className="mat-textarea"
                    placeholder="Ej: Bajada nueva, cambio de acometida, reemplazo de medidor..."
                    value={movMotivo}
                    onChange={(e) => setMovMotivo(e.target.value)}
                  />
                </div>

                <button type="submit" className="mat-btn-green" disabled={guardandoMov}>
                  {guardandoMov ? "Guardando..." : "Registrar y descontar del stock"}
                </button>
              </form>

              {/* Últimos consumos */}
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <h2 className="mat-form-title">Últimos consumos registrados</h2>
                {movimientos.length === 0 ? (
                  <div className="mat-empty-box">
                    Todavía no se registraron consumos de materiales en usuarios.
                  </div>
                ) : (
                  <div className="mat-table-wrap">
                    <table className="mat-table">
                      <thead>
                        <tr>
                          <th>Fecha</th>
                          <th>Usuario</th>
                          <th>Material</th>
                          <th>Cantidad</th>
                          <th>Motivo</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {movimientos.map((mov) => (
                          <tr key={mov.id}>
                            <td style={{ whiteSpace: "nowrap", fontSize: "12.5px", color: "#64748b" }}>
                              {formatearFechaHora(mov.fecha)}
                            </td>
                            <td>
                              <div style={{ fontWeight: 800, color: "#0f172a" }}>
                                #{mov.usuario.nroUsuario}
                              </div>
                              <div style={{ fontSize: "12.5px", color: "#475569" }}>
                                {mov.usuario.nombre}
                              </div>
                            </td>
                            <td style={{ fontWeight: 700 }}>{mov.material.nombre}</td>
                            <td>
                              <span
                                style={{
                                  fontWeight: 800,
                                  color: "#b91c1c",
                                  background: "#fee2e2",
                                  padding: "3px 9px",
                                  borderRadius: "8px",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                -{mov.cantidad} {mov.material.unidad}
                              </span>
                            </td>
                            <td style={{ color: "#334155", maxWidth: "240px" }}>{mov.motivo}</td>
                            <td>
                              <button
                                type="button"
                                className="mat-btn-danger"
                                onClick={() => handleAnularMovimiento(mov)}
                                title="Anular registro y devolver al stock"
                              >
                                Anular
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= SUBSECCIÓN 3: USOS MENSUALES ================= */}
          {tab === "mensual" && (
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              {/* Selector de mes y buscador */}
              <div className="mat-monthly-header">
                <div className="mat-month-nav">
                  <button
                    type="button"
                    className="mat-btn-secondary"
                    onClick={() => setMesSeleccionado((m) => cambiarMes(m, -1))}
                  >
                    ← Mes anterior
                  </button>
                  <input
                    type="month"
                    className="mat-month-input"
                    value={mesSeleccionado}
                    onChange={(e) => {
                      if (e.target.value) setMesSeleccionado(e.target.value);
                    }}
                  />
                  <button
                    type="button"
                    className="mat-btn-secondary"
                    onClick={() => setMesSeleccionado((m) => cambiarMes(m, 1))}
                  >
                    Mes siguiente →
                  </button>
                  <span style={{ fontSize: "15px", fontWeight: 800, color: "#065f46", marginLeft: "6px" }}>
                    {formatearNombreMes(mesSeleccionado)}
                  </span>
                </div>

                <div className="mat-search-wrap" style={{ maxWidth: "340px" }}>
                  <span className="mat-search-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                  </span>
                  <input
                    type="text"
                    className="mat-search-input"
                    placeholder="Filtrar por usuario, material o motivo..."
                    value={busquedaMes}
                    onChange={(e) => setBusquedaMes(e.target.value)}
                  />
                </div>
              </div>

              {/* Tarjetas de totales del mes */}
              <div className="mat-monthly-kpis">
                <div className="mat-kpi-card">
                  <span className="mat-kpi-label">Usos registrados en el mes</span>
                  <span className="mat-kpi-value">{resumenMensual.totalRegistros}</span>
                </div>
                <div className="mat-kpi-card">
                  <span className="mat-kpi-label">Usuarios con material asignado</span>
                  <span className="mat-kpi-value">{resumenMensual.totalUsuarios}</span>
                </div>
                <div className="mat-kpi-card">
                  <span className="mat-kpi-label">Materiales distintos usados</span>
                  <span className="mat-kpi-value">{resumenMensual.materialesResumen.length}</span>
                </div>
              </div>

              {/* Resumen acumulado por material en ese mes */}
              {resumenMensual.materialesResumen.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <div style={{ fontSize: "13px", fontWeight: 800, color: "#334155", textTransform: "uppercase" }}>
                    Total usado por material en {formatearNombreMes(mesSeleccionado)}:
                  </div>
                  <div className="mat-monthly-summary-grid">
                    {resumenMensual.materialesResumen.map((item, idx) => (
                      <div key={idx} className="mat-summary-chip">
                        <div>
                          <div className="mat-summary-chip-name">{item.nombre}</div>
                          <div style={{ fontSize: "11.5px", color: "#15803d", fontWeight: 600 }}>
                            {item.usos} {item.usos === 1 ? "registro" : "registros"}
                          </div>
                        </div>
                        <span className="mat-summary-chip-qty">
                          {item.totalCantidad} {item.unidad}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Detalle completo del mes con usuario, material, cantidad y motivo */}
              {cargandoMes ? (
                <div className="mat-empty-box">Cargando registros del mes...</div>
              ) : movimientosMesFiltrados.length === 0 ? (
                <div className="mat-empty-box">
                  <div style={{ fontSize: "16px", fontWeight: 800, color: "#0f172a", marginBottom: "6px" }}>
                    Sin usos registrados en {formatearNombreMes(mesSeleccionado)}
                  </div>
                  <p style={{ margin: 0, fontSize: "14px" }}>
                    Cuando registres un descuento de material para un usuario en este mes, aparecerá detallado aquí.
                  </p>
                </div>
              ) : (
                <div className="mat-table-wrap">
                  <table className="mat-table">
                    <thead>
                      <tr>
                        <th>Fecha y Hora</th>
                        <th>Usuario / Suministro</th>
                        <th>Domicilio</th>
                        <th>Material Usado</th>
                        <th>Cantidad</th>
                        <th>Motivo</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {movimientosMesFiltrados.map((mov) => (
                        <tr key={mov.id}>
                          <td style={{ whiteSpace: "nowrap", fontSize: "12.5px", color: "#64748b", fontWeight: 600 }}>
                            {formatearFechaHora(mov.fecha)}
                          </td>
                          <td>
                            <div style={{ fontWeight: 800, color: "#0b5c30" }}>
                              N° {mov.usuario.nroUsuario}
                            </div>
                            <div style={{ fontSize: "13px", fontWeight: 700, color: "#0f172a" }}>
                              {mov.usuario.nombre}
                            </div>
                          </td>
                          <td style={{ color: "#475569", fontSize: "13px" }}>
                            {mov.usuario.domicilio || "—"}
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              {mov.material.imagen ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={mov.material.imagen}
                                  alt={mov.material.nombre}
                                  className="mat-table-thumb"
                                  style={{ width: "36px", height: "36px" }}
                                />
                              ) : null}
                              <strong>{mov.material.nombre}</strong>
                            </div>
                          </td>
                          <td>
                            <span
                              style={{
                                fontWeight: 800,
                                color: "#b91c1c",
                                background: "#fee2e2",
                                padding: "4px 10px",
                                borderRadius: "8px",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {mov.cantidad} {mov.material.unidad}
                            </span>
                          </td>
                          <td style={{ color: "#334155", maxWidth: "260px" }}>{mov.motivo}</td>
                          <td>
                            <button
                              type="button"
                              className="mat-btn-danger"
                              onClick={() => handleAnularMovimiento(mov)}
                              title="Anular y devolver al stock"
                            >
                              Anular
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ================= MODAL CREAR / EDITAR MATERIAL ================= */}
      {modalOpen && (
        <div className="mat-modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="mat-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="mat-modal-head">
              <h2>{editando ? `Editar Material #${editando.id}` : "Nuevo Material"}</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{
                  width: "34px",
                  height: "34px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  cursor: "pointer",
                  fontWeight: 800,
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleGuardarMaterial} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div className="mat-field">
                <label>Nombre del material *</label>
                <input
                  type="text"
                  className="mat-input"
                  placeholder="Ej: Cable preensamblado 2x16, Medidor monofásico..."
                  value={formNombre}
                  onChange={(e) => setFormNombre(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div className="mat-field">
                  <label>Cantidad en stock *</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className="mat-input"
                    value={formCantidad}
                    onChange={(e) => setFormCantidad(e.target.value)}
                    required
                  />
                </div>
                <div className="mat-field">
                  <label>Unidad</label>
                  <select
                    className="mat-select"
                    value={formUnidad}
                    onChange={(e) => setFormUnidad(e.target.value)}
                  >
                    <option value="u.">Unidades (u.)</option>
                    <option value="metros">Metros</option>
                    <option value="kg">Kilogramos (kg)</option>
                    <option value="rollos">Rollos</option>
                    <option value="cajas">Cajas</option>
                    <option value="litros">Litros</option>
                  </select>
                </div>
              </div>

              <div className="mat-field">
                <label>Descripción</label>
                <textarea
                  rows={3}
                  className="mat-textarea"
                  placeholder="Detalles técnicos, calibre, marca o especificaciones..."
                  value={formDescripcion}
                  onChange={(e) => setFormDescripcion(e.target.value)}
                />
              </div>

              <div className="mat-field">
                <label>Motivo / Uso habitual</label>
                <input
                  type="text"
                  className="mat-input"
                  placeholder="Ej: Bajada de acometida, corte, reconexión..."
                  value={formMotivo}
                  onChange={(e) => setFormMotivo(e.target.value)}
                />
              </div>

              <div className="mat-field">
                <label>Imagen del material</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="mat-input"
                  onChange={handleSeleccionarImagen}
                />
                {formImagenPreview && (
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "6px" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={formImagenPreview}
                      alt="Vista previa"
                      style={{
                        width: "84px",
                        height: "84px",
                        objectFit: "cover",
                        borderRadius: "10px",
                        border: "1.5px solid #cbd5e1",
                      }}
                    />
                    <button
                      type="button"
                      className="mat-btn-danger"
                      onClick={() => {
                        setFormImagenFile(null);
                        setFormImagenPreview(null);
                        setEliminarImagenExistente(true);
                      }}
                    >
                      Quitar foto
                    </button>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "6px" }}>
                <button
                  type="button"
                  className="mat-btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancelar
                </button>
                <button type="submit" className="mat-btn-green" disabled={guardandoMat}>
                  {guardandoMat ? "Guardando..." : editando ? "Guardar cambios" : "Crear material"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
