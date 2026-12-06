"use client";

import { useState } from "react";
import { data, useLive } from "@/core/data";
import type { StaffRole, TeamMember } from "@/core/data/adapter";
import type { Clinic } from "@/core/types";
import { Button, Field, Input, cx } from "@/components/ui";
import { waLink } from "@/core/format";
import { inviteMessage } from "@/modules/messaging/whatsapp";
import { PLAN_LIMITS, limitReached, planName } from "@/core/plans";

const ROLES: { id: StaffRole; label: string; detail: string }[] = [
  { id: "staff", label: "Asistente", detail: "Agenda, pacientes, adelantos e historias clínicas. No cambia precios ni la configuración." },
  { id: "admin", label: "Dentista a cargo", detail: "Todo lo anterior, más configuración, precios y equipo." },
];

export const roleLabel = (r: StaffRole) => ROLES.find((x) => x.id === r)!.label;

export function TeamEditor({ clinic }: { clinic: Clinic }) {
  const team = useLive(() => data.team(clinic.id), [clinic.id]);
  const [f, setF] = useState<{ email: string; role: StaffRole }>({ email: "", role: "staff" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string; share?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Cupos del plan por rol (core/plans): asistentes y dentistas a cargo, contando invitaciones pendientes.
  const used = (r: StaffRole) => team?.filter((m) => m.role === r).length ?? 0;
  const isFull = (r: StaffRole) => !!team && used(r) >= PLAN_LIMITS[clinic.plan][r];
  const roleFull = isFull(f.role);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const email = f.email.trim().toLowerCase();
      await data.invite(email, f.role, clinic.id);
      setMsg({ ok: true, text: `Invitación lista para ${email}. Avísale para que active su cuenta.`, share: inviteMessage(clinic, email, f.role) });
      setF({ email: "", role: f.role });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo invitar." });
    } finally {
      setBusy(false);
    }
  }

  async function remove(m: TeamMember) {
    const who = m.email;
    if (!confirm(m.pending ? `¿Cancelar la invitación de ${who}?` : `¿Quitar a ${who} del equipo? Ya no podrá entrar al panel de ${clinic.name}.`)) return;
    if (m.pending && m.invitationId) await data.cancelInvitation(m.invitationId);
    else if (m.userId) await data.removeMember(clinic.id, m.userId);
  }

  return (
    <div className="grid lg:grid-cols-[1fr_380px] gap-8 items-start">
      <section aria-labelledby="equipo-titulo">
        <h2 id="equipo-titulo" className="text-2xl font-bold">Quiénes entran al panel</h2>
        <p className="mt-1 text-ink-soft">Nadie entra sin invitación. Cada persona entra con su propio correo: con su cuenta de Google o con una contraseña.</p>
        <ul className="mt-5 divide-y divide-line border-y border-line">
          {!team && <li className="py-4 text-ink-soft">Cargando…</li>}
          {team?.map((m) => (
            <li key={m.userId ?? m.invitationId} className="py-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-carbon-soft font-display font-bold text-carbon uppercase" aria-hidden>{m.email[0]}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{m.email}{m.isMe && <span className="text-ink-soft font-normal"> · tú</span>}</p>
                <p className="text-[15px] text-ink-soft">
                  {roleLabel(m.role)}
                  {m.pending && <span className="ml-2 rounded-full bg-wait-soft px-2 py-0.5 text-sm font-semibold text-wait">Falta activar</span>}
                </p>
              </div>
              {m.pending && (
                <a className="min-h-9 px-3 rounded-xl border border-line text-sm font-semibold grid place-items-center hover:bg-ink/5 py-2 leading-tight text-center" target="_blank" rel="noreferrer" href={waLink("", inviteMessage(clinic, m.email, m.role))}>
                  Reenviar por WhatsApp
                </a>
              )}
              {!m.isMe && (
                <Button variant="ghost" size="sm" onClick={() => remove(m)}>{m.pending ? "Cancelar" : "Quitar"}</Button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={invite} className="rounded-xl bg-paper border border-line p-5 space-y-4" aria-labelledby="invitar-titulo">
        <h2 id="invitar-titulo" className="text-xl font-bold">Invitar a alguien</h2>
        <Field label="Correo de la persona"><Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="nombre@correo.com" /></Field>
        <fieldset>
          <legend className="text-sm font-semibold mb-1.5">Qué podrá hacer</legend>
          <div className="space-y-2">
            {ROLES.map((r) => (
              <label key={r.id} className={cx("flex gap-3 rounded-xl border p-3 cursor-pointer", f.role === r.id ? "border-carbon bg-carbon-soft/50" : "border-line hover:bg-ink/[0.03]")}>
                <input type="radio" name="rol" className="mt-1 h-4 w-4 accent-carbon" checked={f.role === r.id} onChange={() => setF({ ...f, role: r.id })} />
                <span>
                  <b className="block">{r.label}</b>
                  <span className="text-[15px] text-ink-soft">{r.detail}</span>
                  {team && <span className={cx("mt-1 block text-sm tabular-nums", isFull(r.id) ? "font-semibold text-wait" : "text-ink-soft")}>{used(r.id)} de {PLAN_LIMITS[clinic.plan][r.id]} en tu plan {planName(clinic.plan)}</span>}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {msg && (
          <div className={cx("rounded-xl px-4 py-3 font-semibold", msg.ok ? "bg-ok-soft text-ok" : "bg-caries-soft text-caries")} role={msg.ok ? "status" : "alert"}>
            {msg.text}
            {msg.share && (
              <a className="mt-2 block underline underline-offset-4" target="_blank" rel="noreferrer" href={waLink("", msg.share)}>Enviarle el aviso por WhatsApp</a>
            )}
          </div>
        )}
        {roleFull && !msg && <p className="rounded-xl bg-wait-soft px-4 py-3 text-[15px] font-semibold text-wait" role="status">{limitReached(clinic.plan, f.role)} Quita a alguien o cancela una invitación para liberar un cupo.</p>}
        <Button className="w-full" disabled={busy || roleFull}>{busy ? "Invitando…" : "Invitar"}</Button>
      </form>
    </div>
  );
}
