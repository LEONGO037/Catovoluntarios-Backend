# Cierre técnico de M04

**Responsable** Christian Kevin Coronel Condori

- **Asignación y traslado.** El backend calcula la habilitación con la póliza aprobada y las asistencias a las sesiones generales y del proyecto de destino. El voluntario puede tener un proyecto asignado con requisitos pendientes. El endpoint de estado documental vuelve a calcular esos indicadores desde PostgreSQL.
- **Vigencia de la póliza.** Una jornada o actividad emergente requiere la inducción completada y una póliza aprobada que cubra la fecha de la actividad. La fecha de inicio y la de vencimiento son inclusivas. Las renovaciones conservan las pólizas aprobadas para acreditar horas atrasadas.
- **Facilitador.** Al crear una sesión, el backend toma el nombre completo del usuario autenticado. Las ediciones conservan el nombre registrado.
- **Plantillas.** El endpoint de descargas ofrece `COMPROMISO CATOVOLUNTARIOS 2026.docx` en ambas gestiones del año. El PDF de autorización para menores está rotulado como ejemplo. El [README](../README.md#plantillas-documentales-y-renovación-de-pólizas) explica cómo añadir archivos por gestión y sustituir el ejemplo por el modelo oficial.

## Verificación y despliegue

`npm run build` y 98 pruebas de backend completadas. Se verificaron las descargas por HTTP y se aplicó la migración `RenovacionesPoliza1795392000018` en PostgreSQL local. Para desplegar en otro entorno, ejecuta `npm run migration:run` antes de publicar el backend.
