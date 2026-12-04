-- Datos de ejemplo (ficticios) para probar con la familia. Fechas relativas a hoy (hora de Lima).
-- Código de paciente de los ejemplos: 123456.
do $$
declare
  c1 uuid := '11111111-1111-4111-8111-111111111111';
  c2 uuid := '22222222-2222-4222-8222-222222222222';
  s1 uuid := gen_random_uuid(); s2 uuid := gen_random_uuid(); s3 uuid := gen_random_uuid(); s4 uuid := gen_random_uuid();
  s5 uuid := gen_random_uuid(); s6 uuid := gen_random_uuid(); s7 uuid := gen_random_uuid();
  p1 uuid := gen_random_uuid(); p2 uuid := gen_random_uuid(); p3 uuid := gen_random_uuid();
  a3 uuid := gen_random_uuid();
  hrs jsonb := '{"0":null,"1":{"open":"09:00","close":"19:00","breakStart":"13:00","breakEnd":"15:00"},"2":{"open":"09:00","close":"19:00","breakStart":"13:00","breakEnd":"15:00"},"3":{"open":"09:00","close":"19:00","breakStart":"13:00","breakEnd":"15:00"},"4":{"open":"09:00","close":"19:00","breakStart":"13:00","breakEnd":"15:00"},"5":{"open":"09:00","close":"19:00","breakStart":"13:00","breakEnd":"15:00"},"6":{"open":"09:00","close":"14:00"}}';
  free_f jsonb := '{"reservaOnline":true,"adelantoYape":true,"botWeb":true,"portalPaciente":true,"botWhatsapp":true,"recordatoriosAuto":false,"iaAvanzada":false,"boletaSunat":false,"pagosOnline":false}';
  pro_f jsonb := '{"reservaOnline":true,"adelantoYape":true,"botWeb":true,"portalPaciente":true,"botWhatsapp":true,"recordatoriosAuto":true,"iaAvanzada":true,"boletaSunat":true,"pagosOnline":true}';
  today date := (now() at time zone 'America/Lima')::date;
  chart1 jsonb := '{"16":{"surfaces":{"O":"caries"}},"26":{"surfaces":{"O":"restauracion"}},"36":{"whole":"ausente"},"46":{"surfaces":{"O":"caries","M":"caries"}},"11":{"surfaces":{"M":"caries"}}}';
  chart2 jsonb := '{"16":{"surfaces":{"O":"restauracion"}},"26":{"surfaces":{"O":"restauracion"}},"36":{"whole":"ausente"},"46":{"surfaces":{"O":"caries","M":"caries"}},"11":{"surfaces":{"M":"restauracion"}}}';
  chart3 jsonb := '{"16":{"surfaces":{"O":"restauracion"}},"26":{"surfaces":{"O":"restauracion"}},"36":{"whole":"implante"},"46":{"whole":"endodoncia","surfaces":{"O":"restauracion","M":"restauracion"}},"11":{"surfaces":{"M":"restauracion"}}}';
