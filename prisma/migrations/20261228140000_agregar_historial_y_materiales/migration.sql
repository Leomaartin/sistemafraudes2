-- CreateTable (idempotente para no fallar si HistorialEstado ya existe)
CREATE TABLE IF NOT EXISTS "HistorialEstado" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "idEstadoAnterior" INTEGER,
    "idEstadoNuevo" INTEGER,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistorialEstado_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Material" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "cantidad" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unidad" TEXT NOT NULL DEFAULT 'u.',
    "descripcion" TEXT,
    "imagen" TEXT,
    "motivo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "MaterialUsuario" (
    "id" SERIAL NOT NULL,
    "materialId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "cantidad" DOUBLE PRECISION NOT NULL,
    "motivo" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaterialUsuario_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey (idempotente)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'HistorialEstado_usuarioId_fkey') THEN
        ALTER TABLE "HistorialEstado" ADD CONSTRAINT "HistorialEstado_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'HistorialEstado_idEstadoAnterior_fkey') THEN
        ALTER TABLE "HistorialEstado" ADD CONSTRAINT "HistorialEstado_idEstadoAnterior_fkey" FOREIGN KEY ("idEstadoAnterior") REFERENCES "Estado"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'HistorialEstado_idEstadoNuevo_fkey') THEN
        ALTER TABLE "HistorialEstado" ADD CONSTRAINT "HistorialEstado_idEstadoNuevo_fkey" FOREIGN KEY ("idEstadoNuevo") REFERENCES "Estado"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MaterialUsuario_materialId_fkey') THEN
        ALTER TABLE "MaterialUsuario" ADD CONSTRAINT "MaterialUsuario_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MaterialUsuario_usuarioId_fkey') THEN
        ALTER TABLE "MaterialUsuario" ADD CONSTRAINT "MaterialUsuario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
