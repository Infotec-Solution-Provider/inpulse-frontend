import { Button, IconButton, MenuItem, TextField } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { Customer, CustomerListRow, UpdateCustomerDTO } from "@/lib/sdk-local";
import { toast } from "react-toastify";
import { useAppContext } from "@/app/(private)/[instance]/app-context";
import { isSystemDefaultCustomer } from "@/lib/utils/customer-guards";
import { useState } from "react";
import CustomerDocumentInput from "@/lib/components/customer-document-input";
import CustomerAddressLocality from "@/lib/components/customer-address-locality";
import { useCustomersContext } from "../../customers-context";

export interface EditModalProps {
  customer: CustomerListRow;
}

const validateKey: Record<keyof UpdateCustomerDTO, (value: unknown) => boolean> = {
  AREA1: value => value === null || typeof value === "number" && Number.isInteger(value) && value > 0,
  FONE1: value => value === null || typeof value === "string" && /^\d+$/.test(value),
  deactivationReason: value => typeof value === "string" && value.trim().length > 0 && value.length <= 4000,
  RAZAO: (value: unknown) => !!value && typeof value === "string" && value.length <= 100,
  CPF_CNPJ: (value: unknown) =>
    value
      ? typeof value === "string" && (/^[0-9]{11}$/.test(value) || /^[0-9]{14}$/.test(value))
      : true,
  IE_RG: value => value == null || typeof value === "string" && /^\d{0,20}$/.test(value),
  FANTASIA: (value: unknown) => (value ? typeof value === "string" && value.length <= 60 : true),
  PESSOA: (value: unknown) => (value ? value === "FIS" || value === "JUR" : true),
  CIDADE: (value: unknown) => (value ? typeof value === "string" && value.length <= 60 : true),
  ATIVO: (value: unknown) => (value ? value === "SIM" || value === "NAO" : true),
  COD_ERP: (value: unknown) => (value ? typeof value === "string" && value.length <= 20 : true),
  ESTADO: (value: unknown) => (value ? typeof value === "string" && value.length <= 2 : true),
  SETOR: (value: unknown) => (value ? typeof value === "number" : true),
};

export default function EditCustomerModal({ customer }: EditModalProps) {
  const { closeModal } = useAppContext();
  const { updateCustomer } = useCustomersContext();

  const [draft, setDraft] = useState<UpdateCustomerDTO>({
    ATIVO: customer.ATIVO,
    COD_ERP: customer.COD_ERP,
    CIDADE: customer.CIDADE,
    FANTASIA: customer.FANTASIA,
    PESSOA: customer.PESSOA,
    RAZAO: customer.RAZAO,
  });

  const onClickSave = async () => {
    if (isSystemDefaultCustomer(customer.CODIGO)) {
      toast.info("O cliente padrão do sistema não pode ser editado.");
      closeModal();
      return;
    }

    const isValid = validateForm(draft);

    if (isValid) {
      if (await updateCustomer(customer?.CODIGO, draft)) closeModal();
    }
  };

  const validateForm = (data: UpdateCustomerDTO) => {
    const invalidKeys: (keyof Customer)[] = [];

    for (const key in data) {
      const value = data[key as keyof UpdateCustomerDTO];
      const isValid = validateKey[key as keyof UpdateCustomerDTO](value);

      if (!isValid) {
        invalidKeys.push(key as keyof Customer);
      }
    }

    if (invalidKeys.length > 0) {
      toast.error(
        `Por favor, preencha os seguintes campos corretamente:\n- ${invalidKeys.join("\n- ")}`,
      );

      return false;
    }

    return true;
  };

  return (
    <aside className="flex max-h-[90dvh] w-[min(96vw,56rem)] flex-col gap-6 overflow-y-auto rounded-lg bg-white p-6 shadow-xl dark:bg-slate-800">
      <header className="flex w-full items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-700">
        <h1 className="text-xl font-semibold text-slate-800 dark:text-white">
          Editar Cliente
        </h1>
        <IconButton 
          onClick={closeModal}
          className="text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
        >
          <CloseIcon />
        </IconButton>
      </header>

      <div className="flex flex-col gap-6">
        <TextField label="Motivo da inativação (se alterar para inativo)" multiline onChange={event => setDraft({ ...draft, deactivationReason: event.target.value })} inputProps={{ maxLength: 4000 }} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField
            fullWidth
            label="Razão Social"
            name="RAZAO"
            type="text"
            id="RAZAO"
            defaultValue={customer.RAZAO}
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
              setDraft({ ...draft, RAZAO: e.target.value });
            }}
          />
          <TextField
            fullWidth
            label="Fantasia"
            name="FANTASIA"
            type="text"
            id="FANTASIA"
            defaultValue={customer.FANTASIA}
            variant="outlined"
            className="bg-white dark:bg-slate-700"
            sx={{
              "& .MuiOutlinedInput-root": {
                backgroundColor: (theme) =>
                  theme.palette.mode === "dark" ? "rgb(51 65 85)" : "white",
              },
            }}
            onChange={(e) => {
              setDraft({ ...draft, FANTASIA: e.target.value });
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <CustomerDocumentInput kind="CPF_CNPJ" value={draft.CPF_CNPJ ?? customer.CPF_CNPJ}
            onChange={(CPF_CNPJ) => setDraft({ ...draft, CPF_CNPJ })} />
          <CustomerDocumentInput kind="IE_RG" value={draft.IE_RG ?? customer.IE_RG}
            person={draft.PESSOA} state={draft.ESTADO === undefined ? customer.ESTADO : draft.ESTADO}
            onChange={(IE_RG) => setDraft({ ...draft, IE_RG })} />
          <CustomerAddressLocality
            state={(draft.ESTADO === undefined ? customer.ESTADO : draft.ESTADO) ?? ""}
            city={draft.CIDADE ?? ""}
            cityMaxLength={60}
            onChange={({ state, city }) => setDraft({
              ...draft,
              ...(state !== ((draft.ESTADO === undefined ? customer.ESTADO : draft.ESTADO) ?? "") ? { ESTADO: state || null } : {}),
              CIDADE: city,
            })}
          />
          <TextField
            label="Código ERP"
            name="COD_ERP"
            type="text"
            defaultValue={customer.COD_ERP}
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
              setDraft({ ...draft, COD_ERP: e.target.value.trim() });
            }}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField
            name="ATIVO"
            defaultValue={customer.ATIVO}
            label="Ativo"
            fullWidth
            select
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
              setDraft({ ...draft, ATIVO: e.target.value as "SIM" | "NAO" | null });
            }}
          >
            <MenuItem value="SIM">Sim</MenuItem>
            <MenuItem value="NAO">Não</MenuItem>
          </TextField>
          <TextField
            select
            label="Tipo de Pessoa"
            name="PESSOA"
            defaultValue={customer.PESSOA}
            id="PESSOA"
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
              setDraft({ ...draft, PESSOA: e.target.value as "FIS" | "JUR" | null });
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
          onClick={closeModal}
          className="px-6 py-2"
        >
          Cancelar
        </Button>
        <Button 
          variant="contained" 
          onClick={onClickSave}
          className="bg-indigo-600 px-6 py-2 hover:bg-indigo-700"
        >
          Salvar
        </Button>
      </div>
    </aside>
  );
}
