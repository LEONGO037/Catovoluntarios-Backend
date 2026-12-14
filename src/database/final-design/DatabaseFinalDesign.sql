-- ====================================================================
-- CATOVOLUNTARIOS — DISEÑO FINAL DE BASE DE DATOS (DatabaseFinalDesign)
-- Solo estructura: sin datos semilla.
-- Fuente de verdad: las entidades TypeORM + tablas que el código usa por SQL directo.
-- Ver README.md en esta carpeta para el origen de cada parte.
-- PostgreSQL 14+ (probado en Supabase, PostgreSQL 17).
-- ====================================================================
BEGIN;

-- ====================================================================
-- PARTE A. TABLAS GESTIONADAS POR ENTIDADES TYPEORM (22 tablas)
-- Generado con `migration:generate` sobre una BD vacía: coincide 1:1 con
-- src/modules/**/entities/*.entity.ts (nombres de enums, FKs e índices de TypeORM).
-- ====================================================================
CREATE TABLE "notificaciones_sistema" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "titulo" character varying(150) NOT NULL, "mensaje" text NOT NULL, "tipo" character varying(50) NOT NULL DEFAULT 'INFO', "semestre" character varying(20), "leida" boolean NOT NULL DEFAULT false, "enlace_destino" character varying(255), "fecha_creacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_e3433c1ab70361858127550be3c" PRIMARY KEY ("id"));
CREATE INDEX "idx_notificaciones_usuario_gestion" ON "notificaciones_sistema"  ("user_id", "semestre", "id") ;
CREATE TABLE "instituciones" ("id" SERIAL NOT NULL, "nombre" character varying(200) NOT NULL, "direccion_exacta" character varying(255) NOT NULL DEFAULT '', "macrodistrito_zona" character varying(100), "nombre_supervisor_centro" character varying(150), "telefono_contacto" character varying(30), "correo" character varying(150), "fecha_inicio_convenio" date, "fecha_fin_convenio" date, "activo" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4be89b4d1536e4588a73f2247d8" PRIMARY KEY ("id"));
CREATE TYPE "public"."modalidad_asistencia_enum" AS ENUM('DIGITAL', 'MANUAL');
CREATE TABLE "proyectos_receptores" ("id" SERIAL NOT NULL, "id_institucion" integer, "semestre" character varying(20) NOT NULL, "nombre_proyecto" character varying(200) NOT NULL, "direccion_exacta" character varying(255) NOT NULL DEFAULT '', "macrodistrito_zona" character varying(100), "usuario_supervisor_id" integer, "supervisor_nombre" character varying(150), "supervisor_telefono" character varying(30), "correo" character varying(150), "fecha_inicio_convenio" date, "fecha_fin_convenio" date, "poblacion_objetivo" text, "actividades_semestre_actual" text, "monto_pasaje_por_dia" numeric(10,2) NOT NULL DEFAULT '10', "cupo_maximo" integer NOT NULL DEFAULT '15', "cupo_ocupado" integer NOT NULL DEFAULT '0', "catolider_titular_id" integer, "catolider_aprendiz_id" integer, "horarios_disponibles" jsonb NOT NULL DEFAULT '[]', "modalidad_asistencia" "public"."modalidad_asistencia_enum" NOT NULL DEFAULT 'DIGITAL', "activo" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1ff97517fa9a313677857c5d0f7" PRIMARY KEY ("id"));
CREATE TABLE "actividades_emergentes" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "nombre" character varying(200) NOT NULL, "descripcion" text, "lugar" character varying(200), "fecha" date NOT NULL, "hora_inicio" TIME NOT NULL, "hora_fin" TIME NOT NULL, "horas_otorgadas" numeric(5,2) NOT NULL, "genera_pasaje" boolean NOT NULL DEFAULT false, "cupo_maximo" integer, "semestre" character varying(20) NOT NULL, "activa" boolean NOT NULL DEFAULT true, "creado_por" integer, CONSTRAINT "PK_a6057ca63b35d60a53665316ea3" PRIMARY KEY ("id"));
CREATE TYPE "public"."estado_asistencia_enum" AS ENUM('REGISTRADO', 'APROBADO_CATOLIDER', 'OBSERVADO_CATOLIDER', 'CONCILIADO_PASTORAL');
CREATE TABLE "registros_asistencia" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_asignacion" integer NOT NULL, "fecha" date NOT NULL, "hora_ingreso" TIME NOT NULL, "hora_salida" TIME NOT NULL, "horas_calculadas" numeric(5,2) NOT NULL DEFAULT '4', "tareas_realizadas" text, "estado_aprobacion" "public"."estado_asistencia_enum" NOT NULL DEFAULT 'REGISTRADO', "tipo_actividad" character varying(20) NOT NULL DEFAULT 'PRESENCIAL', "genera_pasaje" boolean NOT NULL DEFAULT true, "id_actividad_emergente" integer, "conciliado_en_planilla" boolean NOT NULL DEFAULT false, "registrado_por_id" integer, "aprobado_por_catolider_id" integer, "fecha_aprobacion" TIMESTAMP WITH TIME ZONE, "observaciones_aprobacion" text, CONSTRAINT "PK_36b13209a79c9e8898f70bcd5e6" PRIMARY KEY ("id"));
CREATE TABLE "reportes_semaforo" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_asignacion" integer NOT NULL, "mes" character varying(50) NOT NULL, "anio" integer NOT NULL DEFAULT '2026', "color_semaforo" character varying(20) NOT NULL, "observaciones_desempeno" text, "notificar_abandono" boolean NOT NULL DEFAULT false, "catolider_evaluador_id" integer, CONSTRAINT "PK_732f50db4106245084fa85e058c" PRIMARY KEY ("id"));
CREATE TYPE "public"."condicion_voluntario_enum" AS ENUM('NUEVO', 'ANTIGUO');
CREATE TYPE "public"."asignaciones_ubicacion_estado_enum" AS ENUM('Activo', 'Reasignado', 'Retirado', 'Abandono');
CREATE TABLE "asignaciones_ubicacion" ("id" SERIAL NOT NULL, "id_usuario" integer NOT NULL, "id_proyecto" integer NOT NULL, "semestre" character varying(20) NOT NULL, "condicion" "public"."condicion_voluntario_enum" NOT NULL DEFAULT 'NUEVO', "horario_comprometido" character varying(150) NOT NULL DEFAULT 'Tarde (14:00 - 18:00)', "poliza_validada" boolean NOT NULL DEFAULT false, "induccion_completada" boolean NOT NULL DEFAULT false, "habilitado_campo" boolean NOT NULL DEFAULT false, "estado" "public"."asignaciones_ubicacion_estado_enum" NOT NULL DEFAULT 'Activo', "activo" boolean NOT NULL DEFAULT true, "motivo_baja" text, "observaciones_baja" text, "fecha_baja" TIMESTAMP WITH TIME ZONE, "baja_registrada_por_id" integer, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_e22989f3141fad5aa7ab9d47ec7" PRIMARY KEY ("id"));
CREATE TYPE "public"."usuarios_rol_enum" AS ENUM('ADMIN_PASTORAL', 'CATOLIDER', 'VOLUNTARIO', 'POSTULANTE', 'INTERESADO', 'DOCENTE_SUPERVISOR', 'SUPERVISOR_CENTRO', 'ENCARGADO_RECEPTOR');
CREATE TABLE "usuarios" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "tipo_documento" character varying(20) NOT NULL DEFAULT 'CI', "ci" character varying(30) NOT NULL, "ci_complemento" character varying(10), "ci_expedido" character varying(10), "email" character varying(150) NOT NULL, "password_hash" character varying(255) NOT NULL, "nombres" character varying(100) NOT NULL, "primer_apellido" character varying(100) NOT NULL, "segundo_apellido" character varying(100), "rol" "public"."usuarios_rol_enum" NOT NULL DEFAULT 'POSTULANTE', "telefono" character varying(20), "carrera" character varying(150), "cargo" character varying(100), "semestre_ingreso" character varying(20), "activo" boolean NOT NULL DEFAULT true, "debe_cambiar_password" boolean NOT NULL DEFAULT false, "credenciales_enviadas_en" TIMESTAMP WITH TIME ZONE, "es_catolider_vigente" boolean NOT NULL DEFAULT false, "semestre_liderazgo" character varying(20), "modalidad_liderazgo" character varying(100), "proyecto_receptor_asignado_id" integer, CONSTRAINT "UQ_fd8b5c84c2f705da1269282078c" UNIQUE ("ci"), CONSTRAINT "UQ_446adfc18b35418aac32ae0b7b5" UNIQUE ("email"), CONSTRAINT "PK_d7281c63c176e152e4c531594a8" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "IDX_fd8b5c84c2f705da1269282078" ON "usuarios"  ("ci") ;
CREATE UNIQUE INDEX "IDX_446adfc18b35418aac32ae0b7b" ON "usuarios"  ("email") ;
CREATE TYPE "public"."postulaciones_tipo_relacion_ucb_enum" AS ENUM('Estudiante Regular', 'Titulado/Alumni', 'Docente', 'Administrativo', 'Familiar de personal UCB', 'Externo autorizado');
CREATE TYPE "public"."postulaciones_estado_postulacion_enum" AS ENUM('PENDIENTE', 'APTO_ENTREVISTA', 'OBSERVADO_SOBRECARGA', 'DESCARTADO');
CREATE TABLE "postulaciones" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "codigo_postulacion" character varying(50) NOT NULL, "user_id" integer, "tipo_relacion_ucb" "public"."postulaciones_tipo_relacion_ucb_enum" NOT NULL DEFAULT 'Estudiante Regular', "nombres" character varying(100), "primer_apellido" character varying(100), "segundo_apellido" character varying(100), "tipo_documento" character varying(20) NOT NULL DEFAULT 'CI', "ci" character varying(30), "complemento" character varying(10), "expedido" character varying(10) NOT NULL DEFAULT 'LP', "fecha_nacimiento" date NOT NULL, "edad_calculada" integer NOT NULL DEFAULT '18', "celular" character varying(20), "correo_electronico" character varying(150), "carrera" character varying(150) DEFAULT 'N/A', "unidad_trabajo" character varying(150), "zona_residencia" character varying(200) NOT NULL DEFAULT 'Central', "numero_materias" integer NOT NULL DEFAULT '0', "tiene_materias_pesadas" boolean NOT NULL DEFAULT false, "detalle_materias_pesadas" text, "actividades_extracurriculares" integer NOT NULL DEFAULT '0', "detalle_actividades" text, "experiencia_voluntariado_previa" boolean NOT NULL DEFAULT false, "detalle_experiencia" text, "habilidades_destacadas" jsonb DEFAULT '[]', "habilidades_otras" text, "conocimiento_computacion" boolean NOT NULL DEFAULT false, "tres_palabras_personalidad" jsonb DEFAULT '[]', "alergias_condiciones_medicas" text, "poblaciones_interes" jsonb DEFAULT '[]', "requiere_autorizacion_padres" boolean NOT NULL DEFAULT false, "autorizacion_padres_confirmada" boolean NOT NULL DEFAULT false, "compromiso_aceptado" boolean NOT NULL DEFAULT true, "estado_postulacion" "public"."postulaciones_estado_postulacion_enum" NOT NULL DEFAULT 'PENDIENTE', "observaciones_postulacion" text, "semestre" character varying(20) NOT NULL, CONSTRAINT "PK_9ba0a5bde35fc08e51d5a015a9a" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "IDX_deda8a8b82938eefae18e8af04" ON "postulaciones"  ("codigo_postulacion") ;
CREATE INDEX "IDX_6a65e53a2221c327596abc5079" ON "postulaciones"  ("tipo_documento") ;
CREATE INDEX "IDX_0a2753f468f39d5fba2a1f3a52" ON "postulaciones"  ("ci") ;
CREATE TABLE "certificados_fundacion" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_proyecto" integer NOT NULL, "id_usuario" integer NOT NULL, "semestre" character varying(20) NOT NULL, "url_pdf" character varying(1000) NOT NULL, "nombre_archivo" character varying(255) NOT NULL, "subido_por" integer, "observaciones" text, "calificacion_institucion" smallint, CONSTRAINT "PK_62801b8e98b9a50878882df622a" PRIMARY KEY ("id"));
CREATE TABLE "evaluaciones_proyectos_receptores" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "proyecto_id" integer NOT NULL, "semestre" character varying(20) NOT NULL, "voluntarios_recibidos" integer NOT NULL DEFAULT '0', "voluntarios_culminados" integer NOT NULL DEFAULT '0', "calificacion_grupo" integer, "calificacion_catolider" integer, "solicita_continuidad_convenio" boolean NOT NULL DEFAULT true, "cupos_solicitados_proximo_semestre" integer NOT NULL DEFAULT '20', "bloque4_observaciones_sugerencias_libres" text NOT NULL, "nombre_responsable_llenado" character varying(150) NOT NULL, "cargo_responsable" character varying(100), "documento_respaldo_url" character varying(1000), "fecha_evaluacion" date NOT NULL DEFAULT ('now'::text)::date, CONSTRAINT "PK_b8501fc08e37f70cf5658abcaea" PRIMARY KEY ("id"));
CREATE TABLE "postulaciones_premio" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_usuario" integer NOT NULL, "proyecto_id" integer NOT NULL, "semestre" character varying(20) NOT NULL, "postulado_por_id" integer NOT NULL, "estado" character varying(20) NOT NULL DEFAULT 'POSTULADO', "observacion" text, CONSTRAINT "UQ_781efc2ecca50b0001634f00cc0" UNIQUE ("id_usuario", "semestre"), CONSTRAINT "PK_49bb3acddf305dce7498fe6cfba" PRIMARY KEY ("id"));
CREATE TABLE "premios_historicos" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_usuario" integer NOT NULL, "semestre" character varying(20) NOT NULL, "proyecto_id" integer, "nombre_premio" character varying(150) NOT NULL, "categoria" character varying(100), "descripcion" text NOT NULL, CONSTRAINT "PK_62cdaad6d08171697f808bcf36e" PRIMARY KEY ("id"));
CREATE TABLE "solicitudes_certificados" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "usuario_id" integer NOT NULL, "semestre" character varying(20) NOT NULL, "proyecto_id" integer NOT NULL, "estado" character varying(12) NOT NULL DEFAULT 'SOLICITADO', "certificado_pdf_url" character varying(1000), "fecha_solicitud" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "fecha_emision" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_9f89fa810325631ee41b421083c" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "uq_solicitud_certificado" ON "solicitudes_certificados"  ("usuario_id", "semestre", "proyecto_id") ;
CREATE TYPE "public"."motivo_traslado_enum" AS ENUM('CRUCE_MATERIAS_UNIVERSITARIAS', 'DIFICULTAD_TRANSPORTE_DISTANCIA', 'SOLICITUD_SUPERVISOR_CENTRO', 'INCOMPATIBILIDAD_PERFIL', 'OTRO_JUSTIFICADO', 'Otro');
CREATE TABLE "historial_reasignaciones" ("id_historial" SERIAL NOT NULL, "id_asignacion" integer NOT NULL, "id_usuario" integer NOT NULL, "id_proyecto_origen" integer NOT NULL, "id_proyecto_destino" integer NOT NULL, "semestre" character varying(20) NOT NULL, "motivo_traslado" "public"."motivo_traslado_enum" NOT NULL, "motivo_otro_detalle" text, "fecha_efectiva" TIMESTAMP WITH TIME ZONE NOT NULL, "observaciones" text, "registrado_por_id" integer, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_f982a2796be2793418bee9a1f1b" PRIMARY KEY ("id_historial"));
CREATE TYPE "public"."notificaciones_movimiento_tipo_notificacion_enum" AS ENUM('ALTA_UBICACION', 'BAJA_UBICACION', 'BAJA_CATOLIDER', 'ALTA_CATOLIDER', 'REASIGNACION_VOLUNTARIO');
CREATE TABLE "notificaciones_movimiento" ("id_notificacion" SERIAL NOT NULL, "id_usuario_destinatario" integer NOT NULL, "rol_destinatario" character varying(50) NOT NULL, "tipo_notificacion" "public"."notificaciones_movimiento_tipo_notificacion_enum" NOT NULL, "id_asignacion" integer, "id_proyecto" integer, "semestre" character varying(20) NOT NULL, "motivo_traslado" character varying(100), "motivo_otro_detalle" text, "titulo" character varying(200) NOT NULL, "mensaje" text NOT NULL, "leido" boolean NOT NULL DEFAULT false, "fecha_envio" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_32dbcbbd94b19d0a5cf755d57bf" PRIMARY KEY ("id_notificacion"));
CREATE TABLE "conciliaciones_mensuales_supervisor" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "proyecto_id" integer NOT NULL, "semestre" character varying(20) NOT NULL, "mes" integer NOT NULL, "anio" integer NOT NULL, "reporte_firmas_supervisor_url" character varying(1000), "total_voluntarios_reportados" integer NOT NULL DEFAULT '0', "total_dias_asistidos" integer NOT NULL DEFAULT '0', "monto_total_pasajes" numeric(10,2) NOT NULL DEFAULT '0', "observaciones" text, "conciliado_por" integer, "fecha_conciliacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_cad3928d3ba21f31a5a0a313947" PRIMARY KEY ("id"));
CREATE TYPE "public"."estado_pago_pasajes_enum" AS ENUM('PENDIENTE_FIRMA', 'FIRMADO_RECIBI_CONFORME', 'DESEMBOLSADO');
CREATE TABLE "liquidaciones_pasajes" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id_asignacion" integer NOT NULL, "id_conciliacion" integer, "mes" integer NOT NULL, "anio" integer NOT NULL, "dias_presenciales_asistidos" integer NOT NULL DEFAULT '0', "horas_presenciales" numeric(6,2) NOT NULL DEFAULT '0', "tarifa_diaria_aplicada" numeric(10,2) NOT NULL, "monto_total_reponer" numeric(10,2) NOT NULL, "estado_pago" "public"."estado_pago_pasajes_enum" NOT NULL DEFAULT 'PENDIENTE_FIRMA', "fecha_pago" date, "recibi_conforme_firmado_url" character varying(1000), CONSTRAINT "PK_2bda93bbce77e27a9d9646c75e0" PRIMARY KEY ("id"));
CREATE TABLE "sesiones_induccion" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "semestre" character varying(20) NOT NULL, "titulo" character varying(150) NOT NULL, "fecha_hora" TIMESTAMP WITH TIME ZONE NOT NULL, "modalidad" character varying(50) NOT NULL DEFAULT 'PRESENCIAL', "lugar_enlace" text, "facilitador" character varying(150), "proyecto_id" integer, CONSTRAINT "PK_b17b354def6734ba9848887bda2" PRIMARY KEY ("id"));
CREATE TYPE "public"."asistencias_induccion_estado_induccion_enum" AS ENUM('COMPLETADA', 'EN_PROCESO', 'PENDIENTE', 'REPROGRAMAR');
CREATE TABLE "asistencias_induccion" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "sesion_induccion_id" integer NOT NULL, "user_id" integer NOT NULL, "asistio" boolean NOT NULL DEFAULT false, "fecha_charla" date, "recorrido_sitio" character varying(100), "estado_induccion" "public"."asistencias_induccion_estado_induccion_enum" NOT NULL DEFAULT 'PENDIENTE', "observaciones" text, CONSTRAINT "PK_3c9ca6e4d1ecc2796c93acf67e8" PRIMARY KEY ("id"));
CREATE TYPE "public"."documentos_voluntario_tipo_documento_enum" AS ENUM('POLIZA_ACCIDENTES_APC7083', 'COMPROMISO_VOLUNTARIADO', 'CI_ANVERSO_REVERSO', 'CARTA_AUTORIZACION_PADRES_MENOR', 'CI_PADRE_TUTOR_MENOR', 'OTRO_RESPALDO');
CREATE TYPE "public"."documentos_voluntario_estado_enum" AS ENUM('PENDIENTE', 'APROBADO', 'OBSERVADO', 'RECHAZADO');
CREATE TABLE "documentos_voluntario" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" integer NOT NULL, "semestre" character varying(20) NOT NULL, "tipo_documento" "public"."documentos_voluntario_tipo_documento_enum" NOT NULL, "archivo_url" character varying(1000) NOT NULL, "nombre_archivo_original" character varying(255), "numero_poliza" character varying(50), "id_poliza" character varying(50), "numero_certificado" character varying(50), "vigencia_inicio" date, "vigencia_fin" date, "asegurado" character varying(150), "estado" "public"."documentos_voluntario_estado_enum" NOT NULL DEFAULT 'PENDIENTE', "observacion_detalle" text, "validado_por" integer, "fecha_validacion" TIMESTAMP WITH TIME ZONE, "enviado_revision_en" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_c2056ece8ae1de5c0cf8e0e9e45" PRIMARY KEY ("id"));
CREATE INDEX "idx_documentos_gestion_envio" ON "documentos_voluntario"  ("semestre", "enviado_revision_en") ;
CREATE INDEX "idx_documentos_usuario_gestion_tipo" ON "documentos_voluntario"  ("user_id", "semestre", "tipo_documento") ;
CREATE TABLE "semestres" ("id" SERIAL NOT NULL, "codigo" character varying(20) NOT NULL, "nombre" character varying(100) NOT NULL, "fecha_inicio" date NOT NULL, "fecha_fin" date NOT NULL, "fecha_inicio_convocatoria" date, "fecha_fin_convocatoria" date, "convocatoria_activa" boolean NOT NULL DEFAULT false, "activo" boolean NOT NULL DEFAULT false, "ubicacion_finalizada" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_7f9df75b6c9bd65adac0faa72f9" UNIQUE ("codigo"), CONSTRAINT "PK_36c741654af49e9d3952b220269" PRIMARY KEY ("id"));
ALTER TABLE "proyectos_receptores" ADD CONSTRAINT "FK_30022e0eff4ee2eea72d1410682" FOREIGN KEY ("id_institucion") REFERENCES "instituciones"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
ALTER TABLE "registros_asistencia" ADD CONSTRAINT "FK_88c8b6302c044ade20ee833dc60" FOREIGN KEY ("id_asignacion") REFERENCES "asignaciones_ubicacion"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "registros_asistencia" ADD CONSTRAINT "FK_94eb547a38037fab96468824b60" FOREIGN KEY ("id_actividad_emergente") REFERENCES "actividades_emergentes"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "reportes_semaforo" ADD CONSTRAINT "FK_b73ff055fa2c68b9d5730ac8daa" FOREIGN KEY ("id_asignacion") REFERENCES "asignaciones_ubicacion"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "asignaciones_ubicacion" ADD CONSTRAINT "FK_a6e79cd1a33c3bb8f34a90b8301" FOREIGN KEY ("id_usuario") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "asignaciones_ubicacion" ADD CONSTRAINT "FK_3d46721f0a6d6f6317e114e7cce" FOREIGN KEY ("id_proyecto") REFERENCES "proyectos_receptores"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "postulaciones" ADD CONSTRAINT "FK_0d19c4fdda2b5d63ddb74693c70" FOREIGN KEY ("user_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "certificados_fundacion" ADD CONSTRAINT "FK_115fc1cbe3e53593107f3ea3c7b" FOREIGN KEY ("id_proyecto") REFERENCES "proyectos_receptores"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "certificados_fundacion" ADD CONSTRAINT "FK_f07bef87c24c3fe0ed98904193d" FOREIGN KEY ("id_usuario") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "certificados_fundacion" ADD CONSTRAINT "FK_6ab9f4700965be54dc9f226d732" FOREIGN KEY ("subido_por") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "evaluaciones_proyectos_receptores" ADD CONSTRAINT "FK_ec427fe7e190c2905283f0be457" FOREIGN KEY ("proyecto_id") REFERENCES "proyectos_receptores"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "postulaciones_premio" ADD CONSTRAINT "FK_07e6a797571a75dfab77bc7619e" FOREIGN KEY ("id_usuario") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "postulaciones_premio" ADD CONSTRAINT "FK_d983ce1e8c9ec9d4afb0bb55e62" FOREIGN KEY ("proyecto_id") REFERENCES "proyectos_receptores"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "postulaciones_premio" ADD CONSTRAINT "FK_d00337f7dce829b1671f90e4248" FOREIGN KEY ("postulado_por_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "premios_historicos" ADD CONSTRAINT "FK_cebc21b0ce912b5dedb30bb7e62" FOREIGN KEY ("id_usuario") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "premios_historicos" ADD CONSTRAINT "FK_03b79baac5b8c61c55a4a68d51a" FOREIGN KEY ("proyecto_id") REFERENCES "proyectos_receptores"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "solicitudes_certificados" ADD CONSTRAINT "FK_62e56b50e7e711f2197069a8019" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "solicitudes_certificados" ADD CONSTRAINT "FK_e779d3bb0fa3464020771ef07d6" FOREIGN KEY ("proyecto_id") REFERENCES "proyectos_receptores"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
ALTER TABLE "conciliaciones_mensuales_supervisor" ADD CONSTRAINT "FK_3b13d0775e7e7905cd817086440" FOREIGN KEY ("proyecto_id") REFERENCES "proyectos_receptores"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "liquidaciones_pasajes" ADD CONSTRAINT "FK_a91b340b7b368373b25eb65eb88" FOREIGN KEY ("id_asignacion") REFERENCES "asignaciones_ubicacion"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "sesiones_induccion" ADD CONSTRAINT "FK_e5c564175e8e35aa7783b215c18" FOREIGN KEY ("proyecto_id") REFERENCES "proyectos_receptores"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "asistencias_induccion" ADD CONSTRAINT "FK_f44ced7a7d491cc3364daeb4175" FOREIGN KEY ("sesion_induccion_id") REFERENCES "sesiones_induccion"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "asistencias_induccion" ADD CONSTRAINT "FK_7870ceae36472942540109825ea" FOREIGN KEY ("user_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "documentos_voluntario" ADD CONSTRAINT "FK_2be95e1cc220620c1bcd7c59470" FOREIGN KEY ("user_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ====================================================================
-- PARTE B. TABLAS M03 (entrevistas y psicología)
-- Sus entidades usan `synchronize: false`: la estructura la define este SQL.
-- Estado final tras las migraciones 0000, 0010 y 0014.
-- ====================================================================
CREATE TYPE estado_cita_entrevista_enum AS ENUM (
    'PROGRAMADA',
    'ASISTIO',
    'NO_ASISTIO',
    'REPROGRAMADA'
);

CREATE TYPE dictamen_entrevista_enum AS ENUM (
    'RECOMENDADO',
    'RECOMENDADO_CON_OBSERVACION',
    'NO_RECOMENDADO'
);

CREATE TYPE dictamen_psicologico_enum AS ENUM (
    'APROBADO',
    'OBSERVADO',
    'NO_HABILITADO'
);

-- M03: poblaciones aptas sugeridas en la evaluación psicológica (P-09), leídas por P-14
CREATE TYPE poblacion_sugerida_enum AS ENUM (
    'NINEZ_PRIMERA_INFANCIA',
    'ADULTOS_MAYORES',
    'SITUACION_CALLE_ADICCIONES',
    'DISCAPACIDAD',
    'SALUD_HOSPITALES',
    'CUIDADO_ANIMAL_MEDIO_AMBIENTE'
);

CREATE TABLE entrevistas (
    id SERIAL PRIMARY KEY,
    postulacion_id INT UNIQUE NOT NULL REFERENCES postulaciones(id) ON DELETE CASCADE,
    catolider_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    fecha_hora_programada TIMESTAMP WITH TIME ZONE NOT NULL,
    estado estado_cita_entrevista_enum DEFAULT 'PROGRAMADA' NOT NULL,
    apertura_religiosa_escala INT CHECK (apertura_religiosa_escala BETWEEN 1 AND 10),
    proyecto_receptor_sugerido_id INT REFERENCES proyectos_receptores(id) ON DELETE SET NULL,
    observaciones_motivacion TEXT,
    observaciones_compromiso TEXT,
    observaciones_trabajo_equipo TEXT,
    observaciones_recomendaciones TEXT,                       -- Campo solicitado por Pastoral
    dictamen dictamen_entrevista_enum,
    -- M03: Bloque 2 de la ficha (P-08) y horarios definidos en la entrevista
    manejo_transporte TEXT,
    tiempo_semanal TEXT,
    horarios_disponibles JSONB,                               -- [{dia, horaInicio, horaFin}]
    -- M03: "Finalizar Entrevista" bloquea la ficha (NULL = borrador)
    ficha_finalizada_en TIMESTAMP WITH TIME ZONE
);
CREATE INDEX idx_entrevistas_fecha_estado ON entrevistas (fecha_hora_programada, estado);

-- ====================================================================
-- 10. TABLA: EVALUACIONES_PSICOLOGICAS (P-09: Informe psicológico y dictamen)
-- ====================================================================
CREATE TABLE evaluaciones_psicologicas (
    id SERIAL PRIMARY KEY,
    postulacion_id INT UNIQUE NOT NULL REFERENCES postulaciones(id) ON DELETE CASCADE,
    psicologo_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    puntaje_global_esre DECIMAL(5, 2),                         -- Legado E-SRE (sin uso)
    subdimensiones_esre JSONB,                                 -- Legado E-SRE (sin uso)
    dictamen dictamen_psicologico_enum NOT NULL,               -- APROBADO | OBSERVADO | NO_HABILITADO (= Rechazado)
    -- Leído por Ubicación; ya no es obligatorio (legado E-SRE)
    poblaciones_sugeridas poblacion_sugerida_enum[] NOT NULL DEFAULT '{}',
    observaciones_confidenciales TEXT,
    -- Referencia privada al informe psicológico (Word o PDF)
    informe_pdf_url VARCHAR(1000) NOT NULL,
    informe_nombre_original VARCHAR(255),
    informe_mime VARCHAR(100),
    dictaminado_en TIMESTAMP WITH TIME ZONE,
    alta_notificada_en TIMESTAMP WITH TIME ZONE                -- Alta de Catovoluntario notificada
);
CREATE INDEX idx_eval_poblaciones_sugeridas ON evaluaciones_psicologicas USING GIN (poblaciones_sugeridas);

-- ====================================================================
-- 10.1 TABLA: DIAS_PSICOLOGIA (P-09: los 2 días psicológicos de la gestión)
-- ====================================================================
CREATE TABLE dias_psicologia (
    id SERIAL PRIMARY KEY,
    gestion VARCHAR(20) NOT NULL REFERENCES semestres(codigo) ON UPDATE CASCADE,
    numero SMALLINT NOT NULL CHECK (numero IN (1, 2)),
    fecha DATE NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    creado_por INT REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    CONSTRAINT uq_dias_psicologia_gestion_numero UNIQUE (gestion, numero),
    CONSTRAINT uq_dias_psicologia_gestion_fecha UNIQUE (gestion, fecha),
    CONSTRAINT chk_dias_psicologia_horario CHECK (hora_fin > hora_inicio)
);

-- ====================================================================
-- 10.2 TABLA: CITAS_PSICOLOGIA (P-09: postulante Apto citado a un día)
-- ====================================================================
CREATE TABLE citas_psicologia (
    id SERIAL PRIMARY KEY,
    postulacion_id INT UNIQUE NOT NULL REFERENCES postulaciones(id) ON DELETE CASCADE,
    dia_psicologia_id INT NOT NULL REFERENCES dias_psicologia(id) ON DELETE RESTRICT,
    asignado_por INT REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
CREATE INDEX idx_citas_psicologia_dia ON citas_psicologia (dia_psicologia_id);

-- ====================================================================
-- PARTE B.2. PARÁMETROS DEL SISTEMA (entidad ParametroSistemaEntity)
--   Configuración editable por Pastoral que antes estaba fija en el código:
--   firmante del certificado, modelo de carta para menores, enlace de WhatsApp,
--   contacto del portal, meta semanal. Sin filas: el código tolera claves ausentes.
-- ====================================================================
CREATE TABLE "parametros_sistema" ("clave" character varying(80) NOT NULL, "valor" text NOT NULL, "descripcion" character varying(255), "actualizado_por_id" integer, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9cd9a22e7d21f6f4de0f6b3c812" PRIMARY KEY ("clave"));
ALTER TABLE "parametros_sistema" ADD CONSTRAINT "FK_44696a50f2a91112f57e891b49c" FOREIGN KEY ("actualizado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- ====================================================================
-- PARTE C. TABLAS SIN ENTIDAD, LEÍDAS POR SQL DIRECTO
--   perfiles_voluntario  -> src/modules/ubicacion/ubicacion.service.ts
--   catolideres_semestre -> src/modules/entrevistas/lecturas/lecturas-m03.service.ts
-- ====================================================================
CREATE TYPE tipo_relacion_ucb_enum AS ENUM (
    'Estudiante Regular',
    'Titulado/Alumni',
    'Docente',
    'Administrativo',
    'Familiar de Personal',
    'Externo Autorizado',
    'Familiar de personal UCB',
    'Externo autorizado'
);
CREATE TYPE nivel_voluntario_enum AS ENUM (
    'JUNIOR',       -- 0 a 39 horas acumuladas
    'PRO',          -- 40 a 59 horas acumuladas
    'SUPER_PRO'     -- 60 o más horas acumuladas
);

CREATE TYPE tipo_catolider_enum AS ENUM (
    'TITULAR',
    'APRENDIZ'
);

CREATE TYPE modalidad_liderazgo_enum AS ENUM (
    'CAMPO_Y_GESTION',
    'SOLO_GESTION'
);

CREATE TABLE perfiles_voluntario (
    id SERIAL PRIMARY KEY,
    user_id INT UNIQUE NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo_relacion_ucb tipo_relacion_ucb_enum DEFAULT 'Estudiante Regular' NOT NULL,
    fecha_nacimiento DATE NOT NULL,
    zona_residencia VARCHAR(100),
    alergias_condiciones_medicas TEXT,
    habilidades_destacadas TEXT,
    habilidades_otras TEXT,
    tres_palabras_personalidad VARCHAR(255),
    experiencia_previa BOOLEAN DEFAULT FALSE NOT NULL,
    detalle_experiencia TEXT,
    horas_totales_historicas DECIMAL(8, 2) DEFAULT 0.00 NOT NULL CHECK (horas_totales_historicas >= 0),
    nivel nivel_voluntario_enum DEFAULT 'JUNIOR' NOT NULL,
    es_menor_edad BOOLEAN DEFAULT FALSE NOT NULL
);

CREATE TABLE catolideres_semestre (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    semestre_id INT NOT NULL REFERENCES semestres(id) ON DELETE CASCADE,
    proyecto_id INT REFERENCES proyectos_receptores(id) ON DELETE SET NULL,
    tipo_catolider tipo_catolider_enum DEFAULT 'TITULAR' NOT NULL,
    modalidad modalidad_liderazgo_enum DEFAULT 'CAMPO_Y_GESTION' NOT NULL,
    activo BOOLEAN DEFAULT TRUE NOT NULL,
    CONSTRAINT uq_catolider_usuario_semestre UNIQUE (user_id, semestre_id)
);

-- ====================================================================
-- PARTE D. INTEGRIDAD Y RENDIMIENTO QUE LAS ENTIDADES NO DECLARAN
-- (Venían de schema-and-seeds.sql. Se excluyen las reglas sobre las
--  columnas heredadas `semestre_id`, que el código ya no usa.)
-- ====================================================================

-- D.1 Reglas de negocio (CHECK)
ALTER TABLE proyectos_receptores
    ADD CONSTRAINT chk_proyectos_monto_pasaje CHECK (monto_pasaje_por_dia >= 0),
    ADD CONSTRAINT chk_proyectos_cupo_maximo CHECK (cupo_maximo > 0),
    ADD CONSTRAINT chk_proyectos_cupo_ocupado CHECK (cupo_ocupado >= 0);
ALTER TABLE actividades_emergentes
    ADD CONSTRAINT chk_actividades_horas_otorgadas CHECK (horas_otorgadas > 0);
ALTER TABLE registros_asistencia
    ADD CONSTRAINT chk_asistencia_horas_calculadas CHECK (horas_calculadas >= 0),
    ADD CONSTRAINT chk_asistencia_tipo_actividad CHECK (tipo_actividad IN ('PRESENCIAL', 'NO_PRESENCIAL', 'EMERGENTE'));
ALTER TABLE reportes_semaforo
    ADD CONSTRAINT chk_semaforo_anio CHECK (anio >= 2020);
-- Calificación de la institución al voluntario (ranking Base Madre)
ALTER TABLE certificados_fundacion
    ADD CONSTRAINT chk_certificado_calificacion_institucion CHECK (calificacion_institucion BETWEEN 1 AND 5);
-- RF-03: filtro anti-sobrecarga (máximo 6 materias) y rango de edad
ALTER TABLE postulaciones
    ADD CONSTRAINT chk_postulaciones_edad CHECK (edad_calculada >= 15 AND edad_calculada <= 80),
    ADD CONSTRAINT chk_postulaciones_materias CHECK (numero_materias >= 0 AND numero_materias <= 6);
ALTER TABLE evaluaciones_proyectos_receptores
    ADD CONSTRAINT chk_evaluacion_calificacion_grupo CHECK (calificacion_grupo BETWEEN 1 AND 5),
    ADD CONSTRAINT chk_evaluacion_calificacion_catolider CHECK (calificacion_catolider BETWEEN 1 AND 5);
ALTER TABLE solicitudes_certificados
    ADD CONSTRAINT ck_solicitud_certificado_estado CHECK (
        (estado = 'SOLICITADO' AND certificado_pdf_url IS NULL AND fecha_emision IS NULL)
        OR (estado = 'EMITIDO' AND certificado_pdf_url IS NOT NULL AND fecha_emision IS NOT NULL)
    );
ALTER TABLE conciliaciones_mensuales_supervisor
    ADD CONSTRAINT chk_conciliacion_mes CHECK (mes BETWEEN 1 AND 12),
    ADD CONSTRAINT chk_conciliacion_anio CHECK (anio >= 2020),
    ADD CONSTRAINT chk_conciliacion_totales CHECK (
        total_voluntarios_reportados >= 0 AND total_dias_asistidos >= 0 AND monto_total_pasajes >= 0
    );
ALTER TABLE liquidaciones_pasajes
    ADD CONSTRAINT chk_liquidacion_mes CHECK (mes BETWEEN 1 AND 12),
    ADD CONSTRAINT chk_liquidacion_anio CHECK (anio >= 2020),
    ADD CONSTRAINT chk_liquidacion_montos CHECK (
        dias_presenciales_asistidos >= 0 AND tarifa_diaria_aplicada >= 0 AND monto_total_reponer >= 0
    );
ALTER TABLE documentos_voluntario
    ADD CONSTRAINT ck_documento_motivo_veredicto CHECK (
        estado NOT IN ('OBSERVADO', 'RECHAZADO')
        OR (observacion_detalle IS NOT NULL AND observacion_detalle ~ '[^[:space:]]')
    );

-- D.2 Unicidad
ALTER TABLE reportes_semaforo
    ADD CONSTRAINT uq_reporte_asignacion_mes_anio UNIQUE (id_asignacion, mes, anio);
ALTER TABLE certificados_fundacion
    ADD CONSTRAINT uq_certificado_fundacion_proyecto_usuario_semestre UNIQUE (id_proyecto, id_usuario, semestre);
ALTER TABLE liquidaciones_pasajes
    ADD CONSTRAINT uq_liquidacion_asignacion_mes_anio UNIQUE (id_asignacion, mes, anio);
ALTER TABLE asistencias_induccion
    ADD CONSTRAINT uq_induccion_sesion_usuario UNIQUE (sesion_induccion_id, user_id);
CREATE UNIQUE INDEX uq_conciliacion_proyecto_mes
    ON conciliaciones_mensuales_supervisor (proyecto_id, mes, anio);
-- Un voluntario solo puede tener una asignación activa por gestión
CREATE UNIQUE INDEX uq_asignacion_activa_usuario_semestre
    ON asignaciones_ubicacion (id_usuario, semestre)
    WHERE estado = 'Activo' AND activo = TRUE;
CREATE UNIQUE INDEX uq_asistencia_emergente
    ON registros_asistencia (id_asignacion, id_actividad_emergente)
    WHERE id_actividad_emergente IS NOT NULL;

-- D.3 Claves foráneas sobre columnas que las entidades no declaran como relación
ALTER TABLE notificaciones_sistema
    ADD CONSTRAINT fk_notificaciones_usuario FOREIGN KEY (user_id) REFERENCES usuarios(id) ON DELETE CASCADE;
ALTER TABLE proyectos_receptores
    ADD CONSTRAINT fk_proyectos_supervisor FOREIGN KEY (usuario_supervisor_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_proyectos_catolider_titular FOREIGN KEY (catolider_titular_id) REFERENCES usuarios(id) ON DELETE SET NULL,
    ADD CONSTRAINT fk_proyectos_catolider_aprendiz FOREIGN KEY (catolider_aprendiz_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE actividades_emergentes
    ADD CONSTRAINT fk_actividades_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE registros_asistencia
    ADD CONSTRAINT fk_asistencia_aprobado_por FOREIGN KEY (aprobado_por_catolider_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE reportes_semaforo
    ADD CONSTRAINT fk_semaforo_evaluador FOREIGN KEY (catolider_evaluador_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE asignaciones_ubicacion
    ADD CONSTRAINT fk_asignacion_baja_registrada_por FOREIGN KEY (baja_registrada_por_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE documentos_voluntario
    ADD CONSTRAINT fk_documentos_validado_por FOREIGN KEY (validado_por) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE historial_reasignaciones
    ADD CONSTRAINT fk_historial_asignacion FOREIGN KEY (id_asignacion) REFERENCES asignaciones_ubicacion(id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_historial_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id) ON DELETE CASCADE,
    ADD CONSTRAINT fk_historial_proyecto_origen FOREIGN KEY (id_proyecto_origen) REFERENCES proyectos_receptores(id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_historial_proyecto_destino FOREIGN KEY (id_proyecto_destino) REFERENCES proyectos_receptores(id) ON DELETE RESTRICT,
    ADD CONSTRAINT fk_historial_registrado_por FOREIGN KEY (registrado_por_id) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE conciliaciones_mensuales_supervisor
    ADD CONSTRAINT fk_conciliacion_conciliado_por FOREIGN KEY (conciliado_por) REFERENCES usuarios(id) ON DELETE SET NULL;
ALTER TABLE liquidaciones_pasajes
    ADD CONSTRAINT fk_liquidacion_conciliacion FOREIGN KEY (id_conciliacion) REFERENCES conciliaciones_mensuales_supervisor(id) ON DELETE SET NULL;

-- D.4 Índices de consulta
CREATE INDEX idx_usuarios_rol ON usuarios (rol);
CREATE INDEX idx_instituciones_nombre ON instituciones (LOWER(nombre));
CREATE INDEX idx_proyectos_supervisor ON proyectos_receptores (usuario_supervisor_id);
CREATE INDEX idx_proyectos_institucion_semestre ON proyectos_receptores (id_institucion, semestre);
CREATE INDEX idx_postulaciones_semestre ON postulaciones (semestre);
CREATE INDEX idx_postulaciones_estado ON postulaciones (estado_postulacion);
CREATE INDEX idx_postulaciones_carrera ON postulaciones (carrera);
CREATE INDEX idx_asignaciones_proyecto ON asignaciones_ubicacion (id_proyecto);
CREATE INDEX idx_asignaciones_semestre ON asignaciones_ubicacion (semestre);
CREATE INDEX idx_asignaciones_habilitado ON asignaciones_ubicacion (habilitado_campo);
CREATE INDEX idx_historial_reasig_asignacion ON historial_reasignaciones (id_asignacion);
CREATE INDEX idx_historial_reasig_semestre ON historial_reasignaciones (semestre);
CREATE INDEX idx_notif_mov_destinatario ON notificaciones_movimiento (id_usuario_destinatario, leido);
CREATE INDEX idx_asistencia_asignacion_fecha ON registros_asistencia (id_asignacion, fecha);
CREATE INDEX idx_asistencias_fecha ON registros_asistencia (fecha);
CREATE INDEX idx_asistencias_estado ON registros_asistencia (estado_aprobacion);
CREATE INDEX idx_semaforo_color ON reportes_semaforo (color_semaforo);
CREATE INDEX idx_documentos_estado ON documentos_voluntario (estado);
CREATE INDEX idx_evaluaciones_proyecto_gestion ON evaluaciones_proyectos_receptores (proyecto_id, semestre);
CREATE INDEX idx_solicitudes_certificados_gestion ON solicitudes_certificados (semestre, estado);
CREATE INDEX idx_certificados_fundacion_usuario ON certificados_fundacion (id_usuario);

-- D.5 Triggers
-- A) Trigger de Seguridad: Habilitación de Campo sujeta a Póliza + Inducción
CREATE OR REPLACE FUNCTION trigger_verificar_habilitacion_campo()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.poliza_validada = TRUE AND NEW.induccion_completada = TRUE THEN
        NEW.habilitado_campo = TRUE;
    ELSE
        NEW.habilitado_campo = FALSE;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_check_habilitacion_campo
BEFORE INSERT OR UPDATE OF poliza_validada, induccion_completada ON asignaciones_ubicacion
FOR EACH ROW EXECUTE PROCEDURE trigger_verificar_habilitacion_campo();

-- B) Trigger de Actualización de Nivel en Base Madre según Horas Acumuladas
CREATE OR REPLACE FUNCTION trigger_actualizar_nivel_voluntario()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.horas_totales_historicas >= 60.00 THEN
        NEW.nivel = 'SUPER_PRO';
    ELSIF NEW.horas_totales_historicas >= 40.00 THEN
        NEW.nivel = 'PRO';
    ELSE
        NEW.nivel = 'JUNIOR';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_set_nivel_voluntario
BEFORE INSERT OR UPDATE OF horas_totales_historicas ON perfiles_voluntario
FOR EACH ROW EXECUTE PROCEDURE trigger_actualizar_nivel_voluntario();

COMMIT;
