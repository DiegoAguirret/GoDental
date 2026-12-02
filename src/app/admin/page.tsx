"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { data, useLive } from "@/core/data";
import { FEATURES, defaultFeatures } from "@/core/features";
import type { Clinic, FeatureKey } from "@/core/types";
import { Button, ClientOnly, Field, Input, ProBadge, cx } from "@/components/ui";
import { GoDentalLogo } from "@/components/Brand";
import { ClinicLogo } from "@/components/ClinicLogo";
import { PANEL_CLINIC_KEY } from "@/modules/panel/PanelShell";
import { AuthGate, Splash, useAccess } from "@/modules/panel/AuthGate";
import { inviteMessage, roleLabel } from "@/modules/panel/TeamEditor";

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

function Admin() {
  const router = useRouter();
  const access = useAccess();
  const clinics = useLive(() => data.list("clinics"), []);
  const patients = useLive(() => data.list("patients"), []);
  const appts = useLive(() => data.list("appointments"), []);

  async function signOut() {
    await data.signOut();
    router.replace("/ingresar");
  }
  function openPanel(c: Clinic) {
    localStorage.setItem(PANEL_CLINIC_KEY, c.slug);
    router.push("/panel");
  }

  return (
    <div className="flex-1">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto max-w-6xl px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <GoDentalLogo size={30} />
            <span className="hidden sm:inline rounded-full bg-ink px-2.5 py-0.5 text-sm font-semibold text-white">Administración</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden md:block text-[15px] text-ink-soft truncate max-w-[220px]">{access?.email}</span>
            <Button variant="ghost" size="sm" onClick={signOut}>Cerrar sesión</Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-10">
        <h1 className="text-4xl font-bold">Tus consultorios</h1>
        <p className="mt-2 text-ink-soft max-w-[60ch]">Crea consultorios, invita a su dentista a cargo y decide qué módulos tiene cada uno. Lo que cambies aquí se aplica al momento.</p>

        <dl className="mt-6 grid grid-cols-3 gap-3 max-w-xl">
          {[["Consultorios", clinics?.length], ["Pacientes", patients?.length], ["Citas", appts?.length]].map(([l, v]) => (
            <div key={l as string} className="rounded-[4px] bg-paper border border-line p-4">
              <dd className="font-display text-3xl font-bold tabular-nums">{v ?? "…"}</dd>
              <dt className="text-ink-soft">{l}</dt>
            </div>
          ))}
        </dl>

        <div className="mt-10 grid lg:grid-cols-[1fr_360px] gap-8 items-start">
          <div className="space-y-4">
            {!clinics && <p className="text-ink-soft">Cargando…</p>}
            {clinics?.map((c) => (
              <ClinicCard key={c.id} clinic={c} patients={patients?.filter((p) => p.clinicId === c.id).length ?? 0} onOpen={() => openPanel(c)} />
            ))}
          </div>
          <NewClinic taken={(slug) => !!clinics?.some((c) => c.slug === slug)} />
        </div>

        {data.reset && (
          <section className="mt-12 border-t border-line pt-6">
            <Button variant="danger" onClick={() => confirm("Se borrarán todos los cambios de la demo y volverán los datos de ejemplo. ¿Continuar?") && data.reset?.()}>Reiniciar datos de la demo</Button>
          </section>
        )}
        <p className="mt-12 text-ink-soft"><Link href="/" className="hover:text-ink">‹ Página de GoDental</Link></p>
      </div>
    </div>
  );
}

