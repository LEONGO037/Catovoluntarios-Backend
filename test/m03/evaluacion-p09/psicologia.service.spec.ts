import { BadRequestException, ConflictException } from '@nestjs/common';
import { DictamenPsicologico } from '../../../src/modules/entrevistas/enums/entrevistas.enums';
import { PASSWORD_POLICY_REGEX } from '../../../src/common/validators/password-policy';
import {
  ADMIN,
  CATOLIDER_UNO,
  crearPostulante,
} from '../dobles/entrevistas.dobles';
import {
  archivo,
  crearEvaluacion,
  crearPsicologia,
  entrevistaApta,
} from '../dobles/psicologia.dobles';

const { APROBADO, OBSERVADO, NO_HABILITADO } = DictamenPsicologico;

describe('PsicologiaService.guardarInforme — informe y dictamen P-09 (unitarias)', () => {
  it('registra el informe Word y el dictamen, dejando al usuario actual como "Registrado por"', async () => {
    const { servicio, manager, almacenamiento } = crearPsicologia();

    const { evaluacion } = await servicio.guardarInforme(
      CATOLIDER_UNO,
      10,
      { dictamen: NO_HABILITADO },
      archivo('docx'),
    );

    expect(almacenamiento.guardar).toHaveBeenCalledWith(
      10,
      'docx',
      expect.any(Buffer),
    );
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        postulacionId: 10,
        dictamen: NO_HABILITADO,
        registradoPorId: CATOLIDER_UNO.id,
        informePdfUrl: 'privado-m03:psicologia/10/nuevo.docx',
        informeNombreOriginal: 'Informe Ana.docx',
        informeMime:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        poblacionesSugeridas: [],
        dictaminadoEn: expect.any(Date),
      }),
    );
    expect(evaluacion.registradoPorNombre).toBe('Usuario 2');
  });

  it('la primera vez el archivo es obligatorio', async () => {
    const { servicio, dataSource } = crearPsicologia();
    await expect(
      servicio.guardarInforme(ADMIN, 10, { dictamen: APROBADO }, undefined),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('solo se evalúa a postulantes con veredicto de entrevista Apto', async () => {
    const { servicio, dias } = crearPsicologia();
    dias.verificarApto.mockRejectedValue(new BadRequestException('no apto'));
    await expect(
      servicio.guardarInforme(
        ADMIN,
        10,
        { dictamen: APROBADO },
        archivo('pdf'),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('con una evaluación previa se puede cambiar el dictamen sin volver a subir el archivo', async () => {
    const { servicio, evaluaciones, manager, almacenamiento } =
      crearPsicologia();
    const previa = crearEvaluacion({ dictamen: NO_HABILITADO });
    evaluaciones.findOne.mockResolvedValue(previa);
    manager.findOne.mockResolvedValue(previa);

    await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: NO_HABILITADO },
      undefined,
    );

    expect(almacenamiento.guardar).not.toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        informePdfUrl: 'privado-m03:psicologia/10/anterior.pdf',
      }),
    );
  });

  it('al reemplazar el archivo se retira el anterior después del commit', async () => {
    const { servicio, evaluaciones, manager, almacenamiento } =
      crearPsicologia();
    const previa = crearEvaluacion({ dictamen: NO_HABILITADO });
    evaluaciones.findOne.mockResolvedValue(previa);
    manager.findOne.mockResolvedValue(previa);

    await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: NO_HABILITADO },
      archivo('pdf'),
    );

    expect(almacenamiento.eliminar).toHaveBeenCalledWith(
      'privado-m03:psicologia/10/anterior.pdf',
    );
    expect(almacenamiento.eliminar.mock.invocationCallOrder[0]).toBeGreaterThan(
      manager.save.mock.invocationCallOrder[0],
    );
  });

  it('si la transacción falla se borra el archivo recién subido', async () => {
    const { servicio, manager, almacenamiento, notificaciones } =
      crearPsicologia();
    manager.save.mockRejectedValueOnce(new Error('fallo de base de datos'));
    await expect(
      servicio.guardarInforme(
        ADMIN,
        10,
        { dictamen: APROBADO },
        archivo('pdf'),
      ),
    ).rejects.toThrow('fallo de base de datos');
    expect(almacenamiento.eliminar).toHaveBeenCalledWith(
      'privado-m03:psicologia/10/nuevo.pdf',
    );
    expect(notificaciones.altaCatovoluntarioAprobada).not.toHaveBeenCalled();
  });

  it.each([
    ['un PNG', archivo('png', { originalname: 'informe.png' })],
    [
      'un PDF con firma falsa',
      archivo('pdf', { buffer: Buffer.from('no es pdf') }),
    ],
    [
      'un .docx que en realidad es PDF',
      archivo('docx', { buffer: Buffer.from('%PDF-1.4') }),
    ],
    ['un archivo sin extensión', archivo('pdf', { originalname: 'informe' })],
    [
      'un archivo de más de 10 MB',
      archivo('pdf', { size: 10 * 1024 * 1024 + 1 }),
    ],
  ])('rechaza %s', async (_caso, subido) => {
    const { servicio, almacenamiento } = crearPsicologia();
    await expect(
      servicio.guardarInforme(ADMIN, 10, { dictamen: APROBADO }, subido),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(almacenamiento.guardar).not.toHaveBeenCalled();
  });

  it.each(['pdf', 'doc', 'docx'] as const)('acepta un .%s', async (ext) => {
    const { servicio } = crearPsicologia();
    await expect(
      servicio.guardarInforme(
        ADMIN,
        10,
        { dictamen: NO_HABILITADO },
        archivo(ext),
      ),
    ).resolves.toBeDefined();
  });

  it('acepta Word enviado como application/octet-stream si la firma es válida', async () => {
    const { servicio } = crearPsicologia();
    await expect(
      servicio.guardarInforme(
        ADMIN,
        10,
        { dictamen: NO_HABILITADO },
        archivo('docx', { mimetype: 'application/octet-stream' }),
      ),
    ).resolves.toBeDefined();
  });
});

