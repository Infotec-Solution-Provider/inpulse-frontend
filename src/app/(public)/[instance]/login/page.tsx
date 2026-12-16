"use client";

import { AuthContext } from "@/app/auth-context";
import { ArrowRight, Building2, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { type FormEvent, use, useContext, useEffect, useRef, useState } from "react";
import styles from "../../access.module.css";

export default function Login({ params }: { params: Promise<{ instance: string }> }) {
  const { instance } = use(params);
  const { signIn } = useContext(AuthContext);
  const [showPassword, setShowPassword] = useState(false);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  useEffect(() => setReady(true), []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    submitting.current = true;
    setPending(true);
    try {
      await signIn(instance, { login: String(data.get("login")), password: String(data.get("password")) });
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <h1>Entrar no CRM</h1>
      <p className={styles.company}>
        <Building2 size={16} aria-hidden="true" />
        <span>Empresa <strong>{instance}</strong></span>
        <Link href="/?trocar=1" aria-label="Trocar empresa">Trocar</Link>
      </p>
      <form className={styles.form} method="post" onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label htmlFor="login">Login</label>
          <input
            id="login"
            name="login"
            placeholder="Digite seu login"
            autoComplete="username"
            autoCapitalize="none"
            enterKeyHint="next"
            spellCheck={false}
            required
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="password">Senha</label>
          <div className={styles.password}>
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder="Digite sua senha"
              autoComplete="current-password"
              autoCapitalize="none"
              enterKeyHint="go"
              spellCheck={false}
              required
            />
            <button type="button" className={styles.toggle} aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <button type="submit" className={styles.submit} disabled={!ready || pending}>
          <span aria-live="polite">{pending ? "Entrando…" : "Entrar"}</span>
          {!pending && <ArrowRight size={18} aria-hidden="true" />}
        </button>
      </form>
    </>
  );
}
