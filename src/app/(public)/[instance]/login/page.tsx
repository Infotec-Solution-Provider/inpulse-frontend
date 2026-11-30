"use client";
import HorizontalLogo from "@/assets/img/hlogodark.png";
import Image from "next/image";
import { FormEventHandler, useContext, useEffect, useRef, useState } from "react";
import { AuthContext } from "@/app/auth-context";
import { Button, TextField, ThemeProvider } from "@mui/material";
import darkTheme from "@/lib/themes/dark";

interface LoginProps {
  params: Promise<{
    instance: string;
  }>;
}

export default function Login({ params }: LoginProps) {
  const { signIn } = useContext(AuthContext);

  const [ready, setReady] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  useEffect(() => setReady(true), []);
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit: FormEventHandler<HTMLFormElement> = async (e) => {
    e.preventDefault();

    const { instance } = await params;

    const formData = new FormData(formRef.current!);
    const data = Object.fromEntries(formData.entries());

    await signIn(instance, {
      login: data.login as string,
      password: data.password as string,
    });
  };

  return (
    <div className="flex min-h-dvh w-full items-center py-3">
      <ThemeProvider theme={darkTheme}>
        <form
          className="mx-auto box-border flex w-full max-w-80 flex-col gap-4 rounded-md bg-indigo-500/5 px-8 py-8 pt-14"
          method="post"
          onSubmit={handleSubmit}
          ref={formRef}
        >
          <Image src={HorizontalLogo} alt={"Logo"} height={64} className="mb-12" />
          <TextField
            title="Login"
            name="login"
            placeholder="Digite seu login"
            required
            autoComplete="username"
            slotProps={{ htmlInput: { autoCapitalize: "none", autoCorrect: "off", enterKeyHint: "next" } }}
          />
          <TextField
            title="Senha"
            name="password"
            placeholder="Digite sua senha"
            type={showPassword ? "text" : "password"}
            required
            autoComplete="current-password"
          />
          <Button type="button" aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
            {showPassword ? "Ocultar senha" : "Mostrar senha"}
          </Button>
          <Button
            disabled={!ready}
            fullWidth
            sx={{ paddingTop: 1.5, paddingBottom: 1.5, marginTop: 0.5 }}
            variant="contained"
            type="submit"
          >
            Entrar
          </Button>
        </form>
      </ThemeProvider>
    </div>
  );
}
