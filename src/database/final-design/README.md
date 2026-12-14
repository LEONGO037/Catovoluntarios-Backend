# Diseño final de la base de datos (DatabaseFinalDesign)

Esta carpeta contiene el esquema de base de datos de Catovoluntarios en un solo archivo, sin datos.

| Archivo | Qué hace |
|---|---|
| `DatabaseFinalDesign.sql` | Crea toda la estructura: 28 tablas, enums, FKs, CHECKs, índices y triggers. No incluye datos semilla. |
| `MarcarMigracionesAplicadas.sql` | Registra las 20 migraciones (0000–0018) como aplicadas en la tabla `migrations` de TypeORM. |

No reemplaza ni borra nada: las migraciones en `src/database/migrations/` y los archivos `init.sql` / `schema-and-seeds.sql` siguen donde estaban.

## Cómo crear una base de datos nueva

Ejecuta en este orden, sobre una base vacía:

```bash
psql "<cadena de conexión>" -v ON_ERROR_STOP=1 -f src/database/final-design/DatabaseFinalDesign.sql
psql "<cadena de conexión>" -v ON_ERROR_STOP=1 -f src/database/final-design/MarcarMigracionesAplicadas.sql
```

Los dos archivos usan una transacción: si algo falla, no queda nada a medias.

**El segundo paso no es opcional.** Sin él, `npm run migration:run` intentaría ejecutar las 20 migraciones sobre el diseño y fallaría: la 0004, la 0009 y la 0010 no son idempotentes.

Para cambios futuros, sigue el flujo normal: `npm run migration:generate` y luego `npm run migration:run`.

## De dónde sale cada parte

**Parte A: 22 tablas gestionadas por entidades.**
- Se generaron con `migration:generate` sobre una base vacía, así que coinciden exactamente con `src/modules/**/entities/*.entity.ts`.
- Los nombres de enums, FKs e índices son los que pone TypeORM; por ejemplo, `usuarios_rol_enum` en lugar de `rol_usuario_enum`. Ningún código usa los nombres antiguos.

**Parte B: las 4 tablas de M03.**
- Son `entrevistas`, `evaluaciones_psicologicas`, `dias_psicologia` y `citas_psicologia`.
- Sus entidades tienen `synchronize: false`, así que su estructura se define por SQL.
- El SQL se tomó de `schema-and-seeds.sql` y ya refleja el resultado de las migraciones 0000, 0010 y 0014.

**Parte C: 2 tablas sin entidad que el código lee con SQL directo.**
- `perfiles_voluntario` se lee en `ubicacion.service.ts`.
- `catolideres_semestre` se lee en `lecturas-m03.service.ts`.

**Parte D: reglas de integridad y rendimiento que las entidades no declaran.**
- Incluye:
  - CHECKs de negocio, por ejemplo RF-03: máximo 6 materias;
  - UNIQUEs, incluidos los índices parciales de asignación activa y actividad emergente;
  - FKs de auditoría, como `validado_por` o `conciliado_por`;
  - índices de consulta;
  - los triggers de habilitación de campo (póliza + inducción) y de nivel Junior/Pro/Super Pro.
- `migration:generate` siempre propondrá borrar estos 62 objetos (16 FKs, 23 índices, 19 CHECKs y 4 UNIQUEs), porque TypeORM no los conoce. **Elimina esas líneas de cualquier migración generada** antes de ejecutarla.

## Qué se quitó respecto a `schema-and-seeds.sql`, y por qué

- **Tabla `reasignaciones_proyecto`:** ningún código la usa. La reemplazó `historial_reasignaciones`.
- **Columnas `semestre_id` en 7 tablas:** `postulaciones`, `asignaciones_ubicacion`, `documentos_voluntario`, `sesiones_induccion`, `conciliaciones_mensuales_supervisor`, `premios_historicos` y `evaluaciones_proyectos_receptores`.
  - El código usa la columna de texto `semestre` (por ejemplo `'2/2026'`) y nunca llena `semestre_id`.
  - Por la misma razón se quitaron los UNIQUE que incluían `semestre_id`. Con `semestre_id` siempre en NULL, nunca impedían duplicados.
  - `catolideres_semestre.semestre_id` **sí se mantiene**, porque se usa.
