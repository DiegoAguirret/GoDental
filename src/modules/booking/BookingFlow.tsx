"use client";

import { useCallback, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { data, useLive } from "@/core/data";
import { dayLabel, fmtDate, fmtTime, isDni, soles, waLink } from "@/core/format";
import { bookedNoticeMessage } from "@/modules/messaging/whatsapp";
import { hasFeature } from "@/core/features";
import { priceLabel } from "@/core/price";
import { cciLabel, payMethods, type PayMethod } from "@/core/payment";
import type { Clinic, Service } from "@/core/types";
import { Button, Field, Input, cx } from "@/components/ui";
import { MAX, isEmail, isPersonName } from "@/core/validate";
import { DentistAvatar } from "@/components/DentistBadge";
import { bookableDentists, depositAmount, freeSlots, hasTeam, nextDays, opensOn } from "@/modules/scheduling/service";
import { BookingError, createBooking, findPatientByDni } from "./service";

type Step = "servicio" | "dentista" | "horario" | "datos" | "adelanto" | "listo";
const STEPS: { key: Step; label: string }[] = [
  { key: "servicio", label: "Servicio" },
  { key: "dentista", label: "Dentista" },
  { key: "horario", label: "Horario" },
  { key: "datos", label: "Tus datos" },
  { key: "adelanto", label: "Adelanto" },
  { key: "listo", label: "Listo" },
];

export function BookingFlow({ clinic, initialService, initialStart, initialDentistId, onClose }: { clinic: Clinic; initialService?: Service; initialStart?: Date; initialDentistId?: string; onClose: () => void }) {
  const services = useLive(() => data.list("services", { clinicId: clinic.id }), [clinic.id]);
  const appointments = useLive(() => data.busy(clinic.id), [clinic.id]);
  const dentistRows = useLive(() => data.list("dentists", { clinicId: clinic.id }), [clinic.id]);
  const dentists = useMemo(() => (dentistRows ?? []).filter((d) => d.active), [dentistRows]);
  const [dentistId, setDentistId] = useState(initialDentistId ?? ""); // "" = el primero disponible
  const [service, setService] = useState<Service | undefined>(initialService);
  // Día elegido por el paciente; sin elegir, se muestra el primero con horarios libres.
  const [pickedDay, setDay] = useState<Date | undefined>(() => {
    if (!initialStart) return undefined;
    const d = new Date(initialStart);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [start, setStart] = useState<Date | undefined>(initialStart);
  const [step, setStep] = useState<Step>(initialService ? (initialStart ? "datos" : "horario") : "servicio");
  const [form, setForm] = useState({ dni: "", firstName: "", lastName: "", phone: "", email: "" });
  const [known, setKnown] = useState(false);
  // Medios que ofrece el consultorio; sin ninguno configurado se muestra Yape/Plin como siempre.
  const methods = useMemo<PayMethod[]>(() => {
    const m = payMethods(clinic);
    return m.length ? m : ["yape", "plin"];
  }, [clinic]);
  const [dep, setDep] = useState<{ method: PayMethod; op: string; file?: File; accept: boolean }>(() => ({ method: methods[0], op: "", accept: false }));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ needsDeposit: boolean; dentistId?: string } | null>(null);

  const deposit = service ? depositAmount(service) : 0;
  const needsDeposit = deposit > 0 && hasFeature(clinic, "adelantoYape");
  const team = hasTeam(dentists);
  const choices = bookableDentists(dentists, service);
  const chosen = choices.find((d) => d.id === dentistId);
  const visibleSteps = STEPS.filter((s) => (s.key !== "adelanto" || needsDeposit) && (s.key !== "dentista" || choices.length > 1));
  const pickService = (s: Service) => {
    const keep = !!dentistId && bookableDentists(dentists, s).some((d) => d.id === dentistId);
    setService(s);
    setStart(undefined);
    setDay(undefined);
    if (!keep) setDentistId("");
    setStep(!keep && bookableDentists(dentists, s).length > 1 ? "dentista" : "horario");
  };
  const stepIndex = visibleSteps.findIndex((s) => s.key === step);

  // Si el DNI ya existe en este consultorio, se completan sus datos.
  async function onDni(value: string) {
    const dni = value.replace(/\D/g, "");
    setForm((f) => ({ ...f, dni }));
    if (!isDni(dni)) return setKnown(false);
    const p = await findPatientByDni(clinic.id, dni);
    setKnown(!!p);
    if (p) setForm((f) => ({ ...f, firstName: p.firstName, lastName: p.lastName, phone: f.phone || p.phone.replace(/^51/, ""), email: f.email || p.email || "" }));
  }

  const only = dentistId || undefined;
  const days = useMemo(() => nextDays(14), []);
  const slotsOn = useCallback(
    (d: Date) => (service && appointments ? freeSlots(clinic, service, d, appointments, { dentists, dentistId: only }) : []),
    [service, appointments, clinic, dentists, only],
  );
  const day = useMemo(() => pickedDay ?? days.find((d) => slotsOn(d).length > 0) ?? days[0], [pickedDay, days, slotsOn]);
  const slots = useMemo(() => slotsOn(day), [slotsOn, day]);
  const withWho = team ? (chosen ? `con ${chosen.name}` : "con el primer dentista disponible") : "";

  // Cada campo dice qué le falta en cuanto tiene algo escrito; vacío no se marca hasta que el paciente lo llene.
  const bad = {
    dni: form.dni && !isDni(form.dni) ? "El DNI tiene 8 dígitos." : null,
    firstName: form.firstName.trim() && !isPersonName(form.firstName.trim()) ? "Escribe al menos 2 letras." : null,
    lastName: form.lastName.trim() && !isPersonName(form.lastName.trim()) ? "Escribe al menos 2 letras." : null,
    phone: form.phone.trim() && !/^9\d{8}$/.test(form.phone.replace(/\D/g, "")) ? "Son 9 dígitos y empieza con 9." : null,
    email: form.email.trim() && !isEmail(form.email.trim().toLowerCase()) ? "Revisa el correo (ej. nombre@gmail.com)." : null,
  };
  const datosOk = isDni(form.dni) && !!form.firstName.trim() && !!form.lastName.trim() && !!form.phone.trim() && !Object.values(bad).some(Boolean);
  const depOk = dep.file && dep.op.length >= 6 && dep.accept;

  async function submit() {
    if (!service || !start) return;
    setBusy(true);
    setError("");
    try {
      const r = await createBooking({
        clinic,
        service,
        start,
        source: "web",
        dentistId: dentistId || undefined,
        patient: { dni: form.dni, firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: "51" + form.phone.replace(/\s/g, ""), email: form.email.trim() || undefined },
        deposit: needsDeposit && dep.file ? { method: dep.method, operationNumber: dep.op, screenshot: dep.file } : undefined,
      });
      setResult({ needsDeposit: r.needsDeposit, dentistId: r.dentistId });
      setStep("listo");
    } catch (e) {
      setError(e instanceof BookingError ? e.message : "No se pudo guardar la reserva. Revisa tu conexión e inténtalo otra vez.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/40" role="dialog" aria-modal="true" aria-label="Reservar cita" onClick={onClose}>
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
        className="w-full sm:max-w-xl max-h-[94vh] overflow-y-auto bg-paper rounded-t-3xl sm:rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-paper/95 backdrop-blur px-6 pt-5 pb-4 border-b border-line z-10">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-bold">Reservar cita</h2>
            <button onClick={onClose} className="h-10 w-10 rounded-full hover:bg-ink/5 text-2xl leading-none" aria-label="Cerrar">×</button>
          </div>
          <ol className="mt-3 flex gap-1.5" aria-label="Pasos">
            {visibleSteps.map((s, i) => (
              <li key={s.key} className="flex-1">
                <div className={cx("h-1.5 rounded-full transition-colors", i <= stepIndex ? "bg-carbon" : "bg-line")} />
                <span className={cx("mt-1 block text-xs", i === stepIndex ? "text-ink font-semibold" : "text-ink-soft")}>{s.label}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="px-6 py-6">
          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }}>
              {step === "servicio" && (
                <ul className="divide-y divide-line">
                  {services?.filter((s) => s.bookable && (!team || bookableDentists(dentists, s).some((d) => !dentistId || d.id === dentistId))).sort((a, b) => a.order - b.order).map((s) => (
                    <li key={s.id}>
                      <button className="w-full text-left py-4 flex items-start justify-between gap-4 hover:bg-enamel -mx-2 px-2 rounded-xl" onClick={() => pickService(s)}>
                        <span>
                          <span className="block font-semibold text-lg">{s.name}</span>
                          <span className="block text-ink-soft text-[15px]">{s.durationMin} min{depositAmount(s) > 0 && ` · adelanto ${soles(depositAmount(s))}`}</span>
                        </span>
                        <span className="font-display text-xl font-bold whitespace-nowrap">{priceLabel(s)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {step === "dentista" && service && (
                <div>
                  <p className="text-ink-soft mb-4">{service.name} · ¿Con quién quieres atenderte?</p>
                  <ul className="space-y-2">
                    {[undefined, ...choices].map((d) => {
                      const on = (d?.id ?? "") === dentistId;
                      return (
                        <li key={d?.id ?? "primero"}>
                          <button
                            onClick={() => {
                              setDentistId(d?.id ?? "");
                              setStart(undefined);
                              setDay(undefined);
                              setStep("horario");
                            }}
                            className={cx("flex w-full items-center gap-4 rounded-2xl border p-3.5 text-left", on ? "border-carbon bg-carbon-soft" : "border-line hover:border-ink/40")}
                          >
                            {d ? (
                              <DentistAvatar dentist={d} size={48} />
                            ) : (
                              <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-ink text-white">
                                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                              </span>
                            )}
                            <span className="min-w-0">
                              <span className="block text-lg font-semibold">{d ? d.name : "El primero disponible"}</span>
                              <span className="block text-[15px] text-ink-soft">{d ? d.specialty || "Dentista" : "Te mostramos más horarios para elegir"}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <button className="mt-6 text-carbon font-semibold" onClick={() => setStep("servicio")}>Cambiar servicio</button>
                </div>
              )}

              {step === "horario" && service && (
                <div>
                  <p className="text-ink-soft mb-4">
                    {service.name} · {service.durationMin} min
                    {withWho && <> · {withWho}</>}
                    {choices.length > 1 && (
                      <button className="ml-2 font-semibold text-carbon" onClick={() => setStep("dentista")}>Cambiar</button>
                    )}
                  </p>
                  <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1" role="listbox" aria-label="Día">
                    {days.map((d) => {
                      const closed = !opensOn(clinic, service, d, { dentists, dentistId: only });
                      const active = d.getTime() === day.getTime();
                      return (
                        <button
                          key={d.toISOString()}
                          disabled={closed}
                          onClick={() => setDay(d)}
                          className={cx("shrink-0 rounded-xl px-3.5 py-2 border text-center min-w-[68px]", active ? "bg-ink text-white border-ink" : "border-line hover:border-ink/40", closed && "opacity-35")}
                        >
                          <span className="block text-sm capitalize">{dayLabel(d)}</span>
                          <span className="block font-display font-bold text-lg">{d.getDate()}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-5 grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {slots.map((t) => (
                      <button
                        key={t.toISOString()}
                        onClick={() => {
                          setStart(t);
                          setStep("datos");
                        }}
                        className={cx("min-h-12 rounded-xl border font-semibold py-2 leading-tight text-center", start?.getTime() === t.getTime() ? "bg-carbon text-white border-carbon" : "border-line hover:border-carbon hover:text-carbon")}
                      >
                        {fmtTime(t.toISOString())}
                      </button>
                    ))}
                  </div>
                  {slots.length === 0 && <p className="mt-4 text-ink-soft">No quedan horarios este día. Prueba con otro día.</p>}
                  <button className="mt-6 text-carbon font-semibold" onClick={() => setStep("servicio")}>Cambiar servicio</button>
                </div>
              )}

              {step === "datos" && service && start && (
                <div className="space-y-4">
                  <p className="rounded-xl bg-enamel px-4 py-3">
                    <b>{service.name}</b>
                    <br />
                    <span>{fmtDate(start.toISOString())}</span>, {fmtTime(start.toISOString())}
                    {withWho && (
                      <>
                        <br />
                        <span className="text-ink-soft">{withWho[0].toUpperCase() + withWho.slice(1)}</span>
                      </>
                    )}
                  </p>
                  <Field label="DNI" hint={known ? "Ya eres paciente: completamos tus datos." : "8 dígitos. Lo usamos para encontrar tu historia."} error={form.dni.length === 8 ? bad.dni : null}>
                    <Input kind="digits" maxLength={8} autoComplete="off" value={form.dni} onChange={(e) => onDni(e.target.value)} autoFocus />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Nombres" error={bad.firstName}>
                      <Input kind="name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} autoComplete="given-name" />
                    </Field>
                    <Field label="Apellidos" error={bad.lastName}>
                      <Input kind="name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} autoComplete="family-name" />
                    </Field>
                  </div>
                  <Field label="Celular (WhatsApp)" hint="Te escribiremos por aquí para confirmar." error={form.phone.replace(/\D/g, "").length >= 9 ? bad.phone : null}>
                    <Input kind="phone" maxLength={11} placeholder="999 742 152" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/\+/g, "") })} autoComplete="tel-national" />
                  </Field>
                  <Field label="Correo (opcional)" hint="Para entrar a tu cuenta de paciente." error={bad.email}>
                    <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
                  </Field>
                  {error && <p className="rounded-xl bg-caries-soft text-caries px-4 py-3 font-semibold" role="alert">{error}</p>}
                  <div className="flex gap-3 pt-2">
                    <Button variant="ghost" onClick={() => setStep("horario")}>Atrás</Button>
                    <Button className="flex-1" size="lg" disabled={!datosOk || busy} onClick={() => (needsDeposit ? setStep("adelanto") : submit())}>
                      {needsDeposit ? "Continuar al adelanto" : busy ? "Reservando…" : "Reservar cita"}
                    </Button>
                  </div>
                </div>
              )}

              {step === "adelanto" && service && (
                <div className="space-y-4">
                  {methods.length > 1 && (
                    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${methods.length}, minmax(0, 1fr))` }} role="radiogroup" aria-label="Medio de pago">
                      {methods.map((m) => (
                        <button key={m} type="button" role="radio" aria-checked={dep.method === m} onClick={() => setDep({ ...dep, method: m })} className={cx("min-h-11 rounded-xl border px-2 py-2 text-center font-semibold leading-tight", dep.method === m ? "border-carbon bg-carbon-soft text-carbon" : "border-line")}>
                          {PAY_LABEL[m]}
                        </button>
                      ))}
                    </div>
                  )}
                  {dep.method === "transferencia" ? (
                    <div className="rounded-2xl bg-enamel p-5">
                      <p className="text-[15px] text-ink-soft">Para separar tu horario, transfiere</p>
                      <p className="font-display text-4xl font-bold mt-1">{soles(deposit)}</p>
                      <dl className="mt-3 grid gap-1.5">
                        <BankRow label="Banco" value={clinic.bankName ?? ""} />
                        {clinic.bankAccount?.trim() && <BankRow label="Cuenta" value={clinic.bankAccount} copy />}
                        {clinic.bankCci?.trim() && <BankRow label="CCI" value={cciLabel(clinic.bankCci)} copy />}
                        <BankRow label="Titular" value={clinic.bankHolder ?? ""} />
                      </dl>
                      {clinic.bankAccount?.trim() && clinic.bankCci?.trim() && <p className="mt-3 text-sm text-ink-soft">Desde otro banco, usa el CCI.</p>}
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-[#f4ecf7] p-5">
                      <p className="text-[15px] text-ink-soft">Para separar tu horario, {dep.method === "plin" ? "plinea" : "yapea"}</p>
                      <p className="font-display text-4xl font-bold mt-1">{soles(deposit)}</p>
                      <p className="mt-3">
                        al número <b className="text-lg tracking-wide">{clinic.yapeNumber}</b>
                        <br />a nombre de {clinic.yapeHolder}
                      </p>
                    </div>
                  )}
                  <p className="text-[15px] text-ink-soft">{clinic.depositPolicy}</p>
                  <Field label={dep.method === "transferencia" ? "Captura de la constancia" : "Captura del pago"}>
                    <label className={cx("flex items-center gap-4 rounded-xl border-2 border-dashed p-4 cursor-pointer", dep.file ? "border-ok bg-ok-soft" : "border-line hover:border-carbon")}>
                      <input type="file" accept="image/*" className="sr-only" onChange={(e) => setDep({ ...dep, file: e.target.files?.[0] })} />
                      {dep.file ? <img src={URL.createObjectURL(dep.file)} alt="Captura subida" className="h-20 w-14 object-cover rounded-md" /> : <span className="h-20 w-14 rounded-md bg-enamel grid place-items-center text-2xl">+</span>}
                      <span>{dep.file ? <><b>Captura lista.</b><br /><span className="text-sm">Toca para cambiarla</span></> : `Toca para subir la captura ${UPLOAD_OF[dep.method]}`}</span>
                    </label>
                  </Field>
                  <Field label="Número de operación" hint={dep.method === "transferencia" ? "Aparece en la constancia de tu transferencia. Así evitamos confusiones." : "Aparece en tu captura. Así evitamos confusiones."}>
                    <Input kind="digits" maxLength={MAX.operationNumber} value={dep.op} onChange={(e) => setDep({ ...dep, op: e.target.value })} />
                  </Field>
                  <label className="flex gap-3 items-start">
                    <input type="checkbox" className="mt-1 h-5 w-5 accent-carbon" checked={dep.accept} onChange={(e) => setDep({ ...dep, accept: e.target.checked })} />
                    <span className="text-[15px]">Acepto la política del adelanto.</span>
                  </label>
                  {error && <p className="rounded-xl bg-caries-soft text-caries px-4 py-3 font-semibold">{error}</p>}
                  <div className="flex gap-3 pt-2">
                    <Button variant="ghost" onClick={() => setStep("datos")}>Atrás</Button>
                    <Button className="flex-1" size="lg" disabled={!depOk || busy} onClick={submit}>{busy ? "Enviando…" : "Enviar adelanto y reservar"}</Button>
                  </div>
                </div>
              )}

              {step === "listo" && service && start && (
                <div className="text-center py-4">
                  <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }} className={cx("mx-auto h-20 w-20 rounded-full grid place-items-center text-4xl", result?.needsDeposit ? "bg-wait-soft text-wait" : "bg-ok-soft text-ok")} aria-hidden>
                    {result?.needsDeposit ? "⏳" : "✓"}
                  </motion.div>
                  <h3 className="mt-4 text-3xl font-bold">{result?.needsDeposit ? "Reserva recibida" : "Cita reservada"}</h3>
                  <p className="mt-2 text-lg">
                    <span>{fmtDate(start.toISOString())}</span>, {fmtTime(start.toISOString())}
                    <br />
                    {service.name}
                    {(() => {
                      const d = dentists.find((x) => x.id === result?.dentistId);
                      return d && <><br /><span className="text-ink-soft">Te atiende {d.name}</span></>;
                    })()}
                  </p>
                  <p className="mt-3 text-ink-soft max-w-sm mx-auto">
                    {result?.needsDeposit
                      ? "Guardamos tu horario por 2 horas mientras el consultorio revisa tu adelanto. Te avisaremos por WhatsApp."
                      : "Te enviaremos un recordatorio por WhatsApp un día antes."}
                  </p>
                  <div className="mt-6 flex flex-col gap-3">
                    <a
                      className="min-h-12 rounded-xl bg-wa text-white font-semibold grid place-items-center py-2 leading-tight text-center"
                      target="_blank"
                      rel="noreferrer"
                      href={waLink(clinic.whatsappClinic, bookedNoticeMessage({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), dni: form.dni, service: service.name, dentist: dentists.find((x) => x.id === result?.dentistId)?.name, start: start.toISOString(), deposit: result?.needsDeposit ? { method: dep.method, operation: dep.op.trim() } : undefined }))}
                    >
                      Avisar al consultorio por WhatsApp
                    </a>
                    <Button variant="ghost" onClick={onClose}>Cerrar</Button>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

const PAY_LABEL: Record<PayMethod, string> = { yape: "Yape", plin: "Plin", transferencia: "Transferencia" };
const UPLOAD_OF: Record<PayMethod, string> = { yape: "de tu Yape", plin: "de tu Plin", transferencia: "de la transferencia" };

// Un dato de la cuenta del consultorio; el número de cuenta y el CCI se pueden copiar para pegarlos en la app del banco.
function BankRow({ label, value, copy }: { label: string; value: string; copy?: boolean }) {
  const [copied, setCopied] = useState(false);
  async function doCopy() {
    try {
      await navigator.clipboard.writeText(value.replace(/[-\s]/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso para copiar: el número queda a la vista para copiarlo a mano.
    }
  }
  return (
    <div>
      <dt className="text-sm text-ink-soft">{label}</dt>
      <dd className="flex min-h-9 flex-wrap items-center gap-x-3">
        <span className="mr-auto min-w-0 text-[15px] font-semibold tabular-nums [overflow-wrap:anywhere]">{value}</span>
        {copy && (
          <button type="button" onClick={doCopy} className="-mx-3 min-h-9 shrink-0 rounded-lg px-3 py-1.5 text-center text-sm font-semibold leading-tight text-carbon hover:bg-carbon-soft" aria-live="polite">
            {copied ? "Copiado" : <>Copiar<span className="sr-only"> {label === "CCI" ? "CCI" : label.toLowerCase()}</span></>}
          </button>
        )}
      </dd>
    </div>
  );
}
