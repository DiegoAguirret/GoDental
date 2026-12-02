"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { data, useLive } from "@/core/data";
import { Button, Field, Input } from "@/components/ui";
import { GoDentalLogo } from "@/components/Brand";
import { Arch3D } from "@/modules/site/three/Arch3D";
import { Splash, homeFor, safeNext } from "./AuthGate";

type Mode = "entrar" | "activar" | "olvide" | "nueva";
type Msg = { ok: boolean; text: string } | null;

// Única puerta para el equipo de los consultorios y el administrador de GoDental.
// Después de entrar, cada quien va a su zona según su rol.
export function StaffLogin() {
  const params = useSearchParams();
  const router = useRouter();
  const access = useLive(() => data.access(), []);
  const recovering = params.get("nueva") === "1";
  const [mode, setMode] = useState<Mode>(recovering ? "nueva" : "entrar");
  const next = safeNext(params.get("next"));
  const home = access?.userId ? homeFor(access) : null;

  useEffect(() => {
    if (home && mode !== "nueva") router.replace(next ?? home);
  }, [home, mode, next, router]);

  if (!access || (home && mode !== "nueva")) return <Splash />;

  return (
    <Layout>
      <AnimatePresence mode="wait">
        <motion.div key={access.userId && mode !== "nueva" ? "sin-acceso" : mode} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
          {access.userId && mode !== "nueva" ? (
            <NoAccess email={access.email ?? ""} />
          ) : mode === "nueva" ? (
            <NewPassword onDone={() => router.replace(next ?? (access.userId ? homeFor(access) : null) ?? "/ingresar")} />
          ) : mode === "olvide" ? (
            <Forgot onBack={() => setMode("entrar")} />
          ) : (
            <Credentials mode={mode} setMode={setMode} />
          )}
        </motion.div>
      </AnimatePresence>
    </Layout>
  );
}

function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="flex-1 grid lg:grid-cols-[1.05fr_1fr] min-h-svh">
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[radial-gradient(90%_70%_at_50%_42%,#2b44b8_0%,#13206a_38%,#080f33_72%,#050a22_100%)] p-12 text-white">
        <Link href="/" aria-label="GoDental, inicio"><GoDentalLogo invert size={36} /></Link>
        <Arch3D className="mx-auto w-full max-w-[600px] h-[min(60svh,560px)]" view="mordida" initialMarks={{ "16": "restauracion", "36": "restauracion", "45": "caries" }} />
        <ul className="grid grid-cols-3 gap-6 text-[15px] text-white/75">
          <li><b className="block font-display text-lg text-white">Dentistas</b>Agenda, pacientes e historias clínicas.</li>
          <li><b className="block font-display text-lg text-white">Asistentes</b>Citas, adelantos y recepción.</li>
          <li><b className="block font-display text-lg text-white">Pacientes</b>Entran desde la página de su consultorio.</li>
        </ul>
      </aside>
      <main className="flex flex-col px-6 py-10 sm:px-14">
        <Link href="/" className="lg:hidden" aria-label="GoDental, inicio"><GoDentalLogo size={32} /></Link>
        <div className="my-auto w-full max-w-[420px] mx-auto py-10">{children}</div>
        <p className="text-center text-[15px] text-ink-soft">¿Eres paciente? Tu cuenta está en la página de tu consultorio, en <b>Ingresar → Soy paciente</b>.</p>
      </main>
    </div>
  );
}

function Notice({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return <p className={msg.ok ? "rounded-[4px] bg-ok-soft text-ok px-4 py-3 font-semibold" : "rounded-[4px] bg-caries-soft text-caries px-4 py-3 font-semibold"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>;
}

function PasswordInput({ value, onChange, autoComplete }: { value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input type={show ? "text" : "password"} autoComplete={autoComplete} required minLength={8} value={value} onChange={(e) => onChange(e.target.value)} className="pr-24" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 h-9 px-3 rounded-[4px] text-[15px] font-semibold text-carbon hover:bg-carbon-soft" aria-pressed={show}>
        {show ? "Ocultar" : "Mostrar"}
      </button>
    </div>
  );
}

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  async function run(fn: () => Promise<Msg | void>) {
    setBusy(true);
    setMsg(null);
    try {
      const m = await fn();
      if (m) setMsg(m);
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "No se pudo completar. Revisa tu conexión." });
    } finally {
      setBusy(false);
    }
  }
  return { busy, msg, run };
}

