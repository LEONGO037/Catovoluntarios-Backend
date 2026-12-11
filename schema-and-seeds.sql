-- ====================================================================
-- SISTEMA WEB CATOVOLUNTARIOS — PASTORAL UCB REGIONAL LA PAZ
-- SCRIPT DE INICIALIZACIÓN DE BASE DE DATOS POSTGRESQL (DDL)
-- Compatible con: Neon.tech, Supabase, Render, Railway y PostgreSQL 14+ Local
-- ====================================================================

-- ====================================================================
-- 1. EXTENSIONES Y LIMPIEZA PREVIA (DROP TABLES EN ORDEN INVERSO)
-- ====================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DROP TABLE IF EXISTS notificaciones_movimiento CASCADE;
DROP TABLE IF EXISTS notificaciones_sistema CASCADE;
DROP TABLE IF EXISTS solicitudes_certificados CASCADE;
DROP TABLE IF EXISTS certificados_fundacion CASCADE;
DROP TABLE IF EXISTS evaluaciones_proyectos_receptores CASCADE;
DROP TABLE IF EXISTS premios_historicos CASCADE;
DROP TABLE IF EXISTS reportes_semaforo CASCADE;
DROP TABLE IF EXISTS liquidaciones_pasajes CASCADE;
DROP TABLE IF EXISTS conciliaciones_mensuales_supervisor CASCADE;
DROP TABLE IF EXISTS registros_asistencia CASCADE;
DROP TABLE IF EXISTS actividades_emergentes CASCADE;
DROP TABLE IF EXISTS historial_reasignaciones CASCADE;
DROP TABLE IF EXISTS reasignaciones_proyecto CASCADE;
DROP TABLE IF EXISTS asignaciones_ubicacion CASCADE;
DROP TABLE IF EXISTS asistencias_induccion CASCADE;
DROP TABLE IF EXISTS sesiones_induccion CASCADE;
DROP TABLE IF EXISTS documentos_voluntario CASCADE;
DROP TABLE IF EXISTS citas_psicologia CASCADE;
DROP TABLE IF EXISTS dias_psicologia CASCADE;
DROP TABLE IF EXISTS evaluaciones_psicologicas CASCADE;
DROP TABLE IF EXISTS entrevistas CASCADE;
DROP TABLE IF EXISTS catolideres_semestre CASCADE;
DROP TABLE IF EXISTS postulaciones CASCADE;
DROP TABLE IF EXISTS proyectos_receptores CASCADE;
DROP TABLE IF EXISTS instituciones CASCADE;
DROP TABLE IF EXISTS perfiles_voluntario CASCADE;
DROP TABLE IF EXISTS usuarios CASCADE;
DROP TABLE IF EXISTS semestres CASCADE;

-- Eliminar Tipos ENUM si existen
DROP TYPE IF EXISTS notificaciones_movimiento_tipo_notificacion_enum CASCADE;
DROP TYPE IF EXISTS modalidad_asistencia_enum CASCADE;
DROP TYPE IF EXISTS asignaciones_ubicacion_estado_enum CASCADE;
DROP TYPE IF EXISTS estado_pago_pasajes_enum CASCADE;
DROP TYPE IF EXISTS color_semaforo_enum CASCADE;
DROP TYPE IF EXISTS estado_asistencia_enum CASCADE;
DROP TYPE IF EXISTS motivo_traslado_enum CASCADE;
DROP TYPE IF EXISTS condicion_voluntario_enum CASCADE;
DROP TYPE IF EXISTS modalidad_liderazgo_enum CASCADE;
DROP TYPE IF EXISTS tipo_catolider_enum CASCADE;
DROP TYPE IF EXISTS nivel_voluntario_enum CASCADE;
DROP TYPE IF EXISTS estado_documento_enum CASCADE;
DROP TYPE IF EXISTS asistencias_induccion_estado_induccion_enum CASCADE;
DROP TYPE IF EXISTS tipo_documento_enum CASCADE;
DROP TYPE IF EXISTS poblacion_sugerida_enum CASCADE;
DROP TYPE IF EXISTS dictamen_psicologico_enum CASCADE;
DROP TYPE IF EXISTS dictamen_entrevista_enum CASCADE;
DROP TYPE IF EXISTS estado_cita_entrevista_enum CASCADE;
DROP TYPE IF EXISTS estado_postulacion_enum CASCADE;
DROP TYPE IF EXISTS tipo_relacion_ucb_enum CASCADE;
DROP TYPE IF EXISTS rol_usuario_enum CASCADE;

-- ====================================================================
-- 2. TIPOS ENUM PERSONALIZADOS
-- ====================================================================

CREATE TYPE rol_usuario_enum AS ENUM (
    'ADMIN_PASTORAL',
    'CATOLIDER',
    'VOLUNTARIO',
    'POSTULANTE',
    'INTERESADO',
    'DOCENTE_SUPERVISOR',
    'SUPERVISOR_CENTRO',
    'ENCARGADO_RECEPTOR'
);

CREATE TYPE tipo_relacion_ucb_enum AS ENUM (
    'Estudiante Regular',
    'Titulado/Alumni',
    'Docente',
    'Administrativo',
    'Familiar de Personal',
    'Externo Autorizado'
);

CREATE TYPE estado_postulacion_enum AS ENUM (
    'PENDIENTE',
    'APTO_ENTREVISTA',
    'OBSERVADO_SOBRECARGA',
    'DESCARTADO',
    'ADMITIDO'
);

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

CREATE TYPE tipo_documento_enum AS ENUM (
    'POLIZA_ACCIDENTES_APC7083',
    'COMPROMISO_VOLUNTARIADO',
    'CI_ANVERSO_REVERSO',
    'CARTA_AUTORIZACION_PADRES_MENOR',
    'CI_PADRE_TUTOR_MENOR',
    'OTRO_RESPALDO'
);

CREATE TYPE estado_documento_enum AS ENUM (
    'PENDIENTE',
    'APROBADO',
    'OBSERVADO',
    'RECHAZADO'
);

