-- ====================================================================
-- Ejecutar DESPUÉS de DatabaseFinalDesign.sql, en una BD recién creada.
-- Registra las 20 migraciones históricas como ya aplicadas, porque el
-- diseño final ya contiene su resultado. Sin esto, `npm run migration:run`
-- intentaría ejecutarlas sobre el diseño y fallaría (0004, 0009 y 0010 no
-- son idempotentes).
-- Tabla con el formato exacto que usa TypeORM.
-- ====================================================================
BEGIN;
CREATE TABLE IF NOT EXISTS "migrations" (
    "id" SERIAL NOT NULL,
    "timestamp" bigint NOT NULL,
    "name" character varying NOT NULL,
    CONSTRAINT "PK_8c82d7f526340ab734260ea46be" PRIMARY KEY ("id")
);
INSERT INTO "migrations" ("timestamp", "name")
SELECT v.ts, v.name
FROM (VALUES
    (1795392000000, 'M03EntrevistasYPoblaciones1795392000000'),
    (1795392000001, 'CompatUsuariosTimestamps1795392000001'),
    (1795392000002, 'AlinearEsquemaConEntidades1795392000002'),
    (1795392000003, 'ModuloAsistenciaPasajes1795392000003'),
    (1795392000004, 'EnvioYValidacionDocumental1795392000004'),
    (1795392000005, 'NotificacionesDocumentales1795392000005'),
    (1795392000006, 'CertificadosFundacion1795392000006'),
    (1795392000007, 'Modulo02DocumentoHabilidadesGestion1795392000007'),
    (1795392000008, 'Modulo05InstitucionesGestionYMotivoOtro1795392000008'),
    (1795392000009, 'Modulo01GestionesYConvocatoria1795392000009'),
    (1795392000010, 'M03EstadosCitaNoAsistio1795392000010'),
    (1795392000011, 'Modulo01UbicacionYPasswordInicial1795392000011'),
    (1795392000012, 'Modulo02UnidadTrabajo1795392000012'),
    (1795392000013, 'Modulo05HorariosYModalidadAsistencia1795392000013'),
    (1795392000014, 'M03EntrevistaSinCatoliderYPsicologia1795392000014'),
    (1795392000014, 'Modulo07CierreSemestral1795392000014'),
    (1795392000015, 'CredencialesEnviadasUsuario1795392000015'),
    (1795392000016, 'CargoUsuario1795392000016'),
    (1795392000017, 'PostulacionesPremio1795392000017'),
    (1795392000018, 'ParametrosYCalificacionInstitucion1795392000018')
) AS v(ts, name)
WHERE NOT EXISTS (SELECT 1 FROM "migrations" m WHERE m.name = v.name)
ORDER BY v.ts, v.name;
COMMIT;
