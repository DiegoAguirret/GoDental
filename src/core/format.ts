export const soles = (n: number) => `S/ ${n.toLocaleString("es-PE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// "Lunes, 1 de diciembre" (solo la primera letra en mayúscula)
export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) =>
  cap(new Date(iso).toLocaleDateString("es-PE", opts));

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
  const to = phone.replace(/\D/g, "");
  return `https://api.whatsapp.com/send?${to ? `phone=${to}&` : ""}text=${encodeURIComponent(text)}`;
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
