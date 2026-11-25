"use client";

import { useId, useState } from "react";
import { Button, CircularProgress } from "@mui/material";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { formatPhone } from "./telephone-attendance-format";
import type { WppContact } from "@/lib/sdk-local";
import "./telephone-attendance-whatsapp-pane.css";

interface TelephoneAttendanceWhatsappPaneProps {
  contacts: WppContact[];
  activeContactIds: ReadonlySet<number>;
  loading: boolean;
  error: string | null;
  startingContactId: number | null;
  registering: boolean;
  canRegister: boolean;
  onOpen: (contact: WppContact) => void;
  onRegister: () => void;
}

export default function TelephoneAttendanceWhatsappPane({
  contacts,
  activeContactIds,
  loading,
  error,
  startingContactId,
  registering,
  canRegister,
  onOpen,
  onRegister,
}: TelephoneAttendanceWhatsappPaneProps) {
  const chooserId = useId();
  const [chooserOpen, setChooserOpen] = useState(false);

  return (
    <section className="telephone-attendance-whatsapp" aria-label="Conversa do WhatsApp">
      <div className="telephone-attendance-whatsapp-content">
        <WhatsAppIcon className="telephone-attendance-whatsapp-icon" aria-hidden="true" />
        <h2>
          {activeContactIds.size
            ? "Conversas de WhatsApp disponíveis"
            : "Nenhuma conversa de WhatsApp iniciada"}
        </h2>
        <Button
          size="small"
          variant={chooserOpen ? "text" : "outlined"}
          aria-expanded={chooserOpen}
          aria-controls={chooserId}
          onClick={() => setChooserOpen((current) => !current)}
        >
          {chooserOpen ? "Ocultar contatos" : "Selecionar contato"}
        </Button>

        <div id={chooserId} hidden={!chooserOpen} className="telephone-attendance-whatsapp-chooser">
          {loading ? (
            <CircularProgress size={20} aria-label="Carregando contatos do WhatsApp" />
          ) : error ? (
            <p role="alert">Não foi possível carregar os contatos do WhatsApp. {error}</p>
          ) : contacts.length ? (
            <ul aria-label="Contatos do WhatsApp">
              {contacts.map((contact) => (
                <li key={contact.id}>
                  <button
                    type="button"
                    onClick={() => onOpen(contact)}
                    disabled={startingContactId !== null}
                  >
                    <span className="telephone-attendance-whatsapp-contact">
                      <strong>{contact.name || formatPhone(contact.phone)}</strong>
                      {contact.name && <span>{formatPhone(contact.phone)}</span>}
                    </span>
                    <span className="telephone-attendance-whatsapp-action">
                      {startingContactId === contact.id ? "Abrindo…"
                        : activeContactIds.has(contact.id) ? "Abrir conversa" : "Iniciar conversa"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nenhum contato de WhatsApp encontrado.</p>
          )}
          {canRegister && !loading && !error && (
            <Button size="small" disabled={registering} onClick={onRegister}>
              {registering ? "Cadastrando…" : "Cadastrar telefone atual"}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
