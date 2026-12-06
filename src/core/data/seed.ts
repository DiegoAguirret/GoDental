import type { ChartState, Clinic, FeatureKey, TableName, Tables } from "../types";
import { defaultFeatures } from "../features";

// Datos de ejemplo (ficticios). Las fechas se calculan desde hoy para que la demo siempre se vea "viva".
const at = (dayOffset: number, hhmm: string) => {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const [h, m] = hhmm.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};
const plus = (iso: string, min: number) => new Date(new Date(iso).getTime() + min * 60000).toISOString();
// Fecha de nacimiento cuyo cumpleaños cae dentro de `days` días (para que Seguimiento tenga cumpleaños).
const bornOn = (year: number, days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${year}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const weekHours: Clinic["hours"] = {
  0: null,
  1: { open: "09:00", close: "19:00", breakStart: "13:00", breakEnd: "15:00" },
  2: { open: "09:00", close: "19:00", breakStart: "13:00", breakEnd: "15:00" },
  3: { open: "09:00", close: "19:00", breakStart: "13:00", breakEnd: "15:00" },
  4: { open: "09:00", close: "19:00", breakStart: "13:00", breakEnd: "15:00" },
  5: { open: "09:00", close: "19:00", breakStart: "13:00", breakEnd: "15:00" },
  6: { open: "09:00", close: "14:00" },
};

const fakeCapture = (amount: number, op: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640">
<rect width="360" height="640" fill="#742284"/><rect x="24" y="120" width="312" height="380" rx="20" fill="#fff"/>
<text x="180" y="190" font-family="Arial" font-size="22" text-anchor="middle" fill="#742284">¡Yapeaste!</text>
<text x="180" y="260" font-family="Arial" font-size="44" font-weight="bold" text-anchor="middle" fill="#222">S/ ${amount}</text>
<text x="180" y="320" font-family="Arial" font-size="16" text-anchor="middle" fill="#555">Cúspide Dental</text>
<text x="180" y="400" font-family="Arial" font-size="14" text-anchor="middle" fill="#777">N° de operación</text>
<text x="180" y="425" font-family="Arial" font-size="18" text-anchor="middle" fill="#222">${op}</text>
<text x="180" y="560" font-family="Arial" font-size="13" text-anchor="middle" fill="#e9d5ff">Captura de ejemplo (demo)</text></svg>`);

export function buildSeed(): { [K in TableName]: Tables[K][] } {
  const now = new Date().toISOString();
  const features = (plan: "gratis" | "pro"): Record<FeatureKey, boolean> => defaultFeatures(plan);

  const clinics: Clinic[] = [
    {
      id: "c1",
      slug: "cuspide",
      name: "Cúspide Dental",
      logoUrl: "/demo/logo-cuspide.svg",
      tagline: "Tu sonrisa, en manos expertas",
      district: "San Martín de Porres, Lima",
      address: "Av. Ejemplo 123, 2.º piso (frente al parque)",
      mapQuery: "Parque Naranjal, San Martín de Porres, Lima",
      whatsappClinic: "51900000001",
      whatsappDoctor: "51900000002",
      yapeNumber: "900 000 001",
      yapeHolder: "Dra. Ana Torres",
      bankName: "BCP",
      bankAccount: "191-00000000-0-00",
      bankCci: "00219100000000000000",
      bankHolder: "Dra. Ana Torres",
      instagram: "https://www.instagram.com/cuspidedental",
      facebook: "https://www.facebook.com/cuspidedental",
      tiktok: "https://www.tiktok.com/@cuspidedental",
      depositPolicy:
        "El adelanto separa tu horario y se descuenta del total. Si avisas con 24 horas de anticipación, reprogramas sin costo. Si no vienes ni avisas, el adelanto no se devuelve.",
      photos: ["/demo/dental-clinic.webp", "/demo/toothbrush-toothpaste-dental-care-571741-cropped.jpg", "/demo/lima-peru-streets-parks.jpg", "/demo/dentist-chair.jpg", "/demo/dental-instrument-to-remove-calculus-1.jpg"],
      hours: weekHours,
      slotMinutes: 30,
      plan: "gratis",
      features: features("gratis"),
      createdAt: now,
    },
    {
      id: "c2",
      slug: "dental-norte",
      name: "Dental Norte",
      tagline: "Ortodoncia y limpieza para toda la familia.",
      district: "Los Olivos, Lima",
      address: "Jr. Ejemplo 456",
      mapQuery: "Plaza Norte, Lima",
      whatsappClinic: "51900000003",
      whatsappDoctor: "51900000004",
      yapeNumber: "900 000 003",
      yapeHolder: "Dr. Luis Ramos",
      depositPolicy: "El adelanto se descuenta del total del tratamiento.",
      hours: weekHours,
      slotMinutes: 30,
      plan: "pro",
      features: features("pro"),
      createdAt: now,
    },
  ];

  const s = (id: string, name: string, description: string, price: number, durationMin: number, order: number, extra: Partial<Tables["services"]> = {}) =>
    ({ id, clinicId: "c1", name, description, price, durationMin, bookable: true, order, createdAt: now, ...extra }) as Tables["services"];

  const services = [
    s("s1", "Consulta y diagnóstico", "Revisión completa, odontograma y plan de tratamiento.", 50, 30, 1, { deposit: { type: "fijo", value: 20 } }),
    s("s2", "Limpieza dental", "Destartraje y profilaxis con ultrasonido.", 120, 45, 2),
    s("s3", "Curación con resina", "Por pieza, color del diente.", 100, 45, 3, { priceFrom: true }),
    s("s4", "Extracción simple", "Incluye anestesia local.", 120, 30, 4, { priceFrom: true }),
    s("s5", "Endodoncia", "Tratamiento de conducto, por pieza.", 450, 90, 5, { priceFrom: true, deposit: { type: "porcentaje", value: 30 } }),
    s("s6", "Blanqueamiento", "En consultorio, una sesión.", 600, 60, 6, { deposit: { type: "porcentaje", value: 30 } }),
    s("s7", "Evaluación de ortodoncia", "Fotos, análisis y presupuesto de brackets.", 80, 30, 7),
    { ...s("s8", "Limpieza dental", "Profilaxis.", 100, 45, 1), clinicId: "c2" },
  ];

  // Dos dentistas en Cúspide: la Dra. Torres hace de todo; el Dr. Rivas, ortodoncia y endodoncia, solo por las tardes y los sábados.
  const afternoons: Clinic["hours"] = {
    0: null,
    1: { open: "15:00", close: "19:00" },
    2: null,
    3: { open: "15:00", close: "19:00" },
    4: null,
    5: { open: "15:00", close: "19:00" },
    6: { open: "09:00", close: "14:00" },
  };
  const dentists: Tables["dentists"][] = [
    { id: "d1", clinicId: "c1", name: "Dra. Ana Torres", specialty: "Odontología general y estética", color: "#0f766e", photo: "/demo/retrato-dra.svg", serviceIds: [], bookable: true, active: true, order: 1, createdAt: now },
    { id: "d2", clinicId: "c1", name: "Dr. Marco Rivas", specialty: "Ortodoncia y endodoncia", color: "#7c3aed", photo: "/demo/retrato-dr.svg", hours: afternoons, serviceIds: ["s1", "s5", "s7"], bookable: true, active: true, order: 2, createdAt: now },
  ];

  const patients: Tables["patients"][] = [
    { id: "p1", clinicId: "c1", dni: "45678912", portalCode: "123456", firstName: "Rosa", lastName: "Mendoza Huamán", phone: "51900000101", email: "rosa@ejemplo.pe", birthDate: "1971-03-14", allergies: "Penicilina", conditions: "Hipertensión controlada", medications: "Losartán 50 mg", createdAt: at(-130, "09:00") },
    { id: "p2", clinicId: "c1", dni: "72345678", portalCode: "123456", firstName: "Carlos", lastName: "Quispe Rojas", phone: "51900000102", email: "carlos@ejemplo.pe", birthDate: "1996-08-02", createdAt: at(-205, "09:00") },
    { id: "p3", clinicId: "c1", dni: "70011223", portalCode: "123456", firstName: "Lucía", lastName: "Paredes Soto", phone: "51900000103", birthDate: bornOn(2015, 3), notes: "Viene con su mamá. Dentición mixta.", createdAt: at(-40, "09:00") },
    { id: "p4", clinicId: "c1", dni: "41236587", portalCode: "123456", firstName: "Jorge", lastName: "Salazar Vega", phone: "51900000104", birthDate: "1983-06-09", createdAt: at(-215, "09:00") },
    { id: "p5", clinicId: "c1", dni: "46985214", portalCode: "123456", firstName: "María", lastName: "Chávez Ramos", phone: "51900000105", birthDate: "1990-04-22", createdAt: at(-25, "09:00") },
    // Nueva este mes y atendida hoy: el reporte del mes tiene números.
    { id: "p6", clinicId: "c1", dni: "47852196", portalCode: "123456", firstName: "Andrea", lastName: "Flores Ríos", phone: "51900000106", birthDate: "1994-09-17", createdAt: now },
  ];

  const chart1: ChartState = { "16": { surfaces: { O: "caries" } }, "26": { surfaces: { O: "restauracion" } }, "36": { whole: "ausente" }, "46": { surfaces: { O: "caries", M: "caries" } }, "11": { surfaces: { M: "caries" } } };
  const chart2: ChartState = { ...chart1, "16": { surfaces: { O: "restauracion" } }, "11": { surfaces: { M: "restauracion" } } };
  const chart3: ChartState = { ...chart2, "46": { whole: "endodoncia", surfaces: { O: "restauracion", M: "restauracion" } }, "36": { whole: "implante" } };

  const visits: Tables["visits"][] = [
    { id: "v1", clinicId: "c1", dentistId: "d1", patientId: "p1", date: at(-120, "10:00"), title: "Consulta y diagnóstico", notes: "Caries en 16, 11 y 46. Falta 36. Se propone plan en 3 citas.", amount: 50, paid: 50, chart: chart1, createdAt: now },
    { id: "v2", clinicId: "c1", dentistId: "d1", patientId: "p1", date: at(-90, "10:00"), title: "Curaciones 16 y 11", notes: "Resina en 16 (oclusal) y 11 (mesial). Sin molestias.", amount: 200, paid: 200, chart: chart2, createdAt: now },
    { id: "v3", clinicId: "c1", patientId: "p1", dentistId: "d2", date: at(-30, "16:00"), title: "Endodoncia 46 e implante 36", notes: "Endodoncia terminada en 46. Implante colocado en 36, control en 3 meses.", amount: 1450, paid: 1000, chart: chart3, createdAt: now },
    { id: "v4", clinicId: "c1", dentistId: "d1", patientId: "p2", date: at(-200, "17:00"), title: "Limpieza dental", notes: "Sarro moderado. Recall en 6 meses.", amount: 120, paid: 120, chart: { "38": { whole: "extraccion" } }, createdAt: now },
    { id: "v5", clinicId: "c1", dentistId: "d1", patientId: "p4", date: at(-210, "11:00"), title: "Limpieza y control", notes: "Encías sanas. Volver en 6 meses.", amount: 120, paid: 120, chart: {}, createdAt: now },
    { id: "v6", clinicId: "c1", dentistId: "d1", patientId: "p6", date: at(0, "09:00"), title: "Limpieza dental", notes: "Primera visita. Sarro leve. Volver en 6 meses.", amount: 120, paid: 120, chart: {}, createdAt: now },
  ];

  const a1 = at(0, "10:00"), a2 = at(0, "16:30"), a3 = at(1, "09:30"), a4 = at(2, "11:00"), a5 = at(0, "16:30"), a6 = at(-20, "11:00"), a7 = at(1, "17:00"), a8 = at(-30, "16:00"), a9 = at(0, "09:00"), a10 = at(-210, "11:00");
  const appointments: Tables["appointments"][] = [
    { id: "a1", clinicId: "c1", patientId: "p1", serviceId: "s1", dentistId: "d1", start: a1, end: plus(a1, 30), status: "confirmada", source: "web", note: "Control del implante", createdAt: now },
    { id: "a2", clinicId: "c1", patientId: "p2", serviceId: "s2", dentistId: "d1", start: a2, end: plus(a2, 45), status: "reservada", source: "bot", createdAt: now },
    { id: "a3", clinicId: "c1", patientId: "p3", serviceId: "s6", dentistId: "d1", start: a3, end: plus(a3, 60), status: "por_verificar", source: "web", holdUntil: plus(now, 120), createdAt: now },
    { id: "a4", clinicId: "c1", patientId: "p2", serviceId: "s3", dentistId: "d1", start: a4, end: plus(a4, 45), status: "reservada", source: "web", createdAt: now },
    // A la misma hora que a2, con otro dentista: con agenda por dentista no hay choque.
    { id: "a5", clinicId: "c1", patientId: "p1", serviceId: "s7", dentistId: "d2", start: a5, end: plus(a5, 30), status: "confirmada", source: "panel", note: "Evaluación para brackets", createdAt: now },
    // Faltó hace 20 días y no volvió: sale en Seguimiento.
    { id: "a6", clinicId: "c1", patientId: "p5", serviceId: "s1", dentistId: "d1", start: a6, end: plus(a6, 30), status: "no_vino", source: "web", createdAt: now },
    // Reservada para mañana: sale en «Recordar a los de mañana».
    { id: "a7", clinicId: "c1", patientId: "p1", serviceId: "s1", dentistId: "d2", start: a7, end: plus(a7, 30), status: "reservada", source: "web", createdAt: now },
    // Atendidas: el reporte cuenta citas atendidas y por servicio.
    { id: "a8", clinicId: "c1", patientId: "p1", serviceId: "s5", dentistId: "d2", start: a8, end: plus(a8, 90), status: "atendida", source: "panel", createdAt: now },
    { id: "a9", clinicId: "c1", patientId: "p6", serviceId: "s2", dentistId: "d1", start: a9, end: plus(a9, 45), status: "atendida", source: "web", createdAt: now },
    { id: "a10", clinicId: "c1", patientId: "p4", serviceId: "s2", dentistId: "d1", start: a10, end: plus(a10, 45), status: "atendida", source: "web", createdAt: now },
  ];

  const deposits: Tables["deposits"][] = [
    { id: "d1", clinicId: "c1", appointmentId: "a3", patientId: "p3", method: "yape", amount: 180, operationNumber: "08452317", screenshotUrl: fakeCapture(180, "08452317"), status: "pendiente", createdAt: now },
  ];

  const promotions: Tables["promotions"][] = [
    { id: "pr1", clinicId: "c1", title: "Limpieza + revisión a S/ 99", body: "Todo diciembre. Trae a un familiar y ambos tienen 10 % en su siguiente curación.", validUntil: at(31, "23:59"), active: true, createdAt: now },
    { id: "pr2", clinicId: "c1", title: "Revisión escolar para niños", body: "Antes del regreso a clases: revisión, flúor y sellantes con precio especial.", active: true, createdAt: now },
  ];

  const faqs: Tables["faqs"][] = [
    { id: "f1", clinicId: "c1", question: "¿Atienden emergencias?", answer: "Sí, en horario de atención. Si tienes dolor fuerte o hinchazón, escríbele al doctor y te hacemos un espacio el mismo día.", keywords: ["emergencia", "urgencia", "dolor", "hinchado", "hinchazón", "duele"] },
    { id: "f2", clinicId: "c1", question: "¿Qué medios de pago aceptan?", answer: "Efectivo, Yape, Plin y transferencia. Los tratamientos largos se pueden pagar en partes.", keywords: ["pago", "pagar", "yape", "plin", "tarjeta", "cuotas", "efectivo"] },
    { id: "f3", clinicId: "c1", question: "¿Atienden niños?", answer: "Sí, atendemos niños desde los 3 años, con paciencia y sin apuros.", keywords: ["niño", "niña", "niños", "hijo", "hija", "bebé"] },
    { id: "f4", clinicId: "c1", question: "¿Tienen estacionamiento?", answer: "No tenemos estacionamiento propio, pero hay espacio en la calle frente al parque.", keywords: ["estacionamiento", "parqueo", "carro", "auto"] },
    { id: "f5", clinicId: "c1", question: "¿Hacen ortodoncia?", answer: "Sí. Primero se hace una evaluación de ortodoncia (S/ 80) y ahí te damos el presupuesto de brackets.", keywords: ["ortodoncia", "brackets", "frenillos", "alinear", "chuecos"] },
  ];

  return { clinics, services, dentists, patients, appointments, deposits, visits, files: [], promotions, faqs };
}
