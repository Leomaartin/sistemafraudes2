import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromRequest } from "@/lib/auth";
import { parsearCoordenadas } from "@/lib/coordenadasUtils";

async function verificarAccesoUsuario(session: any, usuarioId: number): Promise<boolean> {
  if (session.esAdmin || session.role === "administrador") {
    return true;
  }
  if (session.role === "cuadrilla" && session.cuadrillaId) {
    const asignado = await prisma.usuario.findFirst({
      where: {
        id: usuarioId,
        OR: [
          { cuadrillas: { some: { id: session.cuadrillaId } } },
          { listadoItems: { some: { listado: { idCuadrilla: session.cuadrillaId } } } },
        ],
      },
      select: { id: true },
    });
    return !!asignado;
  }
  return false;
}

async function intentarResolverUrlCorta(url: string): Promise<string> {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (!host.includes("goo.gl") && !host.includes("google.com")) {
      return url;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
      });
      return res.url || url;
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    return url;
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const usuarioId = Number(body.usuarioId ?? body.id);
    if (!usuarioId || isNaN(usuarioId)) {
      return NextResponse.json({ error: "ID de usuario inválido." }, { status: 400 });
    }

    const tienePermiso = await verificarAccesoUsuario(session, usuarioId);
    if (!tienePermiso) {
      return NextResponse.json(
        { error: "No tienes permiso para modificar la ubicación de este usuario." },
        { status: 403 }
      );
    }

    let latitud: number | null =
      body.latitud !== undefined && body.latitud !== null && body.latitud !== ""
        ? Number(body.latitud)
        : null;
    let longitud: number | null =
      body.longitud !== undefined && body.longitud !== null && body.longitud !== ""
        ? Number(body.longitud)
        : null;
    let maps: string | null =
      typeof body.maps === "string" && body.maps.trim().length > 0
        ? body.maps.trim()
        : null;

    const coordsValidas =
      latitud !== null &&
      longitud !== null &&
      !isNaN(latitud) &&
      !isNaN(longitud) &&
      latitud >= -90 &&
      latitud <= 90 &&
      longitud >= -180 &&
      longitud <= 180;

    if (coordsValidas) {
      latitud = Number(latitud!.toFixed(6));
      longitud = Number(longitud!.toFixed(6));
      if (!maps) {
        maps = `https://www.google.com/maps?q=${latitud},${longitud}`;
      }
    } else if (maps) {
      let parsed = parsearCoordenadas(maps);

      // Si es enlace corto de Google Maps (ej: maps.app.goo.gl/...), intentar resolver redirección
      if (!parsed && /^https?:\/\//i.test(maps)) {
        const resolvedUrl = await intentarResolverUrlCorta(maps);
        parsed = parsearCoordenadas(resolvedUrl);
      }

      if (parsed) {
        latitud = parsed.lat;
        longitud = parsed.lng;
        if (!/^https?:\/\//i.test(maps)) {
          maps = `https://www.google.com/maps?q=${latitud},${longitud}`;
        }
      } else if (/^https?:\/\//i.test(maps)) {
        // Es un enlace válido aunque no tenga coordenadas explícitas
        latitud = null;
        longitud = null;
      } else {
        return NextResponse.json(
          {
            error:
              "No se reconoció el enlace ni las coordenadas. Pegá un link de Google Maps o usá el botón de ubicación actual.",
          },
          { status: 400 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "Ingresá un enlace de Google Maps o usá tu ubicación actual." },
        { status: 400 }
      );
    }

    const updated = await prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        maps,
        ...(latitud !== null && longitud !== null ? { latitud, longitud } : {}),
      },
      select: {
        id: true,
        latitud: true,
        longitud: true,
        maps: true,
      },
    });

    return NextResponse.json({
      success: true,
      usuario: updated,
    });
  } catch (error: any) {
    console.error("Error al actualizar ubicación:", error);
    return NextResponse.json(
      { error: error?.message || "Error al guardar la ubicación en el servidor." },
      { status: 500 }
    );
  }
}