function Credentials({ mode, setMode }: { mode: "entrar" | "activar"; setMode: (m: Mode) => void }) {
  const [f, setF] = useState({ email: "", password: "" });
  const { busy, msg, run } = useSubmit();
  const entrar = mode === "entrar";

  return (
    <>
      <h1 className="text-[clamp(2.2rem,4vw,3rem)] font-extrabold">{entrar ? "Ingresar" : "Activa tu cuenta"}</h1>
      <p className="mt-3 text-[18px] text-ink-soft">
        {entrar ? "Para el equipo de los consultorios. Entra con tu correo y tu contraseña." : "Si el dentista a cargo te invitó, crea aquí tu contraseña. Usa el mismo correo con el que te invitaron."}
      </p>
      <form
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const email = f.email.trim().toLowerCase();
            if (entrar) return data.signIn(email, f.password);
            const r = await data.signUp(email, f.password);
            if (r.needsConfirmation) return { ok: true, text: `Listo. Te enviamos un correo a ${email}: ábrelo para confirmar y luego vuelve a entrar aquí.` };
          });
        }}
      >
        <Field label="Correo"><Input type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={entrar ? "Contraseña" : "Crea una contraseña"} hint={entrar ? undefined : "Al menos 8 caracteres. Evita fechas o tu DNI."}>
          <PasswordInput value={f.password} onChange={(v) => setF({ ...f, password: v })} autoComplete={entrar ? "current-password" : "new-password"} />
        </Field>
        {entrar && (
          <button type="button" onClick={() => setMode("olvide")} className="font-semibold text-carbon hover:underline underline-offset-4">¿Olvidaste tu contraseña?</button>
        )}
        <Notice msg={msg} />
        <Button size="lg" className="w-full" disabled={busy}>{busy ? "Un momento…" : entrar ? "Entrar" : "Activar mi cuenta"}</Button>
      </form>
      <div className="mt-8 border-t border-line pt-6">
        <p className="text-ink-soft">{entrar ? "¿Te invitaron a un consultorio y es tu primera vez?" : "¿Ya tienes contraseña?"}</p>
        <button className="mt-1 font-semibold text-carbon hover:underline underline-offset-4" onClick={() => setMode(entrar ? "activar" : "entrar")}>
          {entrar ? "Activar mi cuenta" : "Entrar con mi cuenta"}
        </button>
      </div>
    </>
  );
}

function Forgot({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const { busy, msg, run } = useSubmit();
  return (
    <>
      <h1 className="text-[clamp(2.2rem,4vw,3rem)] font-extrabold">Recupera tu acceso</h1>
      <p className="mt-3 text-[18px] text-ink-soft">Te enviamos un enlace para crear una contraseña nueva.</p>
      <form
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await data.sendPasswordReset(email.trim().toLowerCase());
            return { ok: true, text: "Si ese correo tiene cuenta, te llegará el enlace en unos minutos. Revisa también la carpeta de spam." };
          });
        }}
      >
        <Field label="Correo"><Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Notice msg={msg} />
        <Button size="lg" className="w-full" disabled={busy}>{busy ? "Enviando…" : "Enviar enlace"}</Button>
      </form>
      <button className="mt-6 font-semibold text-carbon hover:underline underline-offset-4" onClick={onBack}>‹ Volver a ingresar</button>
    </>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState("");
  const { busy, msg, run } = useSubmit();
  return (
    <>
      <h1 className="text-[clamp(2.2rem,4vw,3rem)] font-extrabold">Crea tu nueva contraseña</h1>
      <p className="mt-3 text-[18px] text-ink-soft">Al guardarla, entras directo a tu panel.</p>
      <form
        className="mt-8 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await data.updatePassword(pw);
            onDone();
          });
        }}
      >
        <Field label="Contraseña nueva" hint="Al menos 8 caracteres."><PasswordInput value={pw} onChange={setPw} autoComplete="new-password" /></Field>
        <Notice msg={msg} />
        <Button size="lg" className="w-full" disabled={busy}>{busy ? "Guardando…" : "Guardar y entrar"}</Button>
      </form>
    </>
  );
}

function NoAccess({ email }: { email: string }) {
  return (
    <>
      <h1 className="text-[clamp(2rem,3.6vw,2.8rem)] font-extrabold">Tu cuenta aún no tiene un consultorio</h1>
      <p className="mt-3 text-[18px] text-ink-soft">
        Entraste como <b className="text-ink">{email}</b>. Para ver un panel, el dentista a cargo debe invitarte con este mismo correo desde <b className="text-ink">Configuración → Equipo</b>. Cuando lo haga, vuelve a entrar.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button onClick={() => location.reload()}>Ya me invitaron</Button>
        <Button variant="ghost" onClick={() => data.signOut()}>Cerrar sesión</Button>
      </div>
    </>
  );
}