CREATE TYPE asistencias_induccion_estado_induccion_enum AS ENUM (
    'COMPLETADA', 'EN_PROCESO', 'PENDIENTE', 'REPROGRAMAR'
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

CREATE TYPE condicion_voluntario_enum AS ENUM (
    'NUEVO',
    'ANTIGUO'
);

CREATE TYPE modalidad_asistencia_enum AS ENUM (
    'DIGITAL',
    'MANUAL'
);

CREATE TYPE asignaciones_ubicacion_estado_enum AS ENUM (
    'Activo',
    'Reasignado',
    'Retirado',
    'Abandono'
);

CREATE TYPE notificaciones_movimiento_tipo_notificacion_enum AS ENUM (
    'ALTA_UBICACION',
    'BAJA_UBICACION',
    'BAJA_CATOLIDER',
    'ALTA_CATOLIDER',
    'REASIGNACION_VOLUNTARIO'
);

CREATE TYPE motivo_traslado_enum AS ENUM (
    'CRUCE_MATERIAS_UNIVERSITARIAS',
    'DIFICULTAD_TRANSPORTE_DISTANCIA',
    'SOLICITUD_SUPERVISOR_CENTRO',
    'INCOMPATIBILIDAD_PERFIL',
    'OTRO_JUSTIFICADO',
    'Otro'
);

CREATE TYPE estado_asistencia_enum AS ENUM (
    'REGISTRADO',
    'APROBADO_CATOLIDER',
    'OBSERVADO_CATOLIDER',
    'CONCILIADO_PASTORAL'
);

CREATE TYPE color_semaforo_enum AS ENUM (
    'VERDE',        -- Desempeño bueno / normal
    'AMARILLO',     -- Alerta / atrasos / actitud
    'ROJO',         -- Riesgo / inasistencias graves / abandono
    'MORADO'        -- Desempeño excelente / postulado a podio
);

CREATE TYPE estado_pago_pasajes_enum AS ENUM (
    'PENDIENTE_FIRMA',
    'FIRMADO_RECIBI_CONFORME',
    'DESEMBOLSADO'
);

-- ====================================================================
-- 3. TABLA: SEMESTRES (Gestiones académicas y operativas)
-- ====================================================================
CREATE TABLE semestres (
    id SERIAL PRIMARY KEY,
    codigo VARCHAR(20) UNIQUE NOT NULL,                      -- Ej: '2/2026', '1/2027'
    nombre VARCHAR(100) NOT NULL,                            -- Ej: 'Gestión Semestre 2/2026'
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,
    fecha_inicio_convocatoria DATE,
    fecha_fin_convocatoria DATE,
    convocatoria_activa BOOLEAN DEFAULT FALSE NOT NULL,
    activo BOOLEAN DEFAULT FALSE NOT NULL,
    ubicacion_finalizada BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ====================================================================
-- 4. TABLA: USUARIOS (Autenticación, RBAC y accesos de todos los actores)
-- ====================================================================
CREATE TABLE usuarios (
    id SERIAL PRIMARY KEY,
    tipo_documento VARCHAR(20) DEFAULT 'CI' NOT NULL,
    ci VARCHAR(30) UNIQUE NOT NULL,
    ci_complemento VARCHAR(10),
    ci_expedido VARCHAR(10) DEFAULT 'LP',
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    nombres VARCHAR(100) NOT NULL,
    primer_apellido VARCHAR(100) NOT NULL,
    segundo_apellido VARCHAR(100),
    rol rol_usuario_enum DEFAULT 'POSTULANTE' NOT NULL,
    telefono VARCHAR(20),
    carrera VARCHAR(150),
    cargo VARCHAR(100),
    semestre_ingreso VARCHAR(20) DEFAULT '2/2026',
    activo BOOLEAN DEFAULT TRUE NOT NULL,
    debe_cambiar_password BOOLEAN DEFAULT FALSE NOT NULL,
    credenciales_enviadas_en TIMESTAMP WITH TIME ZONE,
    es_catolider_vigente BOOLEAN DEFAULT FALSE NOT NULL,
    semestre_liderazgo VARCHAR(20),
    modalidad_liderazgo VARCHAR(100),
    proyecto_receptor_asignado_id INT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ====================================================================
-- 5. TABLA: PERFILES_VOLUNTARIO (Base Madre y trayectoria acumulada)
-- ====================================================================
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

-- ====================================================================
-- 6. TABLA: INSTITUCIONES Y PROYECTOS_RECEPTORES (1:N por gestión)
-- ====================================================================
CREATE TABLE instituciones (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(200) NOT NULL,
    direccion_exacta VARCHAR(255) DEFAULT '' NOT NULL,
    macrodistrito_zona VARCHAR(100) DEFAULT 'Centro' NOT NULL,
    nombre_supervisor_centro VARCHAR(150) DEFAULT 'Supervisor Asignado' NOT NULL,
    telefono_contacto VARCHAR(30) DEFAULT '70000000' NOT NULL,
    correo VARCHAR(150) DEFAULT 'centro@pastoral.ucb.edu.bo',
    fecha_inicio_convenio DATE,
    fecha_fin_convenio DATE,
    activo BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE proyectos_receptores (
    id SERIAL PRIMARY KEY,
    id_institucion INT REFERENCES instituciones(id) ON DELETE RESTRICT,
    semestre VARCHAR(20) DEFAULT '2/2026' NOT NULL,
    nombre_proyecto VARCHAR(200) NOT NULL,
    direccion_exacta VARCHAR(255) NOT NULL,
    macrodistrito_zona VARCHAR(100),
    -- Clave foránea al usuario responsable por parte del proyecto receptor (SUPERVISOR_CENTRO)
    usuario_supervisor_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    supervisor_nombre VARCHAR(150) NOT NULL,
    supervisor_telefono VARCHAR(30) NOT NULL,
    correo VARCHAR(150) DEFAULT 'centro@pastoral.ucb.edu.bo',
    fecha_inicio_convenio DATE,
    fecha_fin_convenio DATE,
    poblacion_objetivo TEXT NOT NULL,                         -- Ej: 'Adultos mayores, Niñez, Psiquiatría'
    actividades_semestre_actual TEXT NOT NULL,                -- Específico del semestre actual
    monto_pasaje_por_dia DECIMAL(10, 2) DEFAULT 10.00 NOT NULL CHECK (monto_pasaje_por_dia >= 0), -- Tarifa fija acordada
    cupo_maximo INT DEFAULT 20 NOT NULL CHECK (cupo_maximo > 0),
    cupo_ocupado INT DEFAULT 0 NOT NULL CHECK (cupo_ocupado >= 0),
    catolider_titular_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    catolider_aprendiz_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    horarios_disponibles JSONB DEFAULT '[]'::jsonb NOT NULL,
    modalidad_asistencia modalidad_asistencia_enum DEFAULT 'DIGITAL' NOT NULL,
    activo BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ====================================================================
-- 7. TABLA: POSTULACIONES (Formulario público Wizard en 4 pasos y filtro anti-sobrecarga)
-- ====================================================================
CREATE TABLE postulaciones (
    id SERIAL PRIMARY KEY,
    codigo_postulacion VARCHAR(50) UNIQUE NOT NULL,           -- Ej: 'POST-2026-0842'
    user_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    semestre_id INT NOT NULL REFERENCES semestres(id) ON DELETE RESTRICT,
    semestre VARCHAR(20) DEFAULT '2/2026' NOT NULL,
    tipo_documento VARCHAR(20) DEFAULT 'CI' NOT NULL,
    tipo_relacion_ucb tipo_relacion_ucb_enum DEFAULT 'Estudiante Regular' NOT NULL,
    carrera VARCHAR(150) DEFAULT 'N/A',
    unidad_trabajo VARCHAR(150),
    zona_residencia VARCHAR(100) NOT NULL,
    fecha_nacimiento DATE NOT NULL,
    edad_calculada INT NOT NULL CHECK (edad_calculada >= 15 AND edad_calculada <= 80),
    -- Regla dura de Pastoral UCB: Máximo 6 materias inscritas para evitar abandono
    numero_materias INT NOT NULL CHECK (numero_materias >= 0 AND numero_materias <= 6),
    tiene_materias_pesadas BOOLEAN DEFAULT FALSE NOT NULL,
    detalle_materias_pesadas TEXT,
    actividades_extracurriculares INT DEFAULT 0 NOT NULL,
    detalle_actividades TEXT,
    menor_edad BOOLEAN DEFAULT FALSE NOT NULL,
    autorizacion_padres BOOLEAN DEFAULT FALSE NOT NULL,
    experiencia_previa BOOLEAN DEFAULT FALSE NOT NULL,
    detalle_experiencia TEXT,
    habilidades TEXT,
    habilidades_otras TEXT,
    tres_palabras_personalidad VARCHAR(255),
    alergias_condiciones_medicas TEXT,
    poblaciones_interes TEXT NOT NULL,
    compromiso_4h_semanales BOOLEAN DEFAULT TRUE NOT NULL,
    compromiso_induccion BOOLEAN DEFAULT TRUE NOT NULL,
    estado_postulacion estado_postulacion_enum DEFAULT 'PENDIENTE' NOT NULL,
    observaciones_postulacion TEXT,
    CONSTRAINT uq_postulacion_usuario_semestre UNIQUE (user_id, semestre_id)
);

-- ====================================================================
-- 8. TABLA: CATOLIDERES_SEMESTRE (P-06B: Selección y asignación semestral)
-- ====================================================================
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
-- 9. TABLA: ENTREVISTAS (P-07, P-08: Agendamiento y Ficha del Catolíder)
-- ====================================================================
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
-- 11. TABLA: DOCUMENTOS_VOLUNTARIO (P-10, P-11: Carga y validación de pólizas)
-- ====================================================================
CREATE TABLE documentos_voluntario (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    semestre_id INT REFERENCES semestres(id) ON DELETE CASCADE,
    semestre VARCHAR(20) DEFAULT '2/2026' NOT NULL,
    tipo_documento tipo_documento_enum NOT NULL,
    archivo_url VARCHAR(1000) NOT NULL,
    nombre_archivo_original VARCHAR(255),
    numero_poliza VARCHAR(50),
    id_poliza VARCHAR(50),
    numero_certificado VARCHAR(50),
    vigencia_inicio DATE,
    vigencia_fin DATE,
    asegurado VARCHAR(150),
    estado estado_documento_enum DEFAULT 'PENDIENTE' NOT NULL,
    observacion_detalle TEXT,
    validado_por INT REFERENCES usuarios(id) ON DELETE SET NULL,
    fecha_validacion TIMESTAMP WITH TIME ZONE,
    enviado_revision_en TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT uq_doc_usuario_semestre_tipo UNIQUE (user_id, semestre_id, tipo_documento),
    CONSTRAINT ck_documento_motivo_veredicto CHECK (
        estado NOT IN ('OBSERVADO', 'RECHAZADO')
        OR (observacion_detalle IS NOT NULL AND observacion_detalle ~ '[^[:space:]]')
    )
);

-- ====================================================================
-- 12. TABLA: SESIONES_INDUCCION Y ASISTENCIAS (P-12: Habilitación pre-campo)
-- ====================================================================
CREATE TABLE sesiones_induccion (
    id SERIAL PRIMARY KEY,
    semestre_id INT REFERENCES semestres(id) ON DELETE CASCADE,
    semestre VARCHAR(20) DEFAULT '2/2026' NOT NULL,
    titulo VARCHAR(150) NOT NULL,
    fecha_hora TIMESTAMP WITH TIME ZONE NOT NULL,
    modalidad VARCHAR(50) DEFAULT 'PRESENCIAL',
    lugar_enlace TEXT,
    facilitador VARCHAR(150),
    proyecto_id INT REFERENCES proyectos_receptores(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

CREATE TABLE asistencias_induccion (
    id SERIAL PRIMARY KEY,
    sesion_induccion_id INT NOT NULL REFERENCES sesiones_induccion(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    asistio BOOLEAN DEFAULT FALSE NOT NULL,
    fecha_registro TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    fecha_charla DATE,
    recorrido_sitio VARCHAR(100),
    estado_induccion asistencias_induccion_estado_induccion_enum DEFAULT 'PENDIENTE' NOT NULL,
    observaciones TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT uq_induccion_sesion_usuario UNIQUE (sesion_induccion_id, user_id)
);

-- ====================================================================
-- 13. TABLA: ASIGNACIONES_UBICACION (P-14: Emparejamiento y Candado Legal)
-- ====================================================================
CREATE TABLE asignaciones_ubicacion (
    id SERIAL PRIMARY KEY,
    id_usuario INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    id_proyecto INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE CASCADE,
    semestre_id INT REFERENCES semestres(id) ON DELETE RESTRICT,
    semestre VARCHAR(20) DEFAULT '2/2026' NOT NULL,
    condicion condicion_voluntario_enum DEFAULT 'NUEVO' NOT NULL,
    horario_comprometido VARCHAR(150),                        -- Ej: 'Sábados de 09:00 a 13:00'
    poliza_validada BOOLEAN DEFAULT FALSE NOT NULL,
    induccion_completada BOOLEAN DEFAULT FALSE NOT NULL,
    -- CANDADO DE ORO: Solo TRUE si poliza_validada=TRUE AND induccion_completada=TRUE
    habilitado_campo BOOLEAN DEFAULT FALSE NOT NULL,
    estado asignaciones_ubicacion_estado_enum DEFAULT 'Activo' NOT NULL,
    activo BOOLEAN DEFAULT TRUE NOT NULL,
    motivo_baja TEXT,
    observaciones_baja TEXT,
    fecha_baja TIMESTAMP WITH TIME ZONE,
    baja_registrada_por_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE UNIQUE INDEX uq_asignacion_activa_usuario_semestre
    ON asignaciones_ubicacion (id_usuario, semestre)
    WHERE estado = 'Activo' AND activo = TRUE;

-- ====================================================================
-- 14. TABLAS: REASIGNACIONES E HISTORIAL / NOTIFICACIONES DE MOVIMIENTO (P-15)
-- ====================================================================
CREATE TABLE reasignaciones_proyecto (
    id SERIAL PRIMARY KEY,
    asignacion_id INT NOT NULL REFERENCES asignaciones_ubicacion(id) ON DELETE CASCADE,
    proyecto_origen_id INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE RESTRICT,
    proyecto_destino_id INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE RESTRICT,
    semestre VARCHAR(20) DEFAULT '2/2026' NOT NULL,
    motivo motivo_traslado_enum NOT NULL,
    motivo_otro_detalle TEXT,
    detalle_motivo TEXT,
    fecha_efectiva DATE NOT NULL,
    registrado_por INT NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT
);

CREATE TABLE historial_reasignaciones (
    id_historial SERIAL PRIMARY KEY,
    id_asignacion INT NOT NULL REFERENCES asignaciones_ubicacion(id) ON DELETE CASCADE,
    id_usuario INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    id_proyecto_origen INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE RESTRICT,
    id_proyecto_destino INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE RESTRICT,
    semestre VARCHAR(20) DEFAULT '2/2026' NOT NULL,
    motivo_traslado motivo_traslado_enum NOT NULL,
    motivo_otro_detalle TEXT,
    fecha_efectiva TIMESTAMP WITH TIME ZONE NOT NULL,
    observaciones TEXT,
    registrado_por_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE notificaciones_movimiento (
    id_notificacion SERIAL PRIMARY KEY,
    id_usuario_destinatario INT NOT NULL,
    rol_destinatario VARCHAR(50) NOT NULL,
    tipo_notificacion notificaciones_movimiento_tipo_notificacion_enum NOT NULL,
    id_asignacion INT,
    id_proyecto INT,
    semestre VARCHAR(20) DEFAULT '2/2026' NOT NULL,
    motivo_traslado VARCHAR(100),
    motivo_otro_detalle TEXT,
    titulo VARCHAR(200) NOT NULL,
    mensaje TEXT NOT NULL,
    leido BOOLEAN DEFAULT FALSE NOT NULL,
    fecha_envio TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- ====================================================================
-- 15. TABLA: REGISTROS_ASISTENCIA (P-16: Marcación de jornadas y aprobación)
-- ====================================================================
CREATE TABLE registros_asistencia (
    id SERIAL PRIMARY KEY,
    id_asignacion INT NOT NULL REFERENCES asignaciones_ubicacion(id) ON DELETE CASCADE,
    fecha DATE NOT NULL,
    hora_ingreso TIME NOT NULL,
    hora_salida TIME NOT NULL,
    horas_calculadas DECIMAL(5, 2) DEFAULT 4.00 NOT NULL CHECK (horas_calculadas >= 0),
    tareas_realizadas TEXT NOT NULL,
    estado_aprobacion estado_asistencia_enum DEFAULT 'REGISTRADO' NOT NULL,
    aprobado_por_catolider_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    observaciones_aprobacion TEXT,
    conciliado_en_planilla BOOLEAN DEFAULT FALSE NOT NULL
);

-- ====================================================================
-- 16. TABLA: CONCILIACIONES_MENSUALES_SUPERVISOR (P-16: Planillas físicas de centros)
-- ====================================================================
CREATE TABLE conciliaciones_mensuales_supervisor (
    id SERIAL PRIMARY KEY,
    proyecto_id INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE CASCADE,
    semestre_id INT NOT NULL REFERENCES semestres(id) ON DELETE RESTRICT,
    mes INT NOT NULL CHECK (mes BETWEEN 1 AND 12),
    anio INT NOT NULL CHECK (anio >= 2020),
    -- Enlace Cloudflare R2 con el escaneo/PDF de la planilla física firmada por el supervisor externo
    reporte_firmas_supervisor_url VARCHAR(1000),
    total_voluntarios_reportados INT NOT NULL CHECK (total_voluntarios_reportados >= 0),
    total_dias_asistidos INT NOT NULL CHECK (total_dias_asistidos >= 0),
    monto_total_pasajes DECIMAL(10, 2) NOT NULL CHECK (monto_total_pasajes >= 0),
    conciliado_por INT REFERENCES usuarios(id) ON DELETE SET NULL,
    fecha_conciliacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT uq_conciliacion_proyecto_mes_anio UNIQUE (proyecto_id, semestre_id, mes, anio)
);

-- ====================================================================
-- 17. TABLA: LIQUIDACIONES_PASAJES (P-17: Cálculo automatizado y descargo contable)
-- ====================================================================
CREATE TABLE liquidaciones_pasajes (
    id SERIAL PRIMARY KEY,
    id_asignacion INT NOT NULL REFERENCES asignaciones_ubicacion(id) ON DELETE CASCADE,
    mes INT NOT NULL CHECK (mes BETWEEN 1 AND 12),
    anio INT NOT NULL CHECK (anio >= 2020),
    dias_presenciales_asistidos INT DEFAULT 0 NOT NULL CHECK (dias_presenciales_asistidos >= 0),
    tarifa_diaria_aplicada DECIMAL(10, 2) NOT NULL CHECK (tarifa_diaria_aplicada >= 0),
    -- Monto calculado: dias_presenciales_asistidos * tarifa_diaria_aplicada
    monto_total_reponer DECIMAL(10, 2) NOT NULL CHECK (monto_total_reponer >= 0),
    estado_pago estado_pago_pasajes_enum DEFAULT 'PENDIENTE_FIRMA' NOT NULL,
    fecha_pago DATE,
    -- Enlace Cloudflare R2 con la planilla individual firmada físicamente de 'Recibí Conforme'
    recibi_conforme_firmado_url VARCHAR(1000),
    CONSTRAINT uq_liquidacion_asignacion_mes_anio UNIQUE (id_asignacion, mes, anio)
);

-- ====================================================================
-- 18. TABLA: REPORTES_SEMAFORO (P-19: Evaluación cualitativa mensual del Catolíder)
-- ====================================================================
CREATE TABLE reportes_semaforo (
    id SERIAL PRIMARY KEY,
    id_asignacion INT NOT NULL REFERENCES asignaciones_ubicacion(id) ON DELETE CASCADE,
    mes VARCHAR(50) NOT NULL,
    anio INT NOT NULL CHECK (anio >= 2020),
    color_semaforo color_semaforo_enum NOT NULL,
    observaciones_desempeno TEXT,
    notificar_abandono BOOLEAN DEFAULT FALSE NOT NULL,
    catolider_evaluador_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
    CONSTRAINT uq_reporte_asignacion_mes_anio UNIQUE (id_asignacion, mes, anio)
);

-- ====================================================================
-- 19. TABLA: PREMIOS_HISTORICOS (P-20: Podio y reconocimientos Base Madre)
-- ====================================================================
CREATE TABLE premios_historicos (
    id SERIAL PRIMARY KEY,
    id_usuario INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    semestre_id INT NOT NULL REFERENCES semestres(id) ON DELETE RESTRICT,
    proyecto_id INT REFERENCES proyectos_receptores(id) ON DELETE SET NULL,
    nombre_premio VARCHAR(150) NOT NULL,                      -- Ej: 'Catovoluntario Destacado', 'Beca Misión Carmen Pampa'
    categoria VARCHAR(100),                                   -- Ej: 'Liderazgo en Campo', 'Puntualidad y Compromiso'
    descripcion TEXT NOT NULL
);

-- ====================================================================
-- 20. TABLA: EVALUACIONES_PROYECTOS_RECEPTORES (P-21: Cierre y feedback libre)
-- ====================================================================
CREATE TABLE evaluaciones_proyectos_receptores (
    id SERIAL PRIMARY KEY,
    proyecto_id INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE CASCADE,
    semestre_id INT REFERENCES semestres(id) ON DELETE RESTRICT,
    semestre VARCHAR(20) NOT NULL DEFAULT '2/2026',
    voluntarios_recibidos INT DEFAULT 0 NOT NULL,
    voluntarios_culminados INT DEFAULT 0 NOT NULL,
    calificacion_grupo INT CHECK (calificacion_grupo BETWEEN 1 AND 5),
    calificacion_catolider INT CHECK (calificacion_catolider BETWEEN 1 AND 5),
    solicita_continuidad_convenio BOOLEAN DEFAULT TRUE NOT NULL,
    cupos_solicitados_proximo_semestre INT DEFAULT 20 NOT NULL,
    -- Bloque 4 libre solicitado para evitar informes físicos largos
    bloque4_observaciones_sugerencias_libres TEXT NOT NULL,
    nombre_responsable_llenado VARCHAR(150) NOT NULL,
    cargo_responsable VARCHAR(100),
    -- Enlace Cloudflare R2 opcional si la institución adjunta un acta firmada
    documento_respaldo_url VARCHAR(1000),
    fecha_evaluacion DATE DEFAULT CURRENT_DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_evaluacion_proyecto_semestre UNIQUE (proyecto_id, semestre_id)
);
CREATE INDEX idx_evaluaciones_proyecto_gestion ON evaluaciones_proyectos_receptores (proyecto_id, semestre);

-- ====================================================================
-- 21. TABLA: NOTIFICACIONES_SISTEMA (Alertas internas y movimientos)
-- ====================================================================
CREATE TABLE notificaciones_sistema (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    titulo VARCHAR(150) NOT NULL,
    mensaje TEXT NOT NULL,
    tipo VARCHAR(50) DEFAULT 'INFO' NOT NULL,                 -- 'INFO', 'ALERTA', 'REASIGNACION', 'DOCUMENTO_OBSERVADO'
    leida BOOLEAN DEFAULT FALSE NOT NULL,
    enlace_destino VARCHAR(255),
    semestre VARCHAR(20),
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE INDEX idx_notificaciones_usuario_gestion
    ON notificaciones_sistema (user_id, semestre, id);

-- ====================================================================
-- 22. TABLA: CERTIFICADOS_FUNDACION (P-21 / Receptor: Subida de certificados PDF por instituciones)
-- ====================================================================
CREATE TABLE certificados_fundacion (
    id SERIAL PRIMARY KEY,
    id_proyecto INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE CASCADE,
    id_usuario INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    semestre VARCHAR(20) NOT NULL DEFAULT '2/2026',
    url_pdf VARCHAR(1000) NOT NULL,
    nombre_archivo VARCHAR(255) NOT NULL,
    subido_por INT REFERENCES usuarios(id) ON DELETE SET NULL,
    observaciones TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT uq_certificado_fundacion_proyecto_usuario_semestre UNIQUE (id_proyecto, id_usuario, semestre)
);
CREATE INDEX idx_certificados_fundacion_proyecto_semestre ON certificados_fundacion (id_proyecto, semestre);
CREATE INDEX idx_certificados_fundacion_usuario ON certificados_fundacion (id_usuario);

-- Solicitudes y certificados firmados de Pastoral (P-21)
CREATE TABLE solicitudes_certificados (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    semestre VARCHAR(20) NOT NULL,
    proyecto_id INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE RESTRICT,
    estado VARCHAR(12) NOT NULL DEFAULT 'SOLICITADO',
    certificado_pdf_url VARCHAR(1000),
    fecha_solicitud TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_emision TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_solicitud_certificado_estado CHECK (
        (estado = 'SOLICITADO' AND certificado_pdf_url IS NULL AND fecha_emision IS NULL)
        OR (estado = 'EMITIDO' AND certificado_pdf_url IS NOT NULL AND fecha_emision IS NOT NULL)
    ),
    CONSTRAINT uq_solicitud_certificado UNIQUE (usuario_id, semestre, proyecto_id)
);
CREATE INDEX IF NOT EXISTS idx_solicitudes_certificados_gestion ON solicitudes_certificados (semestre, estado);

-- ====================================================================
-- 23. TRIGGERS AUTOMÁTICOS
-- ====================================================================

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

-- ====================================================================
-- 23. ÍNDICES ESTRATÉGICOS PARA CONSULTAS Y FILTROS RÁPIDOS
-- ====================================================================
CREATE INDEX idx_usuarios_email ON usuarios(email);
CREATE INDEX idx_usuarios_ci ON usuarios(ci);
CREATE INDEX idx_usuarios_rol ON usuarios(rol);

CREATE INDEX idx_instituciones_nombre ON instituciones(LOWER(nombre));
CREATE INDEX idx_proyectos_supervisor ON proyectos_receptores(usuario_supervisor_id);
CREATE INDEX idx_proyectos_institucion_semestre ON proyectos_receptores(id_institucion, semestre);

CREATE INDEX idx_postulaciones_codigo ON postulaciones(codigo_postulacion);
CREATE INDEX idx_postulaciones_semestre ON postulaciones(semestre_id);
CREATE INDEX idx_postulaciones_estado ON postulaciones(estado_postulacion);
CREATE INDEX idx_postulaciones_carrera ON postulaciones(carrera);

CREATE INDEX idx_asignaciones_proyecto ON asignaciones_ubicacion(id_proyecto);
CREATE INDEX idx_asignaciones_semestre ON asignaciones_ubicacion(semestre);
CREATE INDEX idx_asignaciones_habilitado ON asignaciones_ubicacion(habilitado_campo);
CREATE INDEX idx_historial_reasig_asignacion ON historial_reasignaciones(id_asignacion);
CREATE INDEX idx_historial_reasig_semestre ON historial_reasignaciones(semestre);
CREATE INDEX idx_notif_mov_destinatario ON notificaciones_movimiento(id_usuario_destinatario, leido);

CREATE INDEX idx_asistencias_asignacion ON registros_asistencia(id_asignacion);
CREATE INDEX idx_asistencias_fecha ON registros_asistencia(fecha);
CREATE INDEX idx_asistencias_estado ON registros_asistencia(estado_aprobacion);

CREATE INDEX idx_semaforo_asignacion ON reportes_semaforo(id_asignacion);
CREATE INDEX idx_semaforo_color ON reportes_semaforo(color_semaforo);

CREATE INDEX idx_documentos_usuario ON documentos_voluntario(user_id);
CREATE INDEX idx_documentos_estado ON documentos_voluntario(estado);
CREATE INDEX idx_documentos_usuario_gestion_tipo ON documentos_voluntario(user_id, semestre, tipo_documento);
CREATE INDEX idx_documentos_gestion_envio ON documentos_voluntario(semestre, enviado_revision_en);

-- ====================================================================
-- 23-B. ALINEACIÓN CON ENTIDADES Y MÓDULO M06 (Asistencia, Pasajes y Portal)
--       Equivalente exacto de las migraciones 1795392000002 y 1795392000003.
--       Idempotente: puede ejecutarse aunque las migraciones ya se hayan corrido.
-- ====================================================================
-- AlinearEsquemaConEntidades1795392000002
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'asignaciones_ubicacion_estado_enum') THEN
    CREATE TYPE "asignaciones_ubicacion_estado_enum" AS ENUM ('Activo', 'Reasignado', 'Retirado', 'Abandono');
  END IF;
END $$;;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'asistencias_induccion_estado_induccion_enum') THEN
    CREATE TYPE "asistencias_induccion_estado_induccion_enum" AS ENUM ('COMPLETADA', 'EN_PROCESO', 'PENDIENTE', 'REPROGRAMAR');
  END IF;
END $$;;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notificaciones_movimiento_tipo_notificacion_enum') THEN
    CREATE TYPE "notificaciones_movimiento_tipo_notificacion_enum" AS ENUM ('ALTA_UBICACION', 'BAJA_UBICACION', 'BAJA_CATOLIDER', 'ALTA_CATOLIDER', 'REASIGNACION_VOLUNTARIO');
  END IF;
END $$;;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'motivo_traslado_enum') THEN
    CREATE TYPE "motivo_traslado_enum" AS ENUM ('CRUCE_MATERIAS_UNIVERSITARIAS', 'DIFICULTAD_TRANSPORTE_DISTANCIA', 'SOLICITUD_SUPERVISOR_CENTRO', 'INCOMPATIBILIDAD_PERFIL', 'OTRO_JUSTIFICADO');
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_relacion_ucb_enum') THEN
    ALTER TYPE "tipo_relacion_ucb_enum" ADD VALUE IF NOT EXISTS 'Familiar de personal UCB';
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'tipo_relacion_ucb_enum') THEN
    ALTER TYPE "tipo_relacion_ucb_enum" ADD VALUE IF NOT EXISTS 'Externo autorizado';
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'postulaciones_tipo_relacion_ucb_enum') THEN
    ALTER TYPE "postulaciones_tipo_relacion_ucb_enum" ADD VALUE IF NOT EXISTS 'Familiar de personal UCB';
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'postulaciones_tipo_relacion_ucb_enum') THEN
    ALTER TYPE "postulaciones_tipo_relacion_ucb_enum" ADD VALUE IF NOT EXISTS 'Externo autorizado';
  END IF;
END $$;;

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "proyectos_receptores" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "proyectos_receptores" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "reportes_semaforo" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "reportes_semaforo" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "asignaciones_ubicacion" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "asignaciones_ubicacion" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "registros_asistencia" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "registros_asistencia" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "sesiones_induccion" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "sesiones_induccion" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "asistencias_induccion" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "asistencias_induccion" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "documentos_voluntario" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "documentos_voluntario" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "evaluaciones_proyectos_receptores" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "evaluaciones_proyectos_receptores" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "premios_historicos" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "premios_historicos" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "semestre" character varying(20) NOT NULL DEFAULT '2/2026';

ALTER TABLE "asignaciones_ubicacion" ADD COLUMN IF NOT EXISTS "semestre" character varying(20) NOT NULL DEFAULT '2/2026';

ALTER TABLE "sesiones_induccion" ADD COLUMN IF NOT EXISTS "semestre" character varying(20) NOT NULL DEFAULT '2/2026';

ALTER TABLE "documentos_voluntario" ADD COLUMN IF NOT EXISTS "semestre" character varying(20) NOT NULL DEFAULT '2/2026';

ALTER TABLE "evaluaciones_proyectos_receptores" ADD COLUMN IF NOT EXISTS "semestre" character varying(20) NOT NULL DEFAULT '2/2026';

ALTER TABLE "premios_historicos" ADD COLUMN IF NOT EXISTS "semestre" character varying(20) NOT NULL DEFAULT '2/2026';

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "nombres" character varying(100);

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "primer_apellido" character varying(100);

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "segundo_apellido" character varying(100);

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "ci" character varying(20);

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "complemento" character varying(10);

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "expedido" character varying(10) NOT NULL DEFAULT 'LP';

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "celular" character varying(20);

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "correo_electronico" character varying(150);

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "experiencia_voluntariado_previa" boolean NOT NULL DEFAULT false;

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "habilidades_destacadas" jsonb DEFAULT '[]';

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "conocimiento_computacion" boolean NOT NULL DEFAULT false;

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "requiere_autorizacion_padres" boolean NOT NULL DEFAULT false;

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "autorizacion_padres_confirmada" boolean NOT NULL DEFAULT false;

ALTER TABLE "postulaciones" ADD COLUMN IF NOT EXISTS "compromiso_aceptado" boolean NOT NULL DEFAULT true;

ALTER TABLE "proyectos_receptores" ADD COLUMN IF NOT EXISTS "correo" character varying(150) DEFAULT 'centro@pastoral.ucb.edu.bo';

ALTER TABLE "asignaciones_ubicacion" ADD COLUMN IF NOT EXISTS "estado" "asignaciones_ubicacion_estado_enum" NOT NULL DEFAULT 'Activo';

ALTER TABLE "sesiones_induccion" ADD COLUMN IF NOT EXISTS "proyecto_id" integer;

ALTER TABLE "asistencias_induccion" ADD COLUMN IF NOT EXISTS "fecha_charla" date;

ALTER TABLE "asistencias_induccion" ADD COLUMN IF NOT EXISTS "recorrido_sitio" character varying(100);

ALTER TABLE "asistencias_induccion" ADD COLUMN IF NOT EXISTS "estado_induccion" "asistencias_induccion_estado_induccion_enum" NOT NULL DEFAULT 'PENDIENTE';

ALTER TABLE "asistencias_induccion" ADD COLUMN IF NOT EXISTS "observaciones" text;

ALTER TABLE "documentos_voluntario" ADD COLUMN IF NOT EXISTS "id_poliza" character varying(50);

ALTER TABLE "documentos_voluntario" ADD COLUMN IF NOT EXISTS "numero_certificado" character varying(50);

ALTER TABLE "documentos_voluntario" ADD COLUMN IF NOT EXISTS "asegurado" character varying(150);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'postulaciones' AND column_name = 'semestre_id') THEN
    ALTER TABLE "postulaciones" ALTER COLUMN "semestre_id" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'postulaciones' AND column_name = 'user_id') THEN
    ALTER TABLE "postulaciones" ALTER COLUMN "user_id" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'postulaciones' AND column_name = 'poblaciones_interes') THEN
    ALTER TABLE "postulaciones" ALTER COLUMN "poblaciones_interes" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'asignaciones_ubicacion' AND column_name = 'semestre_id') THEN
    ALTER TABLE "asignaciones_ubicacion" ALTER COLUMN "semestre_id" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'documentos_voluntario' AND column_name = 'semestre_id') THEN
    ALTER TABLE "documentos_voluntario" ALTER COLUMN "semestre_id" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'evaluaciones_proyectos_receptores' AND column_name = 'semestre_id') THEN
    ALTER TABLE "evaluaciones_proyectos_receptores" ALTER COLUMN "semestre_id" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'sesiones_induccion' AND column_name = 'semestre_id') THEN
    ALTER TABLE "sesiones_induccion" ALTER COLUMN "semestre_id" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'premios_historicos' AND column_name = 'semestre_id') THEN
    ALTER TABLE "premios_historicos" ALTER COLUMN "semestre_id" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'registros_asistencia' AND column_name = 'tareas_realizadas') THEN
    ALTER TABLE "registros_asistencia" ALTER COLUMN "tareas_realizadas" DROP NOT NULL;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'postulaciones'
               AND column_name = 'tres_palabras_personalidad' AND data_type NOT IN ('jsonb', 'json')) THEN
    ALTER TABLE "postulaciones" ALTER COLUMN "tres_palabras_personalidad" DROP DEFAULT;
    ALTER TABLE "postulaciones" ALTER COLUMN "tres_palabras_personalidad" TYPE jsonb USING (
      CASE
        WHEN "tres_palabras_personalidad" IS NULL OR btrim("tres_palabras_personalidad") = '' THEN '[]'::jsonb
        WHEN btrim("tres_palabras_personalidad") LIKE '[%' THEN "tres_palabras_personalidad"::jsonb
        ELSE to_jsonb(regexp_split_to_array(btrim("tres_palabras_personalidad"), '\s*[,;]\s*'))
      END
    );
    ALTER TABLE "postulaciones" ALTER COLUMN "tres_palabras_personalidad" SET DEFAULT '[]'::jsonb;
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'postulaciones'
               AND column_name = 'poblaciones_interes' AND data_type NOT IN ('jsonb', 'json')) THEN
    ALTER TABLE "postulaciones" ALTER COLUMN "poblaciones_interes" DROP DEFAULT;
    ALTER TABLE "postulaciones" ALTER COLUMN "poblaciones_interes" TYPE jsonb USING (
      CASE
        WHEN "poblaciones_interes" IS NULL OR btrim("poblaciones_interes") = '' THEN '[]'::jsonb
        WHEN btrim("poblaciones_interes") LIKE '[%' THEN "poblaciones_interes"::jsonb
        ELSE to_jsonb(regexp_split_to_array(btrim("poblaciones_interes"), '\s*[,;]\s*'))
      END
    );
    ALTER TABLE "postulaciones" ALTER COLUMN "poblaciones_interes" SET DEFAULT '[]'::jsonb;
  END IF;
