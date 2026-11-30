"use client";
import { ChatsReportFormat } from "@/lib/sdk-local";
import ArrowRightAltIcon from "@mui/icons-material/ArrowRightAlt";
import { FormEventHandler, useCallback, useContext, useState } from "react";
import { ChatsReportContext, GenerateReportParams } from "./chats-reports-context";
import { Autocomplete, Button, MenuItem, TextField } from "@mui/material";

export default function ChatReportForm() {
  const { users, generateReport } = useContext(ChatsReportContext);

  const [formData, setFormData] = useState<GenerateReportParams>({
    format: "pdf",
    userId: "*",
    startDate: "",
    endDate: "",
  });

  const handleSubmit: FormEventHandler<HTMLFormElement> = useCallback(
    async (e) => {
      e.preventDefault();
      generateReport(formData);
    },
    [formData, generateReport],
  );

  return (
    <form
      className="flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center bg-indigo-700/5 px-4 py-4 text-xs shadow-md"
      onSubmit={handleSubmit}
    >
      <TextField
        className="w-full sm:w-32"
        select
        onChange={(e) => setFormData({ ...formData, format: e.target.value as ChatsReportFormat })}
        label="Formato"
        required
        size="small"
        defaultValue={formData.format}
      >
        <MenuItem value="txt">TXT</MenuItem>
        <MenuItem value="pdf">PDF</MenuItem>
        <MenuItem value="csv">CSV</MenuItem>
      </TextField>

      <Autocomplete
        className="w-full sm:w-72"
        size="small"
        options={[
          ...users.map((u) => ({ label: u.NOME, value: String(u.CODIGO) })),
          { label: "Todos", value: "*" },
        ]}
        getOptionKey={(option) => option.value}
        value={
          [
            ...users.map((u) => ({ label: u.NOME, value: String(u.CODIGO) })),
            { label: "Todos", value: "*" },
          ].find((opt) => opt.value === formData.userId) || { label: "Todos", value: "*" }
        }
        onChange={(_, option) => {
          setFormData({ ...formData, userId: option?.value ?? "*" });
        }}
        renderInput={(params) => <TextField {...params} label="Usuário" />}
      />

      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap">
        <TextField
          className="min-w-0 w-full sm:w-44"
          type="date"
          label="Data inicial"
          slotProps={{ inputLabel: { shrink: true } }}
          size="small"
          onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
        />
        <ArrowRightAltIcon />
        <TextField
          className="min-w-0 w-full sm:w-44"
          size="small"
          type="date"
          label="Data final"
          slotProps={{ inputLabel: { shrink: true } }}
          onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
        />
      </div>
      <div className="self-end sm:ml-auto">
        <Button title="Exportar" type="submit" variant="outlined" size="small">
          Exportar
        </Button>
      </div>
    </form>
  );
}
