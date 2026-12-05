export const soles = (n: number) => `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// "Lunes, 1 de diciembre" (solo la primera letra en mayúscula).
// Una fecha sola ("2026-12-31", como «válida hasta») es un día del calendario, no un instante: se lee tal cual.
// Sin esto, en Lima salía un día antes (el navegador la toma como medianoche en Londres).
export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) =>
  cap(new Date(iso).toLocaleDateString("es-PE", /^\d{4}-\d{2}-\d{2}$/.test(iso) ? { ...opts, timeZone: "UTC" } : opts));

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false });

export const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const dayLabel = (d: Date) => {
  const today = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(today.getDate() + 1);
  if (sameDay(d, today)) return "Hoy";
  if (sameDay(d, tomorrow)) return "Mañana";
  return d.toLocaleDateString("es-PE", { weekday: "short", day: "numeric" });
};

// Enlace "click to chat" de WhatsApp: gratis, funciona con cuentas personales y de empresa.
// Va directo a api.whatsapp.com: el atajo wa.me redirige y en esa vuelta cambia cada emoji por «�».
// Sin número, WhatsApp deja elegir a quién enviarlo.
export const waLink = (phone: string, text: string) => {
  const to = waNumber(phone);
  return `https://api.whatsapp.com/send?${to ? `phone=${to}&` : ""}text=${encodeURIComponent(text)}`;
};

// El número como lo pide WhatsApp: con código de país. Un celular peruano escrito como se dice
// ("999 742 152", 9 dígitos que empiezan en 9) se completa con el 51; sin él, WhatsApp no lo encuentra.
export const waNumber = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return /^9\d{8}$/.test(d) ? `51${d}` : d;
};

// "51999742152" o "999742152" → "999 742 152", para leerlo en pantalla.
export const phoneLabel = (phone: string) => {
  const d = waNumber(phone);
  const local = d.startsWith("51") && d.length === 11 ? d.slice(2) : d;
  return local.length === 9 ? `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : phone.trim();
};

// Dirección y mapa del consultorio. Uno recién creado puede no tenerlos aún (se completan en
// Configuración): entonces todo queda vacío y quien lo muestra lo omite, sin cajas en blanco.
type Place = { address?: string; district?: string; mapQuery?: string };
export const clinicAddress = (c: Place) => [c.address, c.district].map((s) => s?.trim()).filter(Boolean).join(", ");
export const mapsQuery = (c: Place) => c.mapQuery?.trim() || clinicAddress(c);
export const mapsLink = (c: Place) => {
  const q = mapsQuery(c);
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : undefined;
};

export const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

export const isDni = (v: string) => /^\d{8}$/.test(v);
