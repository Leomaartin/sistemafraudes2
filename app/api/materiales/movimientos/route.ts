import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionFromRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

function esAdmin(session: any): boolean {
  return !!session && (!!session.esAdmin || session.role === "administrador");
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

    const mesParam = req.nextUrl.searchParams.get("mes")?.trim(); // formato YYYY-MM
    let whereFecha: any = undefined;
    if (mesParam && /^\d{4}-\d{2}$/.test(mesParam)) {
      const [anioStr, mesStr] = mesParam.split("-");
      const anio = Number(anioStr);
      const mes = Number(mesStr);
      const inicio = new Date(anio, mes - 1, 1, 0, 0, 0, 0);
      const fin = new Date(anio, mes, 1, 0, 0, 0, 0);
      whereFecha = { fecha: { gte: inicio, lt: fin } };
    }

    const movimientos = await prisma.materialUsuario.findMany({
      where: whereFecha,
      orderBy: { fecha: "desc" },
      take: whereFecha ? undefined : 500,
      include: {
        material: {
          select: {
            id: true,
            nombre: true,
            unidad: true,
            imagen: true,
          },
        },
        usuario: {
          select: {
            id: true,
            nroUsuario: true,
            nombre: true,
            domicilio: true,
          },
        },
      },
    });

    return NextResponse.json(movimientos);
  } catch (error) {
    console.error("Error al obtener movimientos de materiales:", error);
    return NextResponse.json({ error: "Error al obtener movimientos." }, { status: 500 });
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

    const body = await req.json();
    const materialId = Number(body.materialId);
    const usuarioId = Number(body.usuarioId);
    const cantidad = Number(body.cantidad);
    const motivo = String(body.motivo || "").trim();

    if (!materialId || isNaN(materialId)) {
      return NextResponse.json({ error: "Seleccioná un material válido." }, { status: 400 });
    }
    if (!usuarioId || isNaN(usuarioId)) {
      return NextResponse.json({ error: "Seleccioná un usuario válido." }, { status: 400 });
    }
    if (isNaN(cantidad) || cantidad <= 0) {
      return NextResponse.json({ error: "La cantidad utilizada debe ser mayor a 0." }, { status: 400 });
    }
    if (!motivo) {
      return NextResponse.json({ error: "Ingresá el motivo del uso del material." }, { status: 400 });
    }

    const resultado = await prisma.$transaction(async (tx) => {
      const material = await tx.material.findUnique({ where: { id: materialId } });
      if (!material) {
        throw new Error("El material seleccionado no existe.");
      }
      if (material.cantidad < cantidad) {
        throw new Error(
          `Stock insuficiente de "${material.nombre}". Disponible: ${material.cantidad} ${material.unidad}.`
        );
      }

      const nuevoStock = Number((material.cantidad - cantidad).toFixed(3));

      const materialActualizado = await tx.material.update({
        where: { id: materialId },
        data: { cantidad: nuevoStock },
      });

      const movimiento = await tx.materialUsuario.create({
        data: {
          materialId,
          usuarioId,
          cantidad,
          motivo,
          fecha: new Date(),
        },
        include: {
          material: {
            select: {
              id: true,
              nombre: true,
              unidad: true,
              imagen: true,
            },
          },
          usuario: {
            select: {
              id: true,
              nroUsuario: true,
              nombre: true,
              domicilio: true,
            },
          },
        },
      });

      return { movimiento, materialActualizado };
    });

    return NextResponse.json(resultado, { status: 201 });
  } catch (error: any) {
    console.error("Error al registrar consumo de material:", error);
    const status = error?.message?.includes("Stock insuficiente") ? 400 : 500;
    return NextResponse.json(
      { error: error?.message || "Error al registrar el consumo." },
      { status }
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
      return NextResponse.json({ error: "ID de movimiento inválido." }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      const mov = await tx.materialUsuario.findUnique({ where: { id } });
      if (!mov) {
        throw new Error("Movimiento no encontrado.");
      }
      // Devolver la cantidad al stock al anular el movimiento
      await tx.material.update({
        where: { id: mov.materialId },
        data: {
          cantidad: { increment: mov.cantidad },
        },
      });
      await tx.materialUsuario.delete({ where: { id } });
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error al anular movimiento:", error);
    return NextResponse.json(
      { error: error?.message || "Error al anular el movimiento." },
      { status: 500 }
    );
  }
}
