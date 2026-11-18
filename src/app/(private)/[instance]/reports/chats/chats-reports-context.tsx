"use client";
import { AuthContext } from "@/app/auth-context";
import { SocketContext } from "@/app/(private)/[instance]/socket-context";
import usersService from "@/lib/services/users.service";
import reportsService from "@/lib/services/reports.service";
import {
  ChatsReport,
  ChatsReportFormat,
  type ChatsReportStatus,
  ReportStatusEventData,
  SocketEventType,
  type User,
} from "@/lib/sdk-local";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { usePathname } from "next/navigation";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { toast } from "react-toastify";

interface IChatsReportProviderProps {
  children: ReactNode;
}

interface IChatsReportContext {
  deleteReport: (id: number) => Promise<void>;
  generateReport: (params: GenerateReportParams) => Promise<void>;
  reports: Array<ChatsReport & { progress: number }>;
  loading: boolean;
  page: number;
  hasNext: boolean;
  status: "all" | ChatsReportStatus;
  setPage: (next: number) => void;
  setStatus: (next: "all" | ChatsReportStatus) => void;
  error: string | null;
  reload: () => void;
  users: User[];
}

export interface GenerateReportParams {
  startDate: string;
  endDate: string;
  userId: string;
  format: ChatsReportFormat;
}

export const ChatsReportContext = createContext<IChatsReportContext>({} as IChatsReportContext);

export default function ChatsReportProvider({ children }: IChatsReportProviderProps) {
  const { socket } = useContext(SocketContext);
  const { token, user } = useContext(AuthContext);
  const pathname = usePathname();
  const instance = useMemo(() => pathname.split("/")[1], [pathname]);
  const [reports, setReports] = useState<Array<ChatsReport & { progress: number }>>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [history, setHistory] = useState({ key: "", loading: true, error: null as string | null });
  const [version, setVersion] = useState(0);
  const [page, setPage] = useState(1);
  const [hasNext, setHasNext] = useState(false);
  const [status, setSelectedStatus] = useState<"all" | ChatsReportStatus>("all");
  const setStatus = (next: "all" | ChatsReportStatus) => {
    setSelectedStatus(next);
    setPage(1);
  };
  const reload = useCallback(() => setVersion((previous) => previous + 1), []);
  const scope = instance + ":" + user?.CODIGO;
  const key = scope + ":" + status + ":" + page + ":" + version;

  const deleteReport = useCallback(
    async (id: number) => {
      try {
        await reportsService.deleteChatsReport(id);
        setReports((prev) => prev.filter((r) => r.id !== id));
        reload();
        toast.success("Relatório excluído com sucesso!");
      } catch (err) {
        toast.error("Falha ao excluir relatório!\n" + sanitizeErrorMessage(err));
      }
    },
    [reload],
  );

  const generateReport = useCallback(
    async (params: GenerateReportParams) => {
      await reportsService.generateChatsReport(params);
      setStatus("all");
      reload();
    },
    [reload],
  );

  const handleReportStatus = useCallback((data: ReportStatusEventData) => {
    if (data.type !== "chats") return;
    setReports((previous) =>
      previous.map((r) => {
        if (r.id !== data.id) return r;

        if (data.isCompleted) {
          return {
            ...r,
            status: "completed",
            fileId: data.fileId,
            progress: 100,
            chats: data.chats,
            messages: data.messages,
          };
        }

        if (data.isFailed) {
          return { ...r, status: "failed" };
        }

        return { ...r, progress: +data.progress.toFixed(0) };
      }),
    );

    if (data.isCompleted) {
      toast.success("Relatório gerado com sucesso!");
    }

    if (data.isFailed) {
      toast.error("Falha ao gerar relatório!\n" + data.error);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    reportsService.setAuth(token.replace(/^(?:Bearer\s+)+/i, ""));
    reportsService
      .getChatsReportsPage(page, status, controller.signal)
      .then(({ items, hasNext }) => {
        if (controller.signal.aborted) return;
        if (!items.length && page > 1) {
          setPage(page - 1);
          return;
        }
        setHasNext(hasNext);
        setReports((previous) => {
          const observed = new Map(previous.map((report) => [report.id, report]));
          return items.map((report) => {
            const local = observed.get(report.id);
            if ((report.status === "pending" || report.status === "processing") && local) {
              return { ...report, progress: local.progress };
            }
            return { ...report, progress: report.status === "completed" ? 100 : 0 };
          });
        });
        setHistory({ key, loading: false, error: null });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setHistory({
            key,
            loading: false,
            error: sanitizeErrorMessage(error) ?? "Falha ao carregar o histórico.",
          });
      });
    return () => controller.abort();
  }, [key, page, status, token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    usersService.setAuth(token.replace(/^(?:Bearer\s+)+/i, ""));
    void usersService
      .getUsers()
      .then((response) => {
        if (active) setUsers(response.data);
      })
      .catch(() => {
        // History remains available with operator codes if names cannot be loaded.
      });
    return () => {
      active = false;
    };
  }, [instance, token]);

  const inProgress = reports.some(
    (report) => report.status === "pending" || report.status === "processing",
  );
  useEffect(() => {
    if (!inProgress || !token) return;
    const timer = window.setInterval(reload, 15_000);
    return () => window.clearInterval(timer);
  }, [inProgress, reload, token]);

  useEffect(() => {
    const CHATS_REPORT_ROOM = "reports:chats";
    let unsubscribe: (() => void) | null = null;

    if (socket) {
      socket.joinRoom(CHATS_REPORT_ROOM);
      unsubscribe = socket.subscribe(SocketEventType.ReportStatus, handleReportStatus);
    }

    return () => {
      if (socket) {
        socket.leaveRoom(CHATS_REPORT_ROOM);
        unsubscribe?.();
      }
    };
  }, [socket, handleReportStatus]);

  return (
    <ChatsReportContext.Provider
      value={{
        deleteReport,
        generateReport,
        reports:
          token && history.key.startsWith(scope + ":" + status + ":" + page + ":") ? reports : [],
        page,
        hasNext: history.key === key && hasNext,
        setPage,
        status,
        setStatus,
        loading: history.key !== key || history.loading,
        error: history.key === key ? history.error : null,
        reload,
        users,
      }}
    >
      {children}
    </ChatsReportContext.Provider>
  );
}