END $$;;

CREATE TABLE IF NOT EXISTS "historial_reasignaciones" (
  "id_historial" SERIAL NOT NULL,
  "id_asignacion" integer NOT NULL,
  "id_usuario" integer NOT NULL,
  "id_proyecto_origen" integer NOT NULL,
  "id_proyecto_destino" integer NOT NULL,
  "motivo_traslado" "motivo_traslado_enum" NOT NULL,
  "fecha_efectiva" TIMESTAMP WITH TIME ZONE NOT NULL,
  "observaciones" text,
  "registrado_por_id" integer,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "PK_historial_reasignaciones" PRIMARY KEY ("id_historial")
);

CREATE TABLE IF NOT EXISTS "notificaciones_movimiento" (
  "id_notificacion" SERIAL NOT NULL,
  "id_usuario_destinatario" integer NOT NULL,
  "rol_destinatario" character varying(50) NOT NULL,
  "tipo_notificacion" "notificaciones_movimiento_tipo_notificacion_enum" NOT NULL,
  "id_asignacion" integer,
  "id_proyecto" integer,
  "titulo" character varying(200) NOT NULL,
  "mensaje" text NOT NULL,
  "leido" boolean NOT NULL DEFAULT false,
  "fecha_envio" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT "PK_notificaciones_movimiento" PRIMARY KEY ("id_notificacion")
);

