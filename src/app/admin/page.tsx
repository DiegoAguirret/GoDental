"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { data, useLive } from "@/core/data";
import type { StaffRole, TeamMember } from "@/core/data/adapter";
import { FEATURES, defaultFeatures } from "@/core/features";
import type { Clinic, FeatureKey } from "@/core/types";
import { Button, ClientOnly, Field, Input, ProBadge, cx } from "@/components/ui";
import { GoDentalLogo } from "@/components/Brand";
import { ClinicLogo } from "@/components/ClinicLogo";
import { PANEL_CLINIC_KEY } from "@/modules/panel/PanelShell";
import { AuthGate, Splash, useAccess } from "@/modules/panel/AuthGate";
import { roleLabel } from "@/modules/panel/TeamEditor";
import { waLink } from "@/core/format";
import { MAX, isEmail, isSlug } from "@/core/validate";
import { inviteMessage } from "@/modules/messaging/whatsapp";

export default function AdminPage() {
  return (
    <ClientOnly fallback={<Splash />}>
      <AuthGate requireSuperadmin>
        <Admin />
      </AuthGate>
    </ClientOnly>
  );
}

const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];
const DAY = 86400000;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Una fila de la tabla: el consultorio con lo que el superadmin necesita ver de un vistazo.
type Row = {
  clinic: Clinic;
  patients: number;
  upcoming: number; // citas de hoy a 7 días que siguen en pie
  deposits: number; // adelantos esperando revisión
  team?: TeamMember[];
  lead?: TeamMember; // dentista a cargo (el activo primero)
  staff: number;
  modules: number;
  issues: string[]; // lo que pide atención, en palabras
};

type Filter = "todos" | "atencion" | "gratis" | "pro";
type Sort = "nombre" | "recientes" | "pacientes" | "citas";
type PanelState = { kind: "clinic"; id: string } | { kind: "new" } | null;

