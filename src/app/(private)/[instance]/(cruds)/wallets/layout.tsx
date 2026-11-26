"use client";
import { useAuthContext } from "@/app/auth-context";
import { Alert } from "@mui/material";
import { ReactNode } from "react";
import WalletsProvider from "./context";

interface WalletsLayoutProps {
    children: ReactNode;
}

export default function WalletsLayout({ children }: WalletsLayoutProps) {
    const { user } = useAuthContext();
    if (user?.NIVEL !== "ADMIN") return <Alert severity="warning">Perfil sem acesso à gestão de carteiras.</Alert>;
    return (
        <WalletsProvider>
            {children}
        </WalletsProvider>
    );
}