CREATE INDEX IF NOT EXISTS "idx_notif_mov_destinatario" ON "notificaciones_movimiento" ("id_usuario_destinatario", "leido");

CREATE INDEX IF NOT EXISTS "idx_historial_reasig_asignacion" ON "historial_reasignaciones" ("id_asignacion");

-- ModuloAsistenciaPasajes1795392000003
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'estado_asistencia_enum') THEN
    CREATE TYPE "estado_asistencia_enum" AS ENUM ('REGISTRADO', 'APROBADO_CATOLIDER', 'OBSERVADO_CATOLIDER', 'CONCILIADO_PASTORAL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'estado_pago_pasajes_enum') THEN
    CREATE TYPE "estado_pago_pasajes_enum" AS ENUM ('PENDIENTE_FIRMA', 'FIRMADO_RECIBI_CONFORME', 'DESEMBOLSADO');
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'registros_asistencia' AND column_name = 'estado_aprobacion'
               AND data_type = 'character varying') THEN
    UPDATE registros_asistencia SET estado_aprobacion = CASE estado_aprobacion
      WHEN 'Registrado' THEN 'REGISTRADO'
      WHEN 'Aprobado_Catolider' THEN 'APROBADO_CATOLIDER'
      WHEN 'Observado_Catolider' THEN 'OBSERVADO_CATOLIDER'
      WHEN 'Conciliado' THEN 'CONCILIADO_PASTORAL'
      ELSE estado_aprobacion END;
    ALTER TABLE registros_asistencia ALTER COLUMN estado_aprobacion DROP DEFAULT;
    ALTER TABLE registros_asistencia ALTER COLUMN estado_aprobacion
      TYPE "estado_asistencia_enum" USING estado_aprobacion::"estado_asistencia_enum";
    ALTER TABLE registros_asistencia ALTER COLUMN estado_aprobacion SET DEFAULT 'REGISTRADO';
  END IF;
