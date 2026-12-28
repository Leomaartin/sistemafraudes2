import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromRequest } from "@/lib/auth";
import path from "path";
import { writeFile, mkdir } from "fs/promises";

export const dynamic = "force-dynamic";

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function esAdmin(session: any): boolean {
  return !!session && (!!session.esAdmin || session.role === "administrador");
}

async function guardarImagenMaterial(archivo: File): Promise<string> {
  if (archivo.size > MAX_FILE_SIZE) {
    throw new Error("La imagen excede el límite de 10 MB.");
  }
  const ext = path.extname(archivo.name || "").toLowerCase() || ".jpg";
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error("Formato no permitido. Solo JPG, PNG o WEBP.");
  }
  const nombreArchivo = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  const dirDestino = path.join(process.cwd(), "public", "img", "materiales");
  await mkdir(dirDestino, { recursive: true });
  const bytes = await archivo.arrayBuffer();
  await writeFile(path.join(dirDestino, nombreArchivo), Buffer.from(bytes));
  return `/img/materiales/${nombreArchivo}`;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
    if (!esAdmin(session)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }

    const search = req.nextUrl.searchParams.get("search")?.trim() || "";

    const materiales = await prisma.material.findMany({
      where: search
        ? {
            OR: [
              { nombre: { contains: search, mode: "insensitive" } },
              { descripcion: { contains: search, mode: "insensitive" } },
              { motivo: { contains: search, mode: "insensitive" } },
            ],
          }
        : undefined,
      orderBy: { id: "desc" },
      include: {
        _count: {
          select: { movimientos: true },
        },
      },
    });

    return NextResponse.json(materiales);
  } catch (error) {
    console.error("Error al listar materiales:", error);
    return NextResponse.json({ error: "Error al obtener materiales." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
    if (!esAdmin(session)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }

    const contentType = req.headers.get("content-type") || "";
    let nombre = "";
    let cantidad = 0;
    let unidad = "u.";
    let descripcion: string | null = null;
    let motivo: string | null = null;
    let imagenUrl: string | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      nombre = String(formData.get("nombre") || "").trim();
      cantidad = Number(formData.get("cantidad") || 0);
      unidad = String(formData.get("unidad") || "u.").trim() || "u.";
      const descRaw = String(formData.get("descripcion") || "").trim();
      descripcion = descRaw || null;
      const motivoRaw = String(formData.get("motivo") || "").trim();
      motivo = motivoRaw || null;

      const archivo = formData.get("imagen");
      if (archivo instanceof File && archivo.size > 0) {
        imagenUrl = await guardarImagenMaterial(archivo);
      } else if (typeof formData.get("imagenUrl") === "string") {
        const urlStr = String(formData.get("imagenUrl")).trim();
        imagenUrl = urlStr || null;
      }
    } else {
      const body = await req.json();
      nombre = String(body.nombre || "").trim();
      cantidad = Number(body.cantidad || 0);
      unidad = String(body.unidad || "u.").trim() || "u.";
      descripcion = body.descripcion ? String(body.descripcion).trim() : null;
      motivo = body.motivo ? String(body.motivo).trim() : null;
      imagenUrl = body.imagen ? String(body.imagen).trim() : null;
    }

    if (!nombre) {
      return NextResponse.json({ error: "El nombre del material es obligatorio." }, { status: 400 });
    }
    if (isNaN(cantidad) || cantidad < 0) {
      return NextResponse.json({ error: "La cantidad debe ser un número mayor o igual a 0." }, { status: 400 });
    }

    const creado = await prisma.material.create({
      data: {
        nombre,
        cantidad,
        unidad,
        descripcion,
        motivo,
        imagen: imagenUrl,
      },
      include: {
        _count: { select: { movimientos: true } },
      },
    });

    return NextResponse.json(creado, { status: 201 });
  } catch (error: any) {
    console.error("Error al crear material:", error);
    return NextResponse.json(
      { error: error?.message || "Error al crear el material." },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
    if (!esAdmin(session)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }

    const contentType = req.headers.get("content-type") || "";
    let id = 0;
    const dataToUpdate: any = {};

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      id = Number(formData.get("id"));
      const nombre = String(formData.get("nombre") || "").trim();
      if (nombre) dataToUpdate.nombre = nombre;

      if (formData.has("cantidad")) {
        const cant = Number(formData.get("cantidad"));
        if (isNaN(cant) || cant < 0) {
          return NextResponse.json({ error: "Cantidad inválida." }, { status: 400 });
        }
        dataToUpdate.cantidad = cant;
      }
      if (formData.has("unidad")) {
        dataToUpdate.unidad = String(formData.get("unidad") || "u.").trim() || "u.";
      }
      if (formData.has("descripcion")) {
        const d = String(formData.get("descripcion") || "").trim();
        dataToUpdate.descripcion = d || null;
      }
      if (formData.has("motivo")) {
        const m = String(formData.get("motivo") || "").trim();
        dataToUpdate.motivo = m || null;
      }

      const archivo = formData.get("imagen");
      if (archivo instanceof File && archivo.size > 0) {
        dataToUpdate.imagen = await guardarImagenMaterial(archivo);
      } else if (formData.get("eliminarImagen") === "true") {
        dataToUpdate.imagen = null;
      }
    } else {
      const body = await req.json();
      id = Number(body.id);
      if (body.nombre !== undefined) {
        const nombre = String(body.nombre).trim();
        if (!nombre) {
          return NextResponse.json({ error: "El nombre no puede estar vacío." }, { status: 400 });
        }
        dataToUpdate.nombre = nombre;
      }
      if (body.cantidad !== undefined) {
        const cant = Number(body.cantidad);
        if (isNaN(cant) || cant < 0) {
          return NextResponse.json({ error: "Cantidad inválida." }, { status: 400 });
        }
        dataToUpdate.cantidad = cant;
      }
      if (body.unidad !== undefined) {
        dataToUpdate.unidad = String(body.unidad || "u.").trim() || "u.";
      }
      if (body.descripcion !== undefined) {
        dataToUpdate.descripcion = body.descripcion ? String(body.descripcion).trim() : null;
      }
      if (body.motivo !== undefined) {
        dataToUpdate.motivo = body.motivo ? String(body.motivo).trim() : null;
      }
      if (body.imagen !== undefined) {
        dataToUpdate.imagen = body.imagen ? String(body.imagen).trim() : null;
      }
    }

    if (!id || isNaN(id)) {
      return NextResponse.json({ error: "ID de material inválido." }, { status: 400 });
    }

    const actualizado = await prisma.material.update({
      where: { id },
      data: dataToUpdate,
      include: {
        _count: { select: { movimientos: true } },
      },
    });

    return NextResponse.json(actualizado);
  } catch (error: any) {
    console.error("Error al actualizar material:", error);
    return NextResponse.json(
      { error: error?.message || "Error al actualizar el material." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
    if (!esAdmin(session)) {
      return NextResponse.json({ error: "Acceso denegado." }, { status: 403 });
    }

    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!id || isNaN(id)) {
      return NextResponse.json({ error: "ID de material inválido." }, { status: 400 });
    }

    await prisma.material.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error al eliminar material:", error);
    return NextResponse.json(
      { error: error?.message || "Error al eliminar el material." },
      { status: 500 }
    );
  }
}
