import { Button } from "@mui/material";
import { useState } from "react";
import { WalletForm } from "./wallet-management-modal";

export default function CreateWalletModal() {
  const [open, setOpen] = useState(false);
  return <>
    <Button variant="contained" onClick={() => setOpen(true)}>Nova carteira</Button>
    {open && <WalletForm onClose={() => setOpen(false)} />}
  </>;
}