END $$;;

CREATE TABLE IF NOT EXISTS "actividades_emergentes" (
  "id" SERIAL PRIMARY KEY,
  "nombre" character varying(200) NOT NULL,
  "descripcion" text,
  "lugar" character varying(200),
  "fecha" date NOT NULL,
  "hora_inicio" time NOT NULL,
  "hora_fin" time NOT NULL,
  "horas_otorgadas" numeric(5,2) NOT NULL CHECK ("horas_otorgadas" > 0),
  "genera_pasaje" boolean NOT NULL DEFAULT false,
  "cupo_maximo" integer,
  "semestre" character varying(20) NOT NULL DEFAULT '2/2026',
  "activa" boolean NOT NULL DEFAULT true,
  "creado_por" integer REFERENCES usuarios(id) ON DELETE SET NULL,
  "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE "registros_asistencia" ADD COLUMN IF NOT EXISTS "tipo_actividad" character varying(20) NOT NULL DEFAULT 'PRESENCIAL';

ALTER TABLE "registros_asistencia" ADD COLUMN IF NOT EXISTS "genera_pasaje" boolean NOT NULL DEFAULT true;

ALTER TABLE "registros_asistencia" ADD COLUMN IF NOT EXISTS "id_actividad_emergente" integer REFERENCES actividades_emergentes(id) ON DELETE SET NULL;

ALTER TABLE "registros_asistencia" ADD COLUMN IF NOT EXISTS "conciliado_en_planilla" boolean NOT NULL DEFAULT false;

ALTER TABLE "registros_asistencia" ADD COLUMN IF NOT EXISTS "registrado_por_id" integer;

ALTER TABLE "registros_asistencia" ADD COLUMN IF NOT EXISTS "fecha_aprobacion" TIMESTAMP WITH TIME ZONE;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_asistencia_tipo_actividad') THEN
    ALTER TABLE registros_asistencia ADD CONSTRAINT chk_asistencia_tipo_actividad
      CHECK (tipo_actividad IN ('PRESENCIAL', 'NO_PRESENCIAL', 'EMERGENTE'));
  END IF;
END $$;;

CREATE INDEX IF NOT EXISTS "idx_asistencia_asignacion_fecha" ON "registros_asistencia" ("id_asignacion", "fecha");

CREATE UNIQUE INDEX IF NOT EXISTS "uq_asistencia_emergente"
  ON "registros_asistencia" ("id_asignacion", "id_actividad_emergente")
  WHERE "id_actividad_emergente" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "conciliaciones_mensuales_supervisor" (
  "id" SERIAL PRIMARY KEY,
  "proyecto_id" integer NOT NULL REFERENCES proyectos_receptores(id) ON DELETE CASCADE,
  "mes" integer NOT NULL CHECK ("mes" BETWEEN 1 AND 12),
  "anio" integer NOT NULL CHECK ("anio" >= 2020),
  "reporte_firmas_supervisor_url" character varying(1000),
  "total_voluntarios_reportados" integer NOT NULL DEFAULT 0,
  "total_dias_asistidos" integer NOT NULL DEFAULT 0,
  "monto_total_pasajes" numeric(10,2) NOT NULL DEFAULT 0,
  "conciliado_por" integer REFERENCES usuarios(id) ON DELETE SET NULL,
  "fecha_conciliacion" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE "conciliaciones_mensuales_supervisor" ADD COLUMN IF NOT EXISTS "semestre" character varying(20) NOT NULL DEFAULT '2/2026';

ALTER TABLE "conciliaciones_mensuales_supervisor" ADD COLUMN IF NOT EXISTS "observaciones" text;

ALTER TABLE "conciliaciones_mensuales_supervisor" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "conciliaciones_mensuales_supervisor" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'conciliaciones_mensuales_supervisor' AND column_name = 'semestre_id') THEN
    ALTER TABLE "conciliaciones_mensuales_supervisor" ALTER COLUMN "semestre_id" DROP NOT NULL;
  END IF;
END $$;;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_conciliacion_proyecto_mes"
  ON "conciliaciones_mensuales_supervisor" ("proyecto_id", "mes", "anio");

CREATE TABLE IF NOT EXISTS "liquidaciones_pasajes" (
  "id" SERIAL PRIMARY KEY,
  "id_asignacion" integer NOT NULL REFERENCES asignaciones_ubicacion(id) ON DELETE CASCADE,
  "mes" integer NOT NULL CHECK ("mes" BETWEEN 1 AND 12),
  "anio" integer NOT NULL CHECK ("anio" >= 2020),
  "dias_presenciales_asistidos" integer NOT NULL DEFAULT 0,
  "tarifa_diaria_aplicada" numeric(10,2) NOT NULL,
  "monto_total_reponer" numeric(10,2) NOT NULL,
  "estado_pago" "estado_pago_pasajes_enum" NOT NULL DEFAULT 'PENDIENTE_FIRMA',
  "fecha_pago" date,
  "recibi_conforme_firmado_url" character varying(1000),
  CONSTRAINT "uq_liquidacion_asignacion_mes_anio" UNIQUE ("id_asignacion", "mes", "anio")
);

ALTER TABLE "liquidaciones_pasajes" ADD COLUMN IF NOT EXISTS "horas_presenciales" numeric(6,2) NOT NULL DEFAULT 0;

ALTER TABLE "liquidaciones_pasajes" ADD COLUMN IF NOT EXISTS "id_conciliacion" integer REFERENCES conciliaciones_mensuales_supervisor(id) ON DELETE SET NULL;

ALTER TABLE "liquidaciones_pasajes" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

ALTER TABLE "liquidaciones_pasajes" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();

-- Modulo05HorariosYModalidadAsistencia1795392000013
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'modalidad_asistencia_enum') THEN
    CREATE TYPE "modalidad_asistencia_enum" AS ENUM ('DIGITAL', 'MANUAL');
  END IF;