begin
  if exists (select 1 from public.clinics) then return; end if;

  insert into public.clinics (id, slug, name, tagline, logo_url, photos, district, address, map_query, whatsapp_clinic, whatsapp_doctor, yape_number, yape_holder, deposit_policy, hours, slot_minutes, plan, features) values
  (c1, 'cuspide', 'Cúspide Dental', 'Tu sonrisa, en manos expertas', '/demo/logo-cuspide.svg',
   array['/demo/dental-clinic.webp','/demo/toothbrush-toothpaste-dental-care-571741-cropped.jpg','/demo/lima-peru-streets-parks.jpg','/demo/dentist-chair.jpg','/demo/dental-instrument-to-remove-calculus-1.jpg'],
   'San Martín de Porres, Lima', 'Av. Ejemplo 123, 2.º piso (frente al parque)', 'Parque Naranjal, San Martín de Porres, Lima',
   '51900000001', '51900000002', '900 000 001', 'Dra. Ana Torres',
   'El adelanto separa tu horario y se descuenta del total. Si avisas con 24 horas de anticipación, reprogramas sin costo. Si no vienes ni avisas, el adelanto no se devuelve.',
   hrs, 30, 'gratis', free_f),
  (c2, 'dental-norte', 'Dental Norte', 'Ortodoncia para toda la familia', null, '{}', 'Los Olivos, Lima', 'Jr. Ejemplo 456', 'Plaza Norte, Lima',
   '51900000003', '51900000004', '900 000 003', 'Dr. Luis Ramos', 'El adelanto se descuenta del total del tratamiento.', hrs, 30, 'pro', pro_f);

  insert into public.services (id, clinic_id, name, description, price, price_from, duration_min, deposit, sort_order) values
  (s1, c1, 'Consulta y diagnóstico', 'Revisión completa, odontograma y plan de tratamiento.', 50, false, 30, '{"type":"fijo","value":20}', 1),
  (s2, c1, 'Limpieza dental', 'Destartraje y profilaxis con ultrasonido.', 120, false, 45, null, 2),
  (s3, c1, 'Curación con resina', 'Por pieza, color del diente.', 100, true, 45, null, 3),
  (s4, c1, 'Extracción simple', 'Incluye anestesia local.', 120, true, 30, null, 4),
  (s5, c1, 'Endodoncia', 'Tratamiento de conducto, por pieza.', 450, true, 90, '{"type":"porcentaje","value":30}', 5),
  (s6, c1, 'Blanqueamiento', 'En consultorio, una sesión.', 600, false, 60, '{"type":"porcentaje","value":30}', 6),
  (s7, c1, 'Evaluación de ortodoncia', 'Fotos, análisis y presupuesto de brackets.', 80, false, 30, null, 7);
  insert into public.services (clinic_id, name, description, price, duration_min, sort_order) values
  (c2, 'Limpieza dental', 'Profilaxis.', 100, 45, 1);

  insert into public.patients (id, clinic_id, dni, first_name, last_name, phone, email, birth_date, allergies, conditions, medications, portal_code) values
  (p1, c1, '45678912', 'Rosa', 'Mendoza Huamán', '51900000101', 'rosa@ejemplo.pe', '1971-03-14', 'Penicilina', 'Hipertensión controlada', 'Losartán 50 mg', '123456'),
  (p2, c1, '72345678', 'Carlos', 'Quispe Rojas', '51900000102', 'carlos@ejemplo.pe', '1996-08-02', null, null, null, '123456'),
  (p3, c1, '70011223', 'Lucía', 'Paredes Soto', '51900000103', null, '2015-11-20', null, null, null, '123456');
  update public.patients set notes = 'Viene con su mamá. Dentición mixta.' where id = p3;

  insert into public.visits (clinic_id, patient_id, date, title, notes, amount, paid, chart, created_by) values
  (c1, p1, (today - 120 + time '10:00') at time zone 'America/Lima', 'Consulta y diagnóstico', 'Caries en 16, 11 y 46. Falta 36. Se propone plan en 3 citas.', 50, 50, chart1, null),
  (c1, p1, (today - 90 + time '10:00') at time zone 'America/Lima', 'Curaciones 16 y 11', 'Resina en 16 (oclusal) y 11 (mesial). Sin molestias.', 200, 200, chart2, null),
  (c1, p1, (today - 30 + time '16:00') at time zone 'America/Lima', 'Endodoncia 46 e implante 36', 'Endodoncia terminada en 46. Implante colocado en 36, control en 3 meses.', 1450, 1000, chart3, null),
  (c1, p2, (today - 200 + time '17:00') at time zone 'America/Lima', 'Limpieza dental', 'Sarro moderado. Recall en 6 meses.', 120, 120, '{"38":{"whole":"extraccion"}}', null);

  insert into public.appointments (clinic_id, patient_id, service_id, start_at, end_at, status, source, note) values
  (c1, p1, s1, (today + 1 + time '10:00') at time zone 'America/Lima', (today + 1 + time '10:30') at time zone 'America/Lima', 'confirmada', 'web', 'Control del implante'),
  (c1, p2, s2, (today + 1 + time '16:30') at time zone 'America/Lima', (today + 1 + time '17:15') at time zone 'America/Lima', 'reservada', 'bot', null),
  (c1, p2, s3, (today + 2 + time '11:00') at time zone 'America/Lima', (today + 2 + time '11:45') at time zone 'America/Lima', 'reservada', 'web', null);
  insert into public.appointments (id, clinic_id, patient_id, service_id, start_at, end_at, status, source, hold_until) values
  (a3, c1, p3, s6, (today + 2 + time '09:30') at time zone 'America/Lima', (today + 2 + time '10:30') at time zone 'America/Lima', 'por_verificar', 'web', now() + interval '2 hours');
  insert into public.deposits (clinic_id, appointment_id, patient_id, method, amount, operation_number, screenshot_url) values
  (c1, a3, p3, 'yape', 180, '08452317', '/demo/captura-yape-ejemplo.svg');

  insert into public.promotions (clinic_id, title, body, valid_until) values
  (c1, 'Limpieza + revisión a S/ 99', 'Todo diciembre. Trae a un familiar y ambos tienen 10 % en su siguiente curación.', now() + interval '31 days'),
  (c1, 'Revisión escolar para niños', 'Antes del regreso a clases: revisión, flúor y sellantes con precio especial.', null);

  insert into public.faqs (clinic_id, question, answer, keywords) values
  (c1, '¿Atienden emergencias?', 'Sí, en horario de atención. Si tienes dolor fuerte o hinchazón, escríbele al doctor y te hacemos un espacio el mismo día.', '{emergencia,urgencia,dolor,hinchado,hinchazón,duele}'),
  (c1, '¿Qué medios de pago aceptan?', 'Efectivo, Yape, Plin y transferencia. Los tratamientos largos se pueden pagar en partes.', '{pago,pagar,yape,plin,tarjeta,cuotas,efectivo}'),
  (c1, '¿Atienden niños?', 'Sí, atendemos niños desde los 3 años, con paciencia y sin apuros.', '{niño,niña,niños,hijo,hija,bebé}'),
  (c1, '¿Tienen estacionamiento?', 'No tenemos estacionamiento propio, pero hay espacio en la calle frente al parque.', '{estacionamiento,parqueo,carro,auto}'),
  (c1, '¿Hacen ortodoncia?', 'Sí. Primero se hace una evaluación de ortodoncia (S/ 80) y ahí te damos el presupuesto de brackets.', '{ortodoncia,brackets,frenillos,alinear,chuecos}');
end $$;
