"use client"
import { useAuthContext } from "@/app/auth-context";
import type { WalletDefinition } from "@/lib/sdk-local/types/wallet.types";
import { WalletsClient, WppWallet } from "@/lib/sdk-local";
import { WALLETS_URL } from "@/lib/services/wallets.service";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { createContext, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "react-toastify";

interface IWalletsProviderProps {
    children: ReactNode;
}

interface IWalletsContext {
    walletsApi: React.RefObject<WalletsClient>;
    wallets: WppWallet[]
    saveWallet: (definition: WalletDefinition, current?: WppWallet) => Promise<boolean>
    deleteWallet: (walletId: number) => Promise<void>
    loading: boolean
    order: "desc" | "asc"
    orderBy: keyof WppWallet
    sortedWallets: WppWallet[]
    handleSort: (property: keyof WppWallet) => void
    selectedWallet: WppWallet | null
    setSelectedWallet: (wallet: WppWallet | null) => void
}

export const WalletsContext = createContext<IWalletsContext>({} as IWalletsContext);

export default function WalletsProvider({ children }: IWalletsProviderProps) {
    const { token, user, instance } = useAuthContext();
    const scope = `${instance}:${user?.CODIGO ?? "anonymous"}`;
    const [wallets, setWallets] = useState<WppWallet[]>([]);
    const [loading, setLoading] = useState(true);
    const [orderBy, setOrderBy] = useState<keyof WppWallet>('name');
    const [order, setOrder] = useState<'asc' | 'desc'>('asc');
    const [selectedWallet, setSelectedWallet] = useState<WppWallet | null>(null);
    const client = useMemo(() => {
        const next = new WalletsClient(WALLETS_URL);
        if (token) next.setAuth(token);
        return next;
    }, [scope]);
    const api = useRef(client);
    api.current = client;
    const sessionEpoch = useRef(0);
    const loadedScope = useRef<string | null>(null);

    useEffect(() => {
        sessionEpoch.current++;
        loadedScope.current = null;
        setWallets([]);
        setSelectedWallet(null);
        return () => { sessionEpoch.current++; };
    }, [scope]);

    useEffect(() => {
        const epoch = sessionEpoch.current;
        let active = true;
        if (token) {
            api.current.setAuth(token)
            if (loadedScope.current === scope) return;
            const loadWallets = async () => {
                try {
                    setLoading(true);
                    const data = await api.current.getWallets();
                    if (active && epoch === sessionEpoch.current) {
                        loadedScope.current = scope;
                        setWallets(data);
                    }
                } catch (err) {
                    if (active) toast.error(`Falha ao carregar as carteiras: ${sanitizeErrorMessage(err)}`);
                } finally {
                    if (active) setLoading(false);
                }
            };
            loadWallets();
        } else setLoading(false);
        return () => { active = false; };
    }, [token, scope]);

    const sortedWallets = useMemo(() => {
        return [...wallets].sort((a, b) => {
            if (orderBy === 'userIds') {
                const aLength = a.memberCount ?? a.userIds?.length ?? 0;
                const bLength = b.memberCount ?? b.userIds?.length ?? 0;
                return order === 'asc' ? aLength - bLength : bLength - aLength;
            }
            const aValue = a[orderBy];
            const bValue = b[orderBy];

            if (aValue === bValue) return 0;
            if (aValue == null) return 1;
            if (bValue == null) return -1;

            if (typeof aValue === 'string' && typeof bValue === 'string') {
                return order === 'asc'
                    ? aValue.localeCompare(bValue)
                    : bValue.localeCompare(aValue);
            }

            return order === 'asc'
                ? Number(aValue) - Number(bValue)
                : Number(bValue) - Number(aValue);
        });
    }, [wallets, order, orderBy]);
    const handleSort = (property: keyof WppWallet) => {
        const isAsc = orderBy === property && order === 'asc';
        setOrder(isAsc ? 'desc' : 'asc');
        setOrderBy(property);
    };

    const saveWallet = useCallback(async (definition: WalletDefinition, current?: WppWallet) => {
        const epoch = sessionEpoch.current;
        try {
            setLoading(true);
            const saved = await api.current.save(definition, current);
            if (epoch !== sessionEpoch.current) return false;
            setWallets(prev => current ? prev.map(item => item.id === saved.id ? saved : item) : [saved, ...prev]);
            toast.success("Carteira salva.");
            return true;
        } catch (err) {
            if (epoch === sessionEpoch.current) toast.error(sanitizeErrorMessage(err) || "Falha ao salvar a carteira.");
            return false;
        } finally {
            if (epoch === sessionEpoch.current) setLoading(false);
        }
    }, []);

    const deleteWallet = useCallback(async (walletId: number) => {
        const epoch = sessionEpoch.current;
        try {
            setLoading(true);
            const wallet = wallets.find(item => item.id === walletId);
            if (!wallet?.version) throw new Error("Atualize a lista antes de excluir a carteira.");
            await api.current.deleteWallet(walletId, wallet.version);
            if (epoch !== sessionEpoch.current) return;
            setWallets(prev => prev.filter(wallet => wallet.id !== walletId));
            toast.success("Carteira excluida com sucesso!");
        } catch (err) {
            toast.error(`Falha ao excluir carteira: ${sanitizeErrorMessage(err)}`);
        } finally {
            setLoading(false);
        }
    }, [wallets]);

    return (
        <WalletsContext.Provider value={{
            walletsApi: api,
            wallets,
            saveWallet,
            deleteWallet,
            loading,
            order,
            orderBy,
            sortedWallets,
            handleSort,
            selectedWallet,
            setSelectedWallet,
        }}>
            {children}
        </WalletsContext.Provider>
    )
}