END $$;;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'asignaciones_ubicacion_estado_enum') THEN
    ALTER TYPE "asignaciones_ubicacion_estado_enum" ADD VALUE IF NOT EXISTS 'Abandono';
  END IF;
END $$;;

ALTER TABLE "proyectos_receptores" ADD COLUMN IF NOT EXISTS "horarios_disponibles" jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "proyectos_receptores" ADD COLUMN IF NOT EXISTS "modalidad_asistencia" "modalidad_asistencia_enum" NOT NULL DEFAULT 'DIGITAL';
ALTER TABLE "asignaciones_ubicacion" ADD COLUMN IF NOT EXISTS "motivo_baja" text;
ALTER TABLE "asignaciones_ubicacion" ADD COLUMN IF NOT EXISTS "observaciones_baja" text;
ALTER TABLE "asignaciones_ubicacion" ADD COLUMN IF NOT EXISTS "fecha_baja" TIMESTAMP WITH TIME ZONE;
ALTER TABLE "asignaciones_ubicacion" ADD COLUMN IF NOT EXISTS "baja_registrada_por_id" integer REFERENCES "usuarios"("id") ON DELETE SET NULL;

-- ====================================================================
-- 24. DATOS SEMILLA INICIALES
-- ====================================================================

-- Usuario Administrador Pastoral: Leonardo Delgado (Password: Password123!)
INSERT INTO usuarios (
    ci,
    ci_complemento,
    ci_expedido,
    email,
    password_hash,
    nombres,
    primer_apellido,
    segundo_apellido,
    rol,
    telefono,
    carrera,
    semestre_ingreso,
    activo
) VALUES (
    '7399361',
    NULL,
    'LP',
    'leonardo.delgado.medrano@gmail.com',
    '$2b$10$JyiGI04psZwWVKCfvwsH6OsACcbWafNYWLPK1fLjxDUtg0dpOwaz.',
    'Leonardo',
    'Delgado',
    'Medrano',
    'ADMIN_PASTORAL',
    '71523489',
    'Pastoral Universitaria',
    '2/2026',
    TRUE
)
ON CONFLICT (email) DO UPDATE 
SET rol = 'ADMIN_PASTORAL',
    ci = '7399361',
    ci_expedido = 'LP',
    password_hash = '$2b$10$JyiGI04psZwWVKCfvwsH6OsACcbWafNYWLPK1fLjxDUtg0dpOwaz.',
    nombres = 'Leonardo',
    primer_apellido = 'Delgado',
    segundo_apellido = 'Medrano',
    activo = TRUE;