- **Columnas viejas de `postulaciones`:** `menor_edad`, `autorizacion_padres`, `experiencia_previa`, `habilidades`, `compromiso_4h_semanales` y `compromiso_induccion`. Se reemplazaron por `requiere_autorizacion_padres`, `autorizacion_padres_confirmada`, `experiencia_voluntariado_previa`, `habilidades_destacadas` y `compromiso_aceptado`.
- **`asistencias_induccion.fecha_registro`:** no la usa ninguna entidad ni consulta.
- **Valor `'ADMITIDO'` del estado de postulación:** la entidad no lo incluye. Una consulta de ubicación lo compara como texto, y eso sigue funcionando.
- **`reportes_semaforo.color_semaforo`:** pasa de enum a `varchar(20)`, como lo declara la entidad.
- **Sección de `DROP TABLE` / `DROP TYPE`:** el archivo nuevo no borra nada. Así es seguro ejecutarlo: si la base no está vacía, falla en lugar de destruir datos.
- **Datos semilla:** quedan fuera a propósito y se definirán aparte.

Se **agregó** `postulaciones_premio` (migración 0017), que no estaba en ningún archivo SQL.

## Cambios del 2026-12-12: preparación para reemplazar funciones mockeadas (migración 0018)

Revisión de la auditoría de datos mockeados: casi todas las funciones falsas ya tienen sus datos en este diseño, y solo les falta código. Por eso solo se agregó lo siguiente (`ParametrosYCalificacionInstitucion1795392000018`):

- **`certificados_fundacion.calificacion_institucion`** (`smallint`, 1–5, opcional). Guarda la evaluación que la institución receptora hace de cada voluntario. La usará el ranking de Base Madre, que hoy devuelve `evaluacionInstitucion: 0`. El CHECK `chk_certificado_calificacion_institucion` está en la Parte D.
- **Tabla `parametros_sistema`** (`clave` PK, `valor`, `descripcion`, `actualizado_por_id`, con entidad `ParametroSistemaEntity` y módulo `src/modules/parametros`). Guarda configuración que hoy está fija en el código:
  - firmante del certificado;
  - modelo de carta para menores;
  - enlace del grupo de WhatsApp;
  - contacto del portal;
  - meta semanal de horas.
  - No trae filas: el código debe tolerar una clave ausente.
- **Se quitaron defaults ficticios** (en el diseño y en las entidades):
  - `DEFAULT '2/2026'` en `semestre` de 12 tablas. Ahora el código siempre debe indicar la gestión.
  - `'Centro'`, `'Supervisor Asignado'`, `'70000000'`, `'centro@pastoral.ucb.edu.bo'`, `'General'` y `'Apoyo y acompañamiento'` en `instituciones` / `proyectos_receptores`. Esas columnas ahora aceptan NULL: si falta el dato queda vacío, en lugar de un valor inventado.
- **Funciones que no necesitan cambios en la BD** (solo código): tarjetas del portal público (`proyectos_receptores`), recálculo de niveles en Base Madre (`registros_asistencia` + `perfiles_voluntario`), dashboard por gestión, notificaciones urgentes y `NotificadorCitasService` (`notificaciones_sistema`), y convocatoria (`semestres`).
- **Verificado:** en una base local con el estado anterior, `migration:run`, `revert` y `run` funcionan, y el esquema resultante es idéntico (`pg_dump`) a uno creado desde este diseño.

## Migraciones históricas (se conservan; el diseño ya contiene su resultado)

Hoy ninguna migración es necesaria para construir una base nueva: todas están incluidas en `DatabaseFinalDesign.sql`.

Problemas detectados en ellas:
- **Timestamp duplicado:** `1795392000014` lo usan dos migraciones, `M03EntrevistaSinCatoliderYPsicologia` y `Modulo07CierreSemestral`.
- **No idempotentes:** la 0004 renombra columnas; la 0009 y la 0010 renombran enums.
- **Mezclan datos con estructura:** la 0008 y la 0009 insertan instituciones y semestres.

## Supabase

- Supabase activa automáticamente RLS (Row Level Security) en cada tabla nueva de `public`, mediante el event trigger `ensure_rls`.
- El backend se conecta como `postgres`, que es el dueño de las tablas, así que RLS no le afecta.
- RLS sí bloquea el acceso a estas tablas desde la API REST pública de Supabase (`anon` / `authenticated`). Es lo deseado.

## Pendientes conocidos (no resueltos aquí)

- Decidir si se quieren reglas UNIQUE por `semestre` (texto). Por ejemplo, una postulación por usuario y gestión, o un documento por usuario, gestión y tipo. Hoy solo las validan los servicios.
- `UsersService.seedDatosIniciales()` crea 8 usuarios de prueba (clave `Catos2026!`) al arrancar el backend si no hay Catolíderes.
