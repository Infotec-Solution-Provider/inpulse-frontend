"use client";

import React, { createContext, useState, useEffect, ReactNode, useContext } from "react";
import { sanitizeErrorMessage } from "@in.pulse-crm/utils";
import { downloadReportFile } from "@/lib/reports/filters";
import reportsService from "@/lib/services/reports.service";
import { SqlReport } from "./sql-report";
import { AuthContext } from "@/app/auth-context";

interface SqlReportsContextType {
  history: SqlReport[];
  loading: boolean;
  error: string | null;
  sql: string;
  description: string;
  setSql: (sql: string) => void;
  setDescription: (desc: string) => void;
  fillForm: (sql: string, desc: string) => void;
  exportReport: (sql: string, description: string, format: "pdf" | "csv") => Promise<void>;
  executeReport: (sql: string, description: string) => Promise<ReportResult>;
  reloadHistory: () => Promise<void>;
  resultData: any[];
  resultColumns: string[];
  deleteReport: (id: string) => Promise<void>;
}
type ReportResult = {
  rows: Record<string, any>[];
};

export const SqlReportsContext = createContext<SqlReportsContextType>({
  history: [],
  loading: false,
  error: null,
  sql: "",
  description: "",
  setSql: () => {},
  setDescription: () => {},
  fillForm: () => {},
  exportReport: async () => {},
  executeReport: async () => ({ rows: [] }),
  reloadHistory: async () => {},
  resultData: [],
  resultColumns: [],
  deleteReport: async () => {},
});

export default function SqlReportsProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<SqlReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { token } = useContext(AuthContext);

  const [sql, setSql] = useState("");
  const [description, setDescription] = useState("");
  const [resultData, setResultData] = useState<any[]>([]);
  const [resultColumns, setResultColumns] = useState<string[]>([]);

  const fillForm = (sqlText: string, desc: string) => {
    setSql(sqlText);
    setDescription(desc);
  };

  async function reloadHistory() {
    setLoading(true);
    try {
      if (!token) return;
      reportsService.setAuth(token.replace(/^(?:Bearer\s+)+/i, ""));
      const data = await reportsService.getSqlReportsHistory();
      setHistory(data);
      setError(null);
    } catch {
      setError("Erro ao carregar histórico");
    } finally {
      setLoading(false);
    }
  }

  async function executeReport(sql: string, description: string) {
    setLoading(true);
    try {
      if (!token) throw new Error("Faça login para executar a consulta.");
      reportsService.setAuth(token.replace(/^(?:Bearer\s+)+/i, ""));

      const rows = (await reportsService.executeSqlReport({ sql, description })) || [];

      if (rows.length) {
        setResultColumns(Object.keys(rows[0]));
        setResultData(rows);
      } else {
        setResultColumns([]);
        setResultData([]);
      }

      await reloadHistory();
      setError(null);
      return { rows };
    } catch (error) {
      const message = sanitizeErrorMessage(error) || "Não foi possível executar a consulta.";
      setError(message);
      throw new Error(message);
    } finally {
      setLoading(false);
    }
  }

  async function exportReport(sql: string, description: string, format: "pdf" | "csv") {
    setLoading(true);
    try {
      if (!token) return;
      reportsService.setAuth(token.replace(/^(?:Bearer\s+)+/i, ""));
      const blob = await reportsService.exportReportSql({ sql, description, format });

      downloadReportFile("relatorio." + format, blob);
      setError(null);
    } catch {
      setError("Erro ao exportar relatório SQL");
    } finally {
      setLoading(false);
    }
  }
  async function deleteReport(id: string) {
    setLoading(true);
    try {
      if (!token) return;
      reportsService.setAuth(token.replace(/^(?:Bearer\s+)+/i, ""));
      await reportsService.deleteHistoryReport(+id);
      await reloadHistory();
      setError(null);
    } catch {
      setError("Erro ao deletar relatório");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (token) void reloadHistory();
  }, [token]);

  return (
    <SqlReportsContext.Provider
      value={{
        history,
        loading,
        error,
        sql,
        description,
        setSql,
        setDescription,
        fillForm,
        exportReport,
        executeReport,
        reloadHistory,
        resultData,
        resultColumns,
        deleteReport,
      }}
    >
      {children}
    </SqlReportsContext.Provider>
  );
}