-- Instituciones y Proyectos Receptores iniciales (Gestión 2/2026, tarifas fijas en Bs)
INSERT INTO instituciones (nombre, direccion_exacta, macrodistrito_zona, nombre_supervisor_centro, telefono_contacto, correo, fecha_inicio_convenio, fecha_fin_convenio, activo)
SELECT v.nombre, v.direccion_exacta, v.macrodistrito_zona, v.nombre_supervisor_centro, v.telefono_contacto, v.correo, v.fecha_inicio::date, v.fecha_fin::date, TRUE
FROM (VALUES
    ('Hogar de Niños San José', 'Av. Buenos Aires Nro. 1420, esq. Max Paredes', 'Cotahuma', 'Hna. Teresa Morales', '2491028', 'hogar.sanjose@pastoral.ucb.edu.bo', '2026-02-01', '2026-12-31'),
    ('Centro de Acogida San Ramón', 'Calle 18 Nro. 300, Urb. Las Retamas', 'Sur - Achumani', 'Lic. Gonzalo Fernández', '2793041', 'sanramon.achumani@pastoral.ucb.edu.bo', '2026-02-01', '2026-12-31'),
    ('Comedor Popular San Francisco de Asís', 'Plaza San Francisco, Calle Sagárnaga s/n', 'Centro', 'Fray Javier Alarcón', '2310492', 'comedor.sanfrancisco@pastoral.ucb.edu.bo', '2026-02-01', '2026-12-31'),
    ('Centro Infantil Comunitario Virgen de Copacabana', 'Av. Naciones Unidas Nro. 850, parada 3', 'Max Paredes - Munaypata', 'Prof. Martha Quisbert', '2456781', 'infantil.munaypata@pastoral.ucb.edu.bo', '2026-02-01', '2026-12-31'),
    ('Fe y Alegría Alto Pampahasi', 'Sector Samapa, Calle 4 Nro. 52', 'San Antonio - Alto Pampahasi', 'Lic. René Cárdenas', '2234091', 'feyalegria.pampahasi@pastoral.ucb.edu.bo', '2026-02-01', '2026-12-31'),
    ('Hospital del Niño', 'Calle Claudio Sanjinés s/n, Miraflores', 'Centro - Miraflores', 'Lic. Beatriz Condori', '2228394', 'ludica.hospdelnino@pastoral.ucb.edu.bo', '2026-02-01', '2026-12-31'),
    ('Aldeas Infantiles SOS Mallasa', 'Av. Hernán Siles Zuazo Nro. 410', 'Mallasa', 'Lic. Claudia Beltrán', '2748192', 'aldeas.mallasa@pastoral.ucb.edu.bo', '2026-02-01', '2026-12-31'),
    ('Centro de Acogida Refugio de Esperanza', 'Av. Las Américas Nro. 670, Villa Fátima', 'Periférica - Villa Fátima', 'Hna. Rosario Apaza', '2214902', 'refugio.esperanza@pastoral.ucb.edu.bo', '2026-02-01', '2026-12-31')
) AS v(nombre, direccion_exacta, macrodistrito_zona, nombre_supervisor_centro, telefono_contacto, correo, fecha_inicio, fecha_fin)
WHERE NOT EXISTS (
    SELECT 1 FROM instituciones i WHERE LOWER(i.nombre) = LOWER(v.nombre)
);

