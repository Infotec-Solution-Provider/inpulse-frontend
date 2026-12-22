import { User } from "@/lib/sdk-local";

export interface OperatorAccessEvent {
    accessExpiresAt: number | null;
    canChangePassword?: boolean;
    expired: boolean;
    revoked: boolean;
}

export interface AuthSignForm {
    login: string;
    password: string;
}

export interface AuthContextProps {
    status: "loading" | "authenticated" | "recovering" | "anonymous";
    isAuthenticated: boolean;
    impersonating: boolean;
    canChangePassword: boolean;
    checkAccess: () => Promise<void>;
    onAccessChanged: (event: OperatorAccessEvent) => void;
    user: User | null;
    signIn: (instance: string, data: AuthSignForm) => Promise<void>;
    signOut: () => Promise<void>;
    token: string | null;
    instance: string;
    pathname: string;
}