describe('Alta del Catovoluntario al guardar el dictamen (unitarias)', () => {
  it.each([
    [APROBADO, false],
    [OBSERVADO, true],
  ])(
    '%s activa la cuenta como VOLUNTARIO, genera clave temporal y notifica (observado=%s)',
    async (dictamen, observado) => {
      const { servicio, manager, users, notificaciones, evaluaciones } =
        crearPsicologia();

      const { alta, evaluacion } = await servicio.guardarInforme(
        ADMIN,
        10,
        { dictamen },
        archivo('pdf'),
      );

      // Cambio de rol dentro de la transacción, solo desde POSTULANTE / INTERESADO.
      expect(manager.query).toHaveBeenCalledWith(
        expect.stringContaining("SET rol = 'VOLUNTARIO'"),
        [4, ['POSTULANTE', 'INTERESADO']],
      );
      const [userId, clave] = users.setTemporalPassword.mock.calls[0];
      expect(userId).toBe(4);
      expect(clave).toHaveLength(12);
      expect(clave).toMatch(PASSWORD_POLICY_REGEX);
      expect(notificaciones.altaCatovoluntarioAprobada).toHaveBeenCalledWith({
        userId: 4,
        email: 'p@example.com',
        nombres: 'Postulante',
        semestre: '2/2026',
        passwordTemporal: clave,
        observado,
      });
      // Clave y avisos después del commit.
      expect(
        users.setTemporalPassword.mock.invocationCallOrder[0],
      ).toBeGreaterThan(manager.save.mock.invocationCallOrder[0]);
      expect(evaluaciones.update).toHaveBeenCalledWith(30, {
        altaNotificadaEn: expect.any(Date),
      });
      expect(alta).toBe('NOTIFICADA');
      expect(evaluacion.altaNotificada).toBe(true);
    },
  );

  it('Rechazado bloquea la cuenta (activo=false) y no otorga acceso de voluntario ni notifica', async () => {
    const { servicio, manager, users, notificaciones } = crearPsicologia();

    const { alta } = await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: NO_HABILITADO },
      archivo('pdf'),
    );

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('SET activo = false'),
      [4, ['POSTULANTE', 'INTERESADO']],
    );
    expect(manager.query).not.toHaveBeenCalledWith(
      expect.stringContaining("SET rol = 'VOLUNTARIO'"),
      expect.anything(),
    );
    expect(users.setTemporalPassword).not.toHaveBeenCalled();
    expect(notificaciones.altaCatovoluntarioAprobada).not.toHaveBeenCalled();
    expect(alta).toBe('NO_APLICA');
  });

  it('si falla el aviso, la cuenta queda activada y el alta pendiente (sin revertir)', async () => {
    const { servicio, manager, notificaciones, evaluaciones } =
      crearPsicologia();
    notificaciones.altaCatovoluntarioAprobada.mockRejectedValue(
      new Error('correo caído'),
    );
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const { alta } = await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: APROBADO },
      archivo('pdf'),
    );

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('VOLUNTARIO'),
      expect.any(Array),
    );
    expect(evaluaciones.update).not.toHaveBeenCalled();
    expect(alta).toBe('PENDIENTE_NOTIFICACION');
  });

  it('si el correo no se envía (correoEnviado=false), deja el alta pendiente para reintento', async () => {
    const { servicio, notificaciones, evaluaciones } = crearPsicologia();
    notificaciones.altaCatovoluntarioAprobada.mockResolvedValue({
      notificado: true,
      correoEnviado: false,
    });

    const { alta, evaluacion } = await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: OBSERVADO },
      archivo('pdf'),
    );

    expect(evaluaciones.update).not.toHaveBeenCalled();
    expect(alta).toBe('PENDIENTE_NOTIFICACION');
    expect(evaluacion.altaNotificada).toBe(false);
  });

  it('volver a guardar con el alta pendiente reintenta el envío', async () => {
    const { servicio, evaluaciones, manager, notificaciones, lecturas } =
      crearPsicologia();
    const previa = crearEvaluacion({
      dictamen: APROBADO,
      altaNotificadaEn: null,
    });
    evaluaciones.findOne.mockResolvedValue(previa);
    manager.findOne.mockResolvedValue(previa);
    lecturas.obtenerCuentaPostulante.mockResolvedValue({
      userId: 4,
      email: 'p@example.com',
      nombres: 'Postulante',
      rol: 'VOLUNTARIO',
    });

    const { alta } = await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: APROBADO },
      undefined,
    );

    expect(notificaciones.altaCatovoluntarioAprobada).toHaveBeenCalledTimes(1);
    expect(alta).toBe('NOTIFICADA');
  });

  it('un alta ya notificada no se reenvía (Aprobado → Observado)', async () => {
    const { servicio, evaluaciones, manager, users, notificaciones } =
      crearPsicologia();
    const previa = crearEvaluacion({
      dictamen: APROBADO,
      altaNotificadaEn: new Date(),
    });
    evaluaciones.findOne.mockResolvedValue(previa);
    manager.findOne.mockResolvedValue(previa);

    const { alta } = await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: OBSERVADO },
      undefined,
    );

    expect(users.setTemporalPassword).not.toHaveBeenCalled();
    expect(notificaciones.altaCatovoluntarioAprobada).not.toHaveBeenCalled();
    expect(alta).toBe('YA_NOTIFICADA');
  });

  it('si el usuario ya tiene credencialesEnviadasEn registradas, no reenvía ni sobreescribe clave', async () => {
    const { servicio, lecturas, users, notificaciones, evaluaciones } =
      crearPsicologia();
    const fechaPrevia = new Date('2026-12-01T12:00:00Z');
    lecturas.obtenerCuentaPostulante.mockResolvedValue({
      userId: 4,
      email: 'p@example.com',
      nombres: 'Postulante',
      rol: 'VOLUNTARIO',
      credencialesEnviadasEn: fechaPrevia,
    });

    const { alta } = await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: APROBADO },
      archivo('pdf'),
    );

    expect(users.setTemporalPassword).not.toHaveBeenCalled();
    expect(notificaciones.altaCatovoluntarioAprobada).not.toHaveBeenCalled();
    expect(evaluaciones.update).toHaveBeenCalledWith(30, {
      altaNotificadaEn: fechaPrevia,
    });
    expect(alta).toBe('YA_NOTIFICADA');
  });

  it('tras el alta el dictamen no puede pasar a Rechazado', async () => {
    const { servicio, evaluaciones, dataSource } = crearPsicologia();
    evaluaciones.findOne.mockResolvedValue(
      crearEvaluacion({ altaNotificadaEn: new Date() }),
    );
    await expect(
      servicio.guardarInforme(
        ADMIN,
        10,
        { dictamen: NO_HABILITADO },
        undefined,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('no envía el alta a cuentas con otro rol (p. ej. Catolíder)', async () => {
    const { servicio, lecturas, users } = crearPsicologia();
    lecturas.obtenerCuentaPostulante.mockResolvedValue({
      userId: 4,
      email: 'c@example.com',
      nombres: 'C',
      rol: 'CATOLIDER',
    });
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { alta } = await servicio.guardarInforme(
      ADMIN,
      10,
      { dictamen: APROBADO },
      archivo('pdf'),
    );
    expect(users.setTemporalPassword).not.toHaveBeenCalled();
    expect(alta).toBe('NO_APLICA');
  });
});

describe('PsicologiaService — listado e informe (unitarias)', () => {
  it('lista solo postulantes Aptos, con su día psicológico y evaluación, y filtra por nombre', async () => {
    const { servicio, dias, evaluaciones } = crearPsicologia();
    dias.postulantesAptos.mockResolvedValue([
      {
        entrevista: entrevistaApta({ id: 1, postulacionId: 1 }),
        postulante: crearPostulante({
          postulacionId: 1,
          nombreCompleto: 'Ana Pérez',
        }),
      },
      {
        entrevista: entrevistaApta({ id: 2, postulacionId: 2 }),
        postulante: crearPostulante({
          postulacionId: 2,
          nombreCompleto: 'Luis Rojas',
        }),
      },
    ]);
    dias.citasPorPostulacion.mockResolvedValue(
      new Map([[1, { id: 9, numero: 1, fecha: '2026-12-07' }]]),
    );
    evaluaciones.find.mockResolvedValue([
      crearEvaluacion({ postulacionId: 1, dictamen: OBSERVADO }),
    ]);

    const lista = await servicio.listarPostulantes('2/2026', 'perez');

    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({
      postulacionId: 1,
      entrevistaId: 1,
      diaPsicologia: { id: 9, numero: 1 },
      evaluacion: { dictamen: OBSERVADO, informeNombre: 'informe.pdf' },
    });
  });

  it('al leer un informe antiguo movido a privado actualiza la referencia', async () => {
    const { servicio, evaluaciones, almacenamiento } = crearPsicologia();
    evaluaciones.findOne.mockResolvedValue(
      crearEvaluacion({
        informePdfUrl: 'local:psicologia/10/Informe_Psicologico_1.pdf',
        informeNombreOriginal: null,
      }),
    );
    almacenamiento.leer.mockResolvedValue({
      contenido: Buffer.from('%PDF-'),
      referencia:
        'privado-m03:psicologia-legado/psicologia/10/Informe_Psicologico_1.pdf',
    });

    const leido = await servicio.leerInforme(30);

    expect(evaluaciones.update).toHaveBeenCalledWith(30, {
      informePdfUrl:
        'privado-m03:psicologia-legado/psicologia/10/Informe_Psicologico_1.pdf',
    });
    expect(leido).toMatchObject({
      nombre: 'Informe_Psicologico_1.pdf',
      mime: 'application/pdf',
    });
  });
});
