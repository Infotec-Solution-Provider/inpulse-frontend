"use client";
import { SocketClient, SocketEventType } from "@/lib/sdk-local";
import { ReactNode, createContext, useContext, useEffect, useRef } from "react";
import { AuthContext } from "../../auth-context";
import { PairingNotificationsProvider } from "@/lib/hooks/use-pairing-notifications";
import { toast } from "react-toastify";
import useSocketActivity, { type WebSocketStatus } from "@/lib/hooks/use-socket-activity";

interface ISocketContext {
  socket: SocketClient;
  connectionStatus: WebSocketStatus;
  lastWebSocketAt: number | null;
}

interface SocketProviderProps {
  children: ReactNode;
}

const SOCKET_URL = process.env["NEXT_PUBLIC_SOCKET_URL"] || "http://localhost:8004";

export const SocketContext = createContext({} as ISocketContext);

export default function SocketProvider({ children }: SocketProviderProps) {
  const { token, user, instance, onAccessChanged } = useContext(AuthContext);

  const socket = useRef(new SocketClient(SOCKET_URL));
  const activity = useSocketActivity(socket.current, JSON.stringify([instance, user?.CODIGO, !!token]), !!token);

  useEffect(() => {
    if (!token) return;
    return socket.current.subscribe("operator-access-changed", onAccessChanged);
  }, [token, onAccessChanged]);

  useEffect(() => {
    if (token) {
      socket.current.connect(token);
    } else {
      socket.current.disconnect();
    }
  }, [token]);

  useEffect(() => {
    const socketClient = socket.current;
    return () => socketClient.disconnect();
  }, []);

  useEffect(() => {
    const socketClient = socket.current;
    const unsubscribers: Array<() => void> = [];

    unsubscribers.push(
      socketClient.subscribe(
        SocketEventType.WwebjsAuth,
        ({ phone, success, message }: { phone: string; success: boolean; message?: string }) => {
          if (success) {
            toast.success(`Número ${phone} autenticado com sucesso!`);
          } else {
            toast.error(`Erro ao autenticar número ${phone}: ${message}`);
          }
        },
      ),
    );

    // Telefonia: chamada receptiva recebida via AMI.
    // Usa string literal ate `@/lib/sdk-local` ser republicada com TelephonyCallReceived.
    unsubscribers.push(
      socketClient.subscribe(
        "telephony_call_received",
        (data: { callerNumber: string; callerName: string | null; ramal: string }) => {
          const who = data.callerName
            ? `${data.callerName} (${data.callerNumber})`
            : data.callerNumber;
          toast.info(`Chamada recebida de ${who} no ramal ${data.ramal}`, {
            autoClose: 8000,
          });
        },
      ),
    );

    return () => {
      for (const unsubscribe of unsubscribers) unsubscribe();
    };
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket: socket.current,
        ...activity,
      }}
    >
      <PairingNotificationsProvider
        key={JSON.stringify([instance, user?.CODIGO, user?.SETOR, user?.NIVEL, !!token])}
        socket={socket.current}
        enabled={!!token && user?.NIVEL === "ADMIN"}
      >
        {children}
      </PairingNotificationsProvider>
    </SocketContext.Provider>
  );
}
