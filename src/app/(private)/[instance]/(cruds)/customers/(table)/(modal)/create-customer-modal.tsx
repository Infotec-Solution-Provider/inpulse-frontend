import { Alert, Button, IconButton, MenuItem, TextField } from "@mui/material";
import { toast } from "react-toastify";
import type { CreateCustomerDTO } from "@/lib/sdk-local";
import { useEffect, useRef, useState } from "react";
import { CrmDialog } from "@/lib/ui-system/crm-dialog";
import { validateCustomerLocality } from "@/lib/customer-locality-validation";
import CustomerAddressLocality from "@/lib/components/customer-address-locality";
import CloseIcon from "@mui/icons-material/Close";
import { useCustomersContext } from "../../customers-context";

export default function CreateCustomerModal({ onClose, onCreated }: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [locality, setLocality] = useState({ state: "", city: "" });
  const [problem, setProblem] = useState("");
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const closeModal = () => { if (!pending.current) onClose(); };
  const { createCustomer } = useCustomersContext();

  const formRef = useRef<CreateCustomerDTO>({
    ATIVO: "SIM",
    RAZAO: "",
  });

  const handleSubmit = async () => {
    if (pending.current) return;
    if (!formRef.current.RAZAO.trim()) {
      toast.error("Razão Social é obrigatória!");
      return;
    }
    if (!formRef.current.AREA1 || !/^\d+$/.test(formRef.current.FONE1 ?? "") || `${formRef.current.AREA1}${formRef.current.FONE1}`.length < 10) {
      toast.error("Informe o DDD e o telefone 1 válidos."); return;
    }
    const payload = { ...formRef.current };
    pending.current = true;
    setSaving(true);
    try {
      const error = await validateCustomerLocality(payload.ESTADO, payload.CIDADE);
      if (!active.current) return;
      if (error) { setProblem(error); return; }
      if (await createCustomer(payload) && active.current) onCreated();
    } finally {
      pending.current = false;
      if (active.current) setSaving(false);
    }
  };

  return (
    <CrmDialog open fullWidth maxWidth="md" aria-label="Cadastrar Cliente" onClose={closeModal}>
      <fieldset disabled={saving} className="flex min-w-0 flex-col gap-6 p-6">
      <header className="flex w-full items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-700">
        <h1 className="text-xl font-semibold text-slate-800 dark:text-white">
          Cadastrar Cliente
        </h1>
        <IconButton aria-label="Fechar cadastro"
          disabled={saving}
          onClick={closeModal}
          className="text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          <CloseIcon />
        </IconButton>
      </header>

      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField label="DDD do telefone 1" required type="number" onChange={event => { formRef.current.AREA1 = Number(event.target.value); }} />
          <TextField label="Telefone 1" required onChange={event => { formRef.current.FONE1 = event.target.value.trim(); }} />
          <TextField label="Motivo da inativação (se cadastrar inativo)" multiline onChange={event => { formRef.current.deactivationReason = event.target.value; }} inputProps={{ maxLength: 4000 }} />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField
            fullWidth
            label="Razão Social"
            name="razao"
            type="text"
            id="razao"
            required
            variant="outlined"
            className="bg-white dark:bg-slate-700"
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: (theme) =>
                  theme.palette.mode === "dark" ? "rgb(51 65 85)" : "white",
              },
            }}
            onChange={(e) => {
              formRef.current = { ...formRef.current, RAZAO: e.target.value };
            }}
          />
          <TextField
            fullWidth
            label="Fantasia"
            name="fantasy"
            type="text"
            id="fantasy"
            variant="outlined"
            className="bg-white dark:bg-slate-700"
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: (theme) =>
                  theme.palette.mode === "dark" ? "rgb(51 65 85)" : "white",
              },
            }}
            onChange={(e) => {
              formRef.current = { ...formRef.current, FANTASIA: e.target.value };
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <CustomerAddressLocality
            {...locality}
            disabled={saving}
            size="medium"
            cityMaxLength={60}
            onChange={next => {
              formRef.current = { ...formRef.current, ESTADO: next.state || null, CIDADE: next.city || null };
              setLocality(next);
              setProblem("");
            }}
          />
        </div>
        {problem && <Alert severity="error">{problem}</Alert>}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField
            label="CPF/CNPJ"
            name="cpf"
            type="text"
            id="cpf"
            fullWidth
            required
            variant="outlined"
            className="bg-white dark:bg-slate-700"
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: (theme) =>
                  theme.palette.mode === "dark" ? "rgb(51 65 85)" : "white",
              },
            }}
            onChange={(e) => {
              formRef.current = { ...formRef.current, CPF_CNPJ: e.target.value.trim() };
            }}
          />
          <TextField
            label="Código ERP"
            name="erp"
            type="text"
            fullWidth
            variant="outlined"
            className="bg-white dark:bg-slate-700"
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: (theme) =>
                  theme.palette.mode === "dark" ? "rgb(51 65 85)" : "white",
              },
            }}
            onChange={(e) => {
              formRef.current = { ...formRef.current, COD_ERP: e.target.value ?? "" };
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField
            name="active"
            label="Ativo"
            fullWidth
            select
            disabled={saving}
            required
            variant="outlined"
            defaultValue="SIM"
            className="bg-white dark:bg-slate-700"
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: (theme) =>
                  theme.palette.mode === "dark" ? "rgb(51 65 85)" : "white",
              },
            }}
            onChange={(e) => {
              formRef.current = { ...formRef.current, ATIVO: e.target.value as "SIM" | "NAO" };
            }}
          >
            <MenuItem value="SIM">Sim</MenuItem>
            <MenuItem value="NAO">Não</MenuItem>
          </TextField>
          <TextField
            select
            disabled={saving}
            label="Tipo de Pessoa"
            defaultValue=""
            name="Tipo de Pessoa"
            id="personType"
            fullWidth
            required
            variant="outlined"
            className="bg-white dark:bg-slate-700"
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: (theme) =>
                  theme.palette.mode === "dark" ? "rgb(51 65 85)" : "white",
              },
            }}
            onChange={(e) => {
              formRef.current = { ...formRef.current, PESSOA: e.target.value as "FIS" | "JUR" };
            }}
          >
            <MenuItem value="FIS">Física</MenuItem>
            <MenuItem value="JUR">Jurídica</MenuItem>
          </TextField>
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-6 dark:border-slate-700">
        <Button 
          variant="outlined" 
          color="error" 
          disabled={saving}
          onClick={closeModal}
          className="px-6 py-2"
        >
          Cancelar
        </Button>
        <Button 
          variant="contained" 
          disabled={saving}
          onClick={handleSubmit}
          className="bg-indigo-600 px-6 py-2 hover:bg-indigo-700"
        >
          Cadastrar
        </Button>
      </div>
      </fieldset>
    </CrmDialog>
  );
}