INSERT INTO proyectos_receptores (
    id_institucion, semestre, nombre_proyecto, direccion_exacta, macrodistrito_zona,
    supervisor_nombre, supervisor_telefono, correo, fecha_inicio_convenio, fecha_fin_convenio,
    poblacion_objetivo, actividades_semestre_actual, monto_pasaje_por_dia, cupo_maximo, cupo_ocupado, activo
)
SELECT
    i.id, '2/2026', p.nombre_proyecto, i.direccion_exacta, i.macrodistrito_zona,
    i.nombre_supervisor_centro, i.telefono_contacto, i.correo, i.fecha_inicio_convenio, i.fecha_fin_convenio,
    p.poblacion_objetivo, p.actividades_semestre_actual, p.monto_pasaje_por_dia, p.cupo_maximo, 0, TRUE
FROM (VALUES
    ('Hogar de Niños San José', 'Hogar de Niños San José', 'Niños y niñas en situación de acogida temporal (4 a 12 años)', 'Refuerzo escolar matutino, talleres de psicomotricidad y dinámicas lúdicas de integración', 10.00, 15),
    ('Centro de Acogida San Ramón', 'Centro de Acogida San Ramón', 'Adultos mayores en residencia permanente', 'Acompañamiento afectivo, talleres de estimulación cognitiva, lectura guiada y paseos asistidos', 15.00, 20),
    ('Comedor Popular San Francisco de Asís', 'Comedor Popular San Francisco de Asís', 'Personas en situación de vulnerabilidad extrema y personas adultas mayores', 'Apoyo en preparación y distribución de raciones alimentarias, registro de beneficiarios y contención fraterna', 10.00, 12),
    ('Centro Infantil Comunitario Virgen de Copacabana', 'Centro Infantil Comunitario Virgen de Copacabana', 'Primera infancia (hijos e hijas de comerciantes gremiales)', 'Estimulación temprana, talleres de higiene dental, apoyo nutricional y juegos didácticos', 12.00, 18),
    ('Fe y Alegría Alto Pampahasi', 'Centro de Apoyo Escolar Fe y Alegría Alto Pampahasi', 'Estudiantes de primaria y secundaria de la ladera este', 'Tutorías en matemáticas, física y lenguaje; biblioteca comunitaria y talleres vocacionales', 20.00, 16),
    ('Hospital del Niño', 'Hospital del Niño - Área Lúdica Pastoral', 'Pacientes pediátricos en internación prolongada', 'Pedagogía hospitalaria, lectura de cuentos en sala, musicoterapia y apoyo emocional a padres', 10.00, 10),
    ('Aldeas Infantiles SOS Mallasa', 'Aldeas Infantiles SOS - Programa Familiar Mallasa', 'Familias y adolescentes en proceso de vida independiente', 'Orientación para el empleo, habilidades para la vida, acompañamiento en tareas y talleres artísticos', 20.00, 14),
    ('Centro de Acogida Refugio de Esperanza', 'Centro de Acogida Refugio de Esperanza', 'Madres adolescentes y niños en primera infancia', 'Cuidado infantil mientras las madres estudian, talleres de computación básica y costura comunitaria', 12.00, 15)
) AS p(institucion_nombre, nombre_proyecto, poblacion_objetivo, actividades_semestre_actual, monto_pasaje_por_dia, cupo_maximo)
JOIN instituciones i ON LOWER(i.nombre) = LOWER(p.institucion_nombre)
WHERE NOT EXISTS (
    SELECT 1 FROM proyectos_receptores pr
    WHERE LOWER(pr.nombre_proyecto) = LOWER(p.nombre_proyecto) AND pr.semestre = '2/2026'
);

-- Semestre / Gestión inicial con convocatoria configurada
INSERT INTO semestres (
    codigo,
    nombre,
    fecha_inicio,
    fecha_fin,
    fecha_inicio_convocatoria,
    fecha_fin_convocatoria,
    convocatoria_activa,
    activo
)
SELECT
    '2/2026',
    'Gestión Semestre 2/2026',
    '2026-08-01',
    '2026-12-20',
    '2026-07-15',
    '2026-12-15',
    TRUE,
    TRUE
WHERE NOT EXISTS (
    SELECT 1 FROM semestres WHERE codigo = '2/2026'
);