function Admin() {
  const router = useRouter();
  const access = useAccess();
  const clinics = useLive(() => data.list("clinics"), []);
  const patients = useLive(() => data.list("patients"), []);
  // Citas de hoy a 7 días que siguen en pie (la hora se toma al consultar, no al dibujar).
  const upcoming = useLive(async () => {
    const now = Date.now();
    return (await data.list("appointments")).filter((a) => ["reservada", "confirmada", "por_verificar"].includes(a.status) && +new Date(a.start) >= now - DAY / 4 && +new Date(a.start) < now + 7 * DAY);
  }, []);
  const deposits = useLive(() => data.list("deposits", { status: "pendiente" }), []);
  const ids = clinics?.map((c) => c.id).join(",") ?? "";
  const teams = useLive(async () => (clinics ? Object.fromEntries(await Promise.all(clinics.map(async (c) => [c.id, await data.team(c.id)] as const))) : undefined), [ids]);

  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("todos");
  const [sort, setSort] = useState<Sort>("nombre");
  const [panel, setPanel] = useState<PanelState>(null);
  const search = useRef<HTMLInputElement>(null);

  // «/» busca, «Esc» cierra el panel lateral.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape") setPanel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const rows = useMemo<Row[] | undefined>(() => {
    if (!clinics) return undefined;
    return clinics.map((c) => {
      const team = teams?.[c.id];
      const admins = team?.filter((m) => m.role === "admin") ?? [];
      const lead = admins.find((m) => !m.pending) ?? admins[0];
      const dep = deposits?.filter((d) => d.clinicId === c.id).length ?? 0;
      const issues: string[] = [];
      if (team && !admins.length) issues.push("Sin dentista a cargo");
      else if (team && lead?.pending) issues.push("Dentista sin activar");
      if (dep) issues.push(plural(dep, "adelanto por revisar", "adelantos por revisar"));
      return {
        clinic: c,
        patients: patients?.filter((p) => p.clinicId === c.id).length ?? 0,
        upcoming: upcoming?.filter((a) => a.clinicId === c.id).length ?? 0,
        deposits: dep,
        team,
        lead,
        staff: team?.filter((m) => m.role === "staff").length ?? 0,
        modules: FEATURE_KEYS.filter((k) => c.features[k]).length,
        issues,
      };
    });
  }, [clinics, teams, patients, upcoming, deposits]);

  const counts = useMemo(
    () => ({
      todos: rows?.length ?? 0,
      atencion: rows?.filter((r) => r.issues.length).length ?? 0,
      gratis: rows?.filter((r) => r.clinic.plan === "gratis").length ?? 0,
      pro: rows?.filter((r) => r.clinic.plan === "pro").length ?? 0,
    }),
    [rows],
  );

  const shown = useMemo(() => {
    if (!rows) return undefined;
    const term = slugify(q);
    const list = rows.filter((r) => {
      if (filter === "atencion" && !r.issues.length) return false;
      if ((filter === "gratis" || filter === "pro") && r.clinic.plan !== filter) return false;
      if (!term) return true;
      const hay = [r.clinic.name, r.clinic.slug, r.clinic.district, ...(r.team?.map((m) => m.email) ?? [])].map((s) => slugify(s ?? "")).join(" ");
      return hay.includes(term);
    });
    const by: Record<Sort, (a: Row, b: Row) => number> = {
      nombre: (a, b) => a.clinic.name.localeCompare(b.clinic.name, "es"),
      recientes: (a, b) => b.clinic.createdAt.localeCompare(a.clinic.createdAt),
      pacientes: (a, b) => b.patients - a.patients,
      citas: (a, b) => b.upcoming - a.upcoming,
    };
    return [...list].sort(by[sort]);
  }, [rows, q, filter, sort]);

  const selected = panel?.kind === "clinic" ? rows?.find((r) => r.clinic.id === panel.id) : undefined;
  const pendingInvites = rows?.reduce((n, r) => n + (r.team?.filter((m) => m.pending).length ?? 0), 0) ?? 0;

  async function signOut() {
    await data.signOut();
    router.replace("/ingresar");
  }
  function openPanel(c: Clinic) {
    localStorage.setItem(PANEL_CLINIC_KEY, c.slug);
    router.push(`/panel?c=${encodeURIComponent(c.slug)}`);
  }

  return (
    <div className="flex-1 min-h-svh">
      <header className="sticky top-0 z-30 h-14 border-b border-line bg-paper">
        <div className="h-full px-4 sm:px-6 lg:px-8 flex items-center gap-4">
          <Link href="/admin" className="flex items-center gap-2.5 shrink-0" aria-label="GoDental · Administración">
            <GoDentalLogo size={26} />
            <span className="hidden sm:inline border-l border-line pl-2.5 text-[15px] font-semibold text-ink-soft">Administración</span>
          </Link>
          <label className="hidden md:flex flex-1 max-w-[520px] mx-auto items-center gap-2 h-9 rounded-[6px] border border-line bg-enamel px-3 focus-within:border-carbon focus-within:bg-paper">
            <SearchIcon />
            <input ref={search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar consultorio, dirección web o correo" maxLength={MAX.search} className="flex-1 min-w-0 bg-transparent outline-none text-[15px]" aria-label="Buscar consultorios" />
            {q ? (
              <button onClick={() => setQ("")} className="text-sm text-ink-soft hover:text-ink" aria-label="Borrar búsqueda">Borrar</button>
            ) : (
              <kbd className="rounded border border-line bg-paper px-1.5 text-xs text-ink-soft">/</kbd>
            )}
          </label>
          <div className="ml-auto md:ml-0 flex items-center gap-3 shrink-0">
            <span className="hidden lg:block text-[15px] text-ink-soft truncate max-w-[240px]">{access?.email}</span>
            <Button variant="ghost" size="sm" onClick={signOut}>Cerrar sesión</Button>
          </div>
        </div>
      </header>

      <main className="px-4 sm:px-6 lg:px-8 py-6 mx-auto max-w-[1680px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Consultorios</h1>
            <p className="text-[15px] text-ink-soft">Lo que cambies aquí se aplica al momento en cada consultorio.</p>
          </div>
          <Button onClick={() => setPanel({ kind: "new" })}>+ Nuevo consultorio</Button>
        </div>

        <dl className="mt-5 grid grid-cols-2 sm:grid-cols-5 gap-px overflow-hidden rounded-[6px] border border-line bg-line [&>div]:bg-paper [&>div]:p-4 [&>div:last-child]:col-span-2 sm:[&>div:last-child]:col-span-1">
          <Stat label="Consultorios" value={rows?.length} note={rows ? `${counts.pro} en Pro` : undefined} />
          <Stat label="Pacientes" value={patients?.length} />
          <Stat label="Citas próximos 7 días" value={rows?.reduce((n, r) => n + r.upcoming, 0)} />
          <Stat label="Adelantos por revisar" value={deposits?.length} warn={!!deposits?.length} />
          <Stat label="Invitaciones sin activar" value={teams ? pendingInvites : undefined} warn={pendingInvites > 0} />
        </dl>

        <div className={cx("mt-6 grid gap-6 items-start", panel && "xl:grid-cols-[minmax(0,1fr)_420px]")}>
          <section aria-label="Lista de consultorios" className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <label className="md:hidden flex w-full items-center gap-2 h-11 rounded-[6px] border border-line bg-paper px-3 focus-within:border-carbon">
                <SearchIcon />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar consultorio o correo" maxLength={MAX.search} className="flex-1 min-w-0 bg-transparent outline-none" aria-label="Buscar consultorios" />
              </label>
              <div className="flex gap-1 overflow-x-auto rounded-[6px] border border-line bg-paper p-1" role="tablist" aria-label="Filtrar consultorios">
                {([["todos", "Todos"], ["atencion", "Piden atención"], ["gratis", "Gratis"], ["pro", "Pro"]] as const).map(([k, label]) => (
                  <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)} className={cx("shrink-0 h-8 px-3 rounded-xl text-[15px] font-semibold whitespace-nowrap", filter === k ? "bg-ink text-white" : "text-ink-soft hover:bg-ink/5 hover:text-ink")}>
                    {label} <span className={cx("tabular-nums font-normal", filter === k ? "text-white/70" : k === "atencion" && counts.atencion ? "text-wait" : "")}>{counts[k]}</span>
                  </button>
                ))}
              </div>
              <label className="ml-auto flex items-center gap-2 text-[15px] text-ink-soft">
                Ordenar
                <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-10 rounded-[6px] border border-line bg-paper px-2 text-ink">
                  <option value="nombre">Nombre</option>
                  <option value="recientes">Más recientes</option>
                  <option value="pacientes">Más pacientes</option>
                  <option value="citas">Más citas</option>
                </select>
              </label>
            </div>

            <div className="mt-3 rounded-[6px] border border-line bg-paper overflow-hidden">
              {!shown ? (
                <p className="p-6 text-ink-soft">Cargando consultorios…</p>
              ) : !rows?.length ? (
                <div className="p-8 text-center">
                  <p className="font-semibold">Todavía no hay consultorios.</p>
                  <Button className="mt-3" onClick={() => setPanel({ kind: "new" })}>Crear el primero</Button>
                </div>
              ) : !shown.length ? (
                <div className="p-8 text-center text-ink-soft">
                  Ningún consultorio coincide.{" "}
                  <button className="font-semibold text-carbon" onClick={() => { setQ(""); setFilter("todos"); }}>Ver todos</button>
                </div>
              ) : (
                <>
                  <table className="hidden lg:table w-full text-left">
                    <thead>
                      <tr className="text-[13px] text-ink-soft">
                        <th className="py-2.5 pl-4 pr-3 font-normal">Consultorio</th>
                        <th className="py-2.5 px-3 font-normal">Dentista a cargo</th>
                        <th className={cx("py-2.5 px-3 font-normal text-right", panel && "hidden 2xl:table-cell")}>Pacientes</th>
                        <th className={cx("py-2.5 px-3 font-normal text-right", panel && "hidden 2xl:table-cell")}>Citas 7 días</th>
                        <th className="py-2.5 px-3 font-normal text-right">Adelantos</th>
                        <th className="py-2.5 px-3 font-normal">Plan</th>
                        <th className="py-2.5 pr-4 pl-3"><span className="sr-only">Acciones</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((r) => {
                        const active = selected?.clinic.id === r.clinic.id;
                        return (
                          <tr key={r.clinic.id} onClick={() => setPanel({ kind: "clinic", id: r.clinic.id })} className={cx("border-t border-line/70 cursor-pointer", active ? "bg-carbon-soft/50" : "hover:bg-enamel")}>
                            <td className="py-3 pl-4 pr-3">
                              <button className="flex items-center gap-3 text-left min-w-0" aria-pressed={active} aria-label={`Ver ${r.clinic.name}`}>
                                <ClinicLogo clinic={r.clinic} size={32} showName={false} />
                                <span className="min-w-0">
                                  <span className="block font-semibold truncate">{r.clinic.name}</span>
                                  <span className="block text-[13px] text-ink-soft truncate">
                                    /c/{r.clinic.slug}
                                    {r.issues.length > 0 && <span className="text-wait"> · {r.issues.join(" · ")}</span>}
                                  </span>
                                </span>
                              </button>
                            </td>
                            <td className="py-3 px-3 max-w-[280px]">
                              <LeadCell row={r} />
                            </td>
                            <td className={cx("py-3 px-3 text-right tabular-nums", panel && "hidden 2xl:table-cell")}>{r.patients}</td>
                            <td className={cx("py-3 px-3 text-right tabular-nums", panel && "hidden 2xl:table-cell")}>{r.upcoming}</td>
                            <td className="py-3 px-3 text-right tabular-nums">
                              {r.deposits ? <span className="rounded-full bg-wait-soft px-2 py-0.5 text-sm font-semibold text-wait">{r.deposits}</span> : <span className="text-ink-soft">0</span>}
                            </td>
                            <td className="py-3 px-3">{r.clinic.plan === "pro" ? <ProBadge /> : <span className="text-ink-soft">Gratis</span>}</td>
                            <td className="py-3 pr-4 pl-3 text-right">
                              <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); openPanel(r.clinic); }}>Abrir panel</Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <ul className="lg:hidden divide-y divide-line/70">
                    {shown.map((r) => (
                      <li key={r.clinic.id}>
                        <button onClick={() => setPanel({ kind: "clinic", id: r.clinic.id })} className="w-full p-4 flex items-start gap-3 text-left hover:bg-enamel">
                          <ClinicLogo clinic={r.clinic} size={36} showName={false} />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="font-semibold truncate">{r.clinic.name}</span>
                              {r.clinic.plan === "pro" && <ProBadge />}
                            </span>
                            <span className="block text-[14px] text-ink-soft truncate">{r.lead?.email ?? "Sin dentista a cargo"}</span>
                            <span className="block text-[14px] text-ink-soft">
                              {plural(r.patients, "paciente", "pacientes")} · {plural(r.upcoming, "cita", "citas")} esta semana
                            </span>
                            {r.issues.length > 0 && <span className="mt-1 block text-[14px] font-semibold text-wait">{r.issues.join(" · ")}</span>}
                          </span>
                          <span className="text-ink-soft" aria-hidden>›</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-[15px] text-ink-soft">
              <Link href="/" className="hover:text-ink">‹ Página de GoDental</Link>
              {data.reset && (
                <button className="hover:text-caries" onClick={() => confirm("Se borrarán todos los cambios de la demo y volverán los datos de ejemplo. ¿Continuar?") && data.reset?.()}>Reiniciar datos de la demo</button>
              )}
            </div>
          </section>

          {panel && (
            <aside className="fixed inset-0 z-40 xl:sticky xl:inset-auto xl:top-[4.5rem] xl:z-auto xl:self-start" aria-label={panel.kind === "new" ? "Nuevo consultorio" : "Detalle del consultorio"}>
              <div className="absolute inset-0 bg-ink/30 xl:hidden" onClick={() => setPanel(null)} aria-hidden />
              <div className="absolute right-0 top-0 h-full w-full sm:w-[440px] overflow-y-auto bg-paper shadow-xl xl:relative xl:w-auto xl:h-auto xl:max-h-[calc(100svh-6rem)] xl:rounded-[6px] xl:border xl:border-line xl:shadow-none">
                {panel.kind === "new" ? (
                  <NewClinic taken={(slug) => !!clinics?.some((c) => c.slug === slug)} onClose={() => setPanel(null)} onCreated={(id) => setPanel({ kind: "clinic", id })} />
                ) : selected ? (
                  <ClinicDetail row={selected} onClose={() => setPanel(null)} onOpen={() => openPanel(selected.clinic)} />
                ) : (
                  <p className="p-6 text-ink-soft">Cargando…</p>
                )}
              </div>
            </aside>
          )}
        </div>
      </main>
    </div>
  );
}

function Stat({ label, value, note, warn }: { label: string; value?: number; note?: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-[14px] text-ink-soft">{label}</dt>
      <dd className={cx("mt-1 font-display text-[28px] leading-none font-bold tabular-nums", warn && "text-wait")}>{value ?? "…"}</dd>
      {note && <dd className="mt-1 text-[13px] text-ink-soft">{note}</dd>}
    </div>
  );
}

function LeadCell({ row: r }: { row: Row }) {
  if (!r.team) return <span className="text-ink-soft">…</span>;
  if (!r.lead) return <span className="text-ink-soft">Sin invitar</span>;
  return (
    <div className="min-w-0">
      <p className="truncate" title={r.lead.email}>{r.lead.email}</p>
      <p className="text-[13px] text-ink-soft">
        {r.lead.pending ? <span className="font-semibold text-wait">Falta activar</span> : "Activo"}
        {r.staff > 0 && ` · ${plural(r.staff, "asistente", "asistentes")}`}
      </p>
    </div>
  );
}

function PanelHeader({ title, sub, logo, onClose }: { title: string; sub?: React.ReactNode; logo?: React.ReactNode; onClose: () => void }) {
  return (
    <div className="sticky top-0 z-10 flex items-start gap-3 border-b border-line bg-paper px-5 py-4">
      {logo}
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-bold leading-tight truncate">{title}</h2>
        {sub && <div className="mt-0.5 text-[14px] text-ink-soft truncate">{sub}</div>}
      </div>
      <button onClick={onClose} className="-mr-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-ink-soft hover:bg-ink/5 hover:text-ink" aria-label="Cerrar panel">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
      </button>
    </div>
  );
}

function Section({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h3 className="font-bold">{title}</h3>
        {aside && <span className="text-[14px] text-ink-soft">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function ClinicDetail({ row: r, onClose, onOpen }: { row: Row; onClose: () => void; onOpen: () => void }) {
  const c = r.clinic;
  // Sin rol elegido: dentista a cargo si aún no hay uno; si ya hay, lo normal es sumar un asistente.
  const [invite, setInvite] = useState<{ email: string; role?: StaffRole }>({ email: "" });
  const hasAdmin = !!r.team?.some((m) => m.role === "admin");
  const role: StaffRole = invite.role ?? (hasAdmin ? "staff" : "admin");
  const [msg, setMsg] = useState<{ ok: boolean; text: string; share?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Al cambiar de consultorio, el formulario empieza limpio.
  const [seen, setSeen] = useState(c.id);
  if (seen !== c.id) {
    setSeen(c.id);
    setMsg(null);
    setInvite({ email: "" });
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const clean = invite.email.trim().toLowerCase();
      await data.invite(clean, role, c.id);
      setMsg({ ok: true, text: `Invitación lista para ${clean}.`, share: inviteMessage(c, clean, role) });
      setInvite({ email: "" });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo invitar." });
    } finally {
      setBusy(false);
    }
  }

  async function remove(m: TeamMember) {
    if (!confirm(m.pending ? `¿Cancelar la invitación de ${m.email}?` : `¿Quitar a ${m.email} de ${c.name}? Ya no podrá entrar a su panel.`)) return;
    try {
      if (m.pending && m.invitationId) await data.cancelInvitation(m.invitationId);
      else if (m.userId) await data.removeMember(c.id, m.userId);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo quitar." });
    }
  }

  function setPlan(p: "gratis" | "pro") {
    if (p === c.plan) return;
    if (!confirm(`¿Pasar ${c.name} al plan ${p === "pro" ? "Pro" : "Gratis"}? Los módulos vuelven a los de ese plan.`)) return;
    data.update("clinics", c.id, { plan: p, features: defaultFeatures(p) });
  }

  return (
    <>
      <PanelHeader
        title={c.name}
        logo={<ClinicLogo clinic={c} size={40} showName={false} />}
        sub={<a className="hover:text-carbon" href={`/c/${c.slug}`} target="_blank" rel="noreferrer">/c/{c.slug} ↗</a>}
        onClose={onClose}
      />
      <div className="px-5 py-5 space-y-7">
        <div className="flex gap-2">
          <Button className="flex-1" onClick={onOpen}>Abrir su panel</Button>
          <a href={`/c/${c.slug}`} target="_blank" rel="noreferrer" className="min-h-11 px-4 rounded-xl border border-line font-semibold grid place-items-center hover:bg-ink/5 py-2 leading-tight text-center">Ver página</a>
        </div>

        <dl className="grid grid-cols-3 rounded-[6px] border border-line [&>div]:p-3 [&>div+div]:border-l [&>div+div]:border-line">
          <div><dt className="text-[13px] text-ink-soft">Pacientes</dt><dd className="mt-0.5 text-xl font-bold tabular-nums">{r.patients}</dd></div>
          <div><dt className="text-[13px] text-ink-soft">Citas 7 días</dt><dd className="mt-0.5 text-xl font-bold tabular-nums">{r.upcoming}</dd></div>
          <div><dt className="text-[13px] text-ink-soft">Adelantos</dt><dd className={cx("mt-0.5 text-xl font-bold tabular-nums", r.deposits > 0 && "text-wait")}>{r.deposits}</dd></div>
        </dl>

        {r.issues.length > 0 && (
          <ul className="rounded-[6px] bg-wait-soft px-4 py-3 text-[15px] font-semibold text-wait space-y-0.5">
            {r.issues.map((i) => <li key={i}>{i}</li>)}
          </ul>
        )}

        <Section title="Plan">
          <div className="inline-flex rounded-[6px] border border-line p-1" role="radiogroup" aria-label={`Plan de ${c.name}`}>
            {(["gratis", "pro"] as const).map((p) => (
              <button key={p} role="radio" aria-checked={c.plan === p} onClick={() => setPlan(p)} className={cx("min-h-9 px-4 rounded-xl font-semibold py-2 leading-tight text-center", c.plan === p ? "bg-ink text-white" : "hover:bg-ink/5")}>
                {p === "pro" ? "Pro" : "Gratis"}
              </button>
            ))}
          </div>
        </Section>

        <Section title="Equipo" aside={r.team ? plural(r.team.length, "persona", "personas") : undefined}>
          {!r.team ? (
            <p className="text-ink-soft">Cargando…</p>
          ) : r.team.length === 0 ? (
            <p className="text-ink-soft">Nadie entra todavía. Invita a su dentista a cargo.</p>
          ) : (
            <ul className="divide-y divide-line/70 border-y border-line/70">
              {r.team.map((m) => (
                <li key={m.userId ?? m.invitationId} className="py-2.5 flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-carbon-soft text-sm font-bold uppercase text-carbon" aria-hidden>{m.email[0]}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px]" title={m.email}>{m.email}</p>
                    <p className="text-[13px] text-ink-soft">
                      {roleLabel(m.role)}
                      {m.pending && <span className="font-semibold text-wait"> · Falta activar</span>}
                    </p>
                  </div>
                  {m.pending && (
                    <a className="text-[14px] font-semibold text-carbon hover:underline" target="_blank" rel="noreferrer" href={waLink("", inviteMessage(c, m.email, m.role))}>WhatsApp</a>
                  )}
                  {!m.isMe && <button onClick={() => remove(m)} className="text-[14px] text-ink-soft hover:text-caries">{m.pending ? "Cancelar" : "Quitar"}</button>}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={sendInvite} className="mt-3 space-y-2">
            {hasAdmin && <p className="text-[14px] text-ink-soft">Invitar a alguien más: un asistente, u otro dentista a cargo si son varios.</p>}
            <div className="flex gap-2">
              <Input type="email" required placeholder="nombre@gmail.com" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} className="h-10 text-[15px] flex-1 min-w-0" aria-label={`Correo a invitar a ${c.name}`} />
              <select value={role} onChange={(e) => setInvite({ ...invite, role: e.target.value as StaffRole })} className="h-10 rounded-xl border border-line bg-paper px-2 text-[15px]" aria-label="Rol">
                <option value="admin">{roleLabel("admin")}</option>
                <option value="staff">{roleLabel("staff")}</option>
              </select>
            </div>
            <Button size="sm" className="w-full h-10" disabled={busy}>{busy ? "Invitando…" : "Invitar"}</Button>
          </form>
          {msg && <Result msg={msg} className="mt-3" />}
        </Section>

        <Section title="Módulos" aside={`${r.modules} de ${FEATURE_KEYS.length} activos`}>
          <ul className="divide-y divide-line/70 border-y border-line/70">
            {FEATURE_KEYS.map((k) => (
              <li key={k}>
                <label className={cx("flex items-start gap-3 py-2.5", FEATURES[k].ready ? "cursor-pointer" : "opacity-60")}>
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-carbon" checked={!!c.features[k]} onChange={(e) => data.update("clinics", c.id, { features: { ...c.features, [k]: e.target.checked } })} />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                      {FEATURES[k].label}
                      {FEATURES[k].plan === "pro" && <ProBadge />}
                      {!FEATURES[k].ready && <span className="text-[13px] font-normal text-ink-soft">Próximamente</span>}
                    </span>
                    <span className="block text-[13px] text-ink-soft">{FEATURES[k].description}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </Section>

        <p className="text-[13px] text-ink-soft">Creado el {new Date(c.createdAt).toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" })}</p>
      </div>
    </>
  );
}

function NewClinic({ taken, onClose, onCreated }: { taken: (slug: string) => boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [f, setF] = useState({ name: "", slug: "", email: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string; share?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const clash = !!f.slug && taken(f.slug);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const email = f.email.trim().toLowerCase();
    // El correo se revisa antes de crear: si no, quedaría un consultorio creado sin su dentista a cargo.
    if (email && !isEmail(email)) return setMsg({ ok: false, text: "El correo del dentista no es válido (ej. nombre@gmail.com)." });
    setBusy(true);
    setMsg(null);
    try {
      const base = (await data.list("clinics"))[0];
      const c = await data.insert("clinics", {
        slug: f.slug,
        name: f.name.trim(),
        tagline: "Tu dentista de confianza.",
        district: "",
        address: "",
        mapQuery: "",
        whatsappClinic: "",
        whatsappDoctor: "",
        yapeNumber: "",
        yapeHolder: "",
        depositPolicy: "El adelanto separa tu horario y se descuenta del total.",
        hours: base?.hours ?? {},
        slotMinutes: 30,
        plan: "gratis",
        features: defaultFeatures("gratis"),
      });
      if (email) {
        await data.invite(email, "admin", c.id);
        window.open(waLink("", inviteMessage(c, email, "admin")), "_blank", "noreferrer");
      }
      onCreated(c.id);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo crear." });
      setBusy(false);
    }
  }

  return (
    <>
      <PanelHeader title="Nuevo consultorio" sub="Se crea en plan Gratis. Lo puedes cambiar después." onClose={onClose} />
      <form onSubmit={create} className="px-5 py-5 space-y-4">
        <Field label="Nombre"><Input required autoFocus maxLength={MAX.clinicName} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, slug: slugify(e.target.value).slice(0, MAX.slug) })} /></Field>
        <Field label="Dirección web" hint={clash ? "Esa dirección ya está en uso." : `Su página: /c/${f.slug || "…"}`}><Input kind="slug" required value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></Field>
        <Field label="Correo del dentista a cargo" hint="Opcional. Al crear se abre WhatsApp con el aviso listo para enviarle."><Input type="email" placeholder="nombre@gmail.com" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        {msg && <Result msg={msg} />}
        <Button className="w-full" disabled={busy || !f.name.trim() || !isSlug(f.slug) || clash}>{busy ? "Creando…" : "Crear consultorio"}</Button>
      </form>
    </>
  );
}

function Result({ msg, className }: { msg: { ok: boolean; text: string; share?: string }; className?: string }) {
  return (
    <div className={cx("rounded-xl px-4 py-3 text-[15px] font-semibold", msg.ok ? "bg-ok-soft text-ok" : "bg-caries-soft text-caries", className)} role={msg.ok ? "status" : "alert"}>
      {msg.text}
      {msg.share && (
        <a className="mt-1 block underline underline-offset-4" target="_blank" rel="noreferrer" href={waLink("", msg.share)}>Enviarle el aviso por WhatsApp</a>
      )}
    </div>
  );
}

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" className="shrink-0 text-ink-soft" aria-hidden>
      <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
