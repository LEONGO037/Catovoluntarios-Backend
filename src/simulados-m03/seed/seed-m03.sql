-- ====================================================================
-- ⚠ TEMPORAL (M03) — DATOS DE PRUEBA SOLO PARA DESARROLLO LOCAL
-- Ejecutar DESPUÉS de init.sql y de `npm run migration:run`.
-- Todos los datos son ficticios. Contraseña de todos: Password123!
-- No es una migración: no ejecutar en bases compartidas ni en producción.
-- Sin ids fijos: convive con los datos semilla de init.sql y puede
-- ejecutarse más de una vez sin duplicar filas.
-- ====================================================================
BEGIN;

-- Gestión de prueba (se reutiliza si init.sql ya la creó)
INSERT INTO semestres (codigo, nombre, fecha_inicio, fecha_fin, activo)
SELECT '2/2026', 'Gestión Semestre 2/2026', DATE '2026-08-01', DATE '2026-12-20', TRUE
WHERE NOT EXISTS (SELECT 1 FROM semestres WHERE codigo = '2/2026');

INSERT INTO usuarios (ci, email, password_hash, nombres, primer_apellido, segundo_apellido, rol, carrera)
VALUES
  ('1000001', 'admin.m03@example.com',       crypt('Password123!', gen_salt('bf', 10)), 'Admin',      'Prueba',      NULL,   'ADMIN_PASTORAL', NULL),
  ('1000002', 'catolider1.m03@example.com',  crypt('Password123!', gen_salt('bf', 10)), 'Catolíder',  'Prueba Uno',  NULL,   'CATOLIDER',      'Ingeniería de Sistemas'),
  ('1000003', 'catolider2.m03@example.com',  crypt('Password123!', gen_salt('bf', 10)), 'Catolíder',  'Prueba Dos',  NULL,   'CATOLIDER',      'Psicología'),
  ('1000004', 'postulante1.m03@example.com', crypt('Password123!', gen_salt('bf', 10)), 'Postulante', 'Prueba Uno',  'Test', 'POSTULANTE',     'Medicina'),
  ('1000005', 'postulante2.m03@example.com', crypt('Password123!', gen_salt('bf', 10)), 'Postulante', 'Prueba Dos',  'Test', 'POSTULANTE',     'Derecho'),
  ('1000006', 'postulante3.m03@example.com', crypt('Password123!', gen_salt('bf', 10)), 'Postulante', 'Prueba Tres', 'Test', 'POSTULANTE',     'Arquitectura')
ON CONFLICT (email) DO NOTHING;

INSERT INTO catolideres_semestre (user_id, semestre_id)
SELECT u.id, s.id
  FROM usuarios u CROSS JOIN semestres s
 WHERE u.email IN ('catolider1.m03@example.com', 'catolider2.m03@example.com')
   AND s.codigo = '2/2026'
ON CONFLICT (user_id, semestre_id) DO NOTHING;

INSERT INTO proyectos_receptores
  (semestre, nombre_proyecto, direccion_exacta, supervisor_nombre, supervisor_telefono, poblacion_objetivo, actividades_semestre_actual)
SELECT '2/2026', v.nombre, v.direccion, v.supervisor, v.telefono, 'Dato de prueba', 'Dato de prueba'
  FROM (VALUES
    ('Proyecto Receptor de Prueba A', 'Dirección de prueba A', 'Supervisor Prueba A', '70000001'),
    ('Proyecto Receptor de Prueba B', 'Dirección de prueba B', 'Supervisor Prueba B', '70000002'),
    ('Proyecto Receptor de Prueba C', 'Dirección de prueba C', 'Supervisor Prueba C', '70000003')
  ) AS v(nombre, direccion, supervisor, telefono)
 WHERE NOT EXISTS (SELECT 1 FROM proyectos_receptores pr WHERE pr.nombre_proyecto = v.nombre);

INSERT INTO postulaciones
  (codigo_postulacion, user_id, semestre_id, semestre, carrera, zona_residencia, fecha_nacimiento,
   edad_calculada, numero_materias, poblaciones_interes, estado_postulacion)
SELECT v.codigo, u.id, s.id, s.codigo, v.carrera, 'Zona de prueba', v.nacimiento::date,
       v.edad, v.materias, '[]', 'APTO_ENTREVISTA'  -- '[]' sirve tanto si poblaciones_interes es TEXT como JSONB
  FROM (VALUES
    ('POST-PRUEBA-0001', 'postulante1.m03@example.com', 'Medicina',     '2005-03-10', 21, 5),
    ('POST-PRUEBA-0002', 'postulante2.m03@example.com', 'Derecho',      '2004-07-22', 22, 6),
    ('POST-PRUEBA-0003', 'postulante3.m03@example.com', 'Arquitectura', '2006-01-15', 20, 4)
  ) AS v(codigo, email, carrera, nacimiento, edad, materias)
  JOIN usuarios u ON u.email = v.email
  JOIN semestres s ON s.codigo = '2/2026'
ON CONFLICT (codigo_postulacion) DO NOTHING;

COMMIT;