function ClinicCard({ clinic: c, patients, onOpen }: { clinic: Clinic; patients: number; onOpen: () => void }) {
  const team = useLive(() => data.team(c.id), [c.id]);
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string; share?: string } | null>(null);
  const lead = team?.filter((m) => m.role === "admin") ?? [];
  const active = (Object.keys(FEATURES) as FeatureKey[]).filter((k) => c.features[k]).length;

  async function inviteLead(e: React.FormEvent) {
    e.preventDefault();
    try {
      const clean = email.trim().toLowerCase();
      await data.invite(clean, "admin", c.id);
      setMsg({ ok: true, text: `Invitación lista para ${clean}.`, share: inviteMessage(c.name, clean) });
      setEmail("");
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo invitar." });
    }
  }

  return (
    <section className="rounded-[4px] bg-paper border border-line p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <ClinicLogo clinic={c} size={34} className="text-xl font-bold" />
          <p className="mt-1 text-ink-soft">
            <a className="hover:text-carbon" href={`/c/${c.slug}`} target="_blank" rel="noreferrer">/c/{c.slug} ↗</a> · {patients} pacientes
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-[4px] border border-line p-1" role="radiogroup" aria-label={`Plan de ${c.name}`}>
            {(["gratis", "pro"] as const).map((p) => (
              <button key={p} role="radio" aria-checked={c.plan === p} onClick={() => data.update("clinics", c.id, { plan: p, features: defaultFeatures(p) })} className={cx("px-3 h-9 rounded-[3px] font-semibold capitalize", c.plan === p ? "bg-ink text-white" : "hover:bg-ink/5")}>{p}</button>
            ))}
          </div>
          <Button variant="soft" onClick={onOpen}>Abrir su panel</Button>
        </div>
      </div>

      <div className="mt-5 rounded-[4px] bg-enamel px-4 py-3">
        <p className="text-sm font-semibold text-ink-soft">Dentista a cargo</p>
        {!team ? (
          <p className="text-ink-soft">Cargando…</p>
        ) : lead.length ? (
          <ul className="mt-1 space-y-1">
            {lead.map((m) => (
              <li key={m.userId ?? m.invitationId} className="flex flex-wrap items-center gap-2">
                <b>{m.email}</b>
                {m.pending && <span className="rounded-full bg-wait-soft px-2 py-0.5 text-sm font-semibold text-wait">Falta activar</span>}
              </li>
            ))}
            {team.length > lead.length && <li className="text-[15px] text-ink-soft">y {team.length - lead.length} {roleLabel("staff").toLowerCase()}(s)</li>}
          </ul>
        ) : (
          <form onSubmit={inviteLead} className="mt-2 flex flex-wrap gap-2">
            <Input type="email" required placeholder="correo del dentista" value={email} onChange={(e) => setEmail(e.target.value)} className="h-10 flex-1 min-w-[200px]" aria-label={`Correo del dentista a cargo de ${c.name}`} />
            <Button size="sm" className="h-10">Invitar</Button>
          </form>
        )}
        {msg && <Result msg={msg} className="mt-2" />}
      </div>

      <details className="mt-4 group">
        <summary className="cursor-pointer select-none font-semibold text-carbon">Módulos · {active} de {Object.keys(FEATURES).length} activos</summary>
        <ul className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-1">
          {(Object.keys(FEATURES) as FeatureKey[]).map((k) => (
            <li key={k}>
              <label className="flex items-center gap-2.5 py-1">
                <input type="checkbox" className="h-5 w-5 accent-carbon" checked={!!c.features[k]} onChange={(e) => data.update("clinics", c.id, { features: { ...c.features, [k]: e.target.checked } })} />
                <span>{FEATURES[k].label}</span>
                {FEATURES[k].plan === "pro" && <ProBadge />}
                {!FEATURES[k].ready && <span className="text-sm text-ink-soft">(próximamente)</span>}
              </label>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function NewClinic({ taken }: { taken: (slug: string) => boolean }) {
  const [f, setF] = useState({ name: "", slug: "", email: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string; share?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const clash = !!f.slug && taken(f.slug);

  async function create(e: React.FormEvent) {
    e.preventDefault();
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
      const email = f.email.trim().toLowerCase();
      if (email) await data.invite(email, "admin", c.id);
      setMsg({ ok: true, text: `${c.name} creado.${email ? ` ${email} ya puede activar su cuenta.` : ""}`, share: email ? inviteMessage(c.name, email) : undefined });
      setF({ name: "", slug: "", email: "" });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo crear." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={create} className="lg:sticky lg:top-24 rounded-[4px] border border-line bg-paper p-5 space-y-4">
      <h2 className="text-xl font-bold">Nuevo consultorio</h2>
      <Field label="Nombre"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, slug: slugify(e.target.value) })} /></Field>
      <Field label="Dirección web" hint={clash ? "Esa dirección ya está en uso." : `Su página: /c/${f.slug || "…"}`}><Input required value={f.slug} onChange={(e) => setF({ ...f, slug: slugify(e.target.value) })} /></Field>
      <Field label="Correo del dentista a cargo" hint="Opcional. Le llega el acceso al activar su cuenta con este correo."><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      {msg && <Result msg={msg} />}
      <Button className="w-full" disabled={busy || !f.name.trim() || !f.slug || clash}>{busy ? "Creando…" : "Crear consultorio"}</Button>
    </form>
  );
}

function Result({ msg, className }: { msg: { ok: boolean; text: string; share?: string }; className?: string }) {
  return (
    <div className={cx("rounded-[4px] px-4 py-3 font-semibold", msg.ok ? "bg-ok-soft text-ok" : "bg-caries-soft text-caries", className)} role={msg.ok ? "status" : "alert"}>
      {msg.text}
      {msg.share && (
        <a className="mt-1 block underline underline-offset-4" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(msg.share)}`}>Enviarle el aviso por WhatsApp</a>
      )}
    </div>
  );
}
