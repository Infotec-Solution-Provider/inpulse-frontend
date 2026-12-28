"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { useAuthContext } from "@/app/auth-context";
import { AppContext } from "../../app-context";
import { useWhatsappContext } from "../../whatsapp-context";
import CustomerCrmDetailModal from "../(chats-menu)/(start-chat-modal)/customer-crm-detail-modal";

type Card = { body: string; format: string; hasMedia: boolean; buttons: string[] };
type Detail = {
  cards: Card[];
  selectedIndex?: number;
  review: { label: string; value: string; crm?: string }[];
  customerId: number | null;
};

function CardMedia({ path, video }: { path: string; video: boolean }) {
  const [url, setUrl] = useState("");
  const [missing, setMissing] = useState(false);
  const { token } = useAuthContext();
  const { wppApi } = useWhatsappContext();
  useEffect(() => {
    const controller = new AbortController();
    let local: string | undefined;
    setUrl("");
    setMissing(false);
    void wppApi.current.ax.get<Blob>(path, {
      headers: { Authorization: "Bearer " + token }, signal: controller.signal, responseType: "blob",
    }).then(({ data }) => {
      if (controller.signal.aborted) return;
      local = URL.createObjectURL(data);
      setUrl(local);
    }).catch(() => { if (!controller.signal.aborted) setMissing(true); });
    return () => { controller.abort(); if (local) URL.revokeObjectURL(local); };
  }, [path, token, wppApi]);
  if (!url) return <small>{missing ? "Mídia indisponível" : "Carregando mídia…"}</small>;
  return video ? <video src={url} controls className="max-h-44 w-full" /> :
    <img src={url} alt="Imagem do cartão" className="max-h-44 w-full rounded object-contain" />;
}

export default function TemplateHistory({ id, readOnly, lastReply }: { id: number; readOnly: boolean; lastReply?: number }) {
  const marker = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const { openModal, closeModal } = useContext(AppContext);
  const { wppApi, parameters } = useWhatsappContext();
  const { token, instance } = useAuthContext();
  const path = "/api/whatsapp/messages/" + id + "/template-details";
  useEffect(() => {
    const controller = new AbortController();
    setDetail(null);
    if (!marker.current || !token) return;
    const load = () => {
      void wppApi.current.ax.get<Detail | null>(path, {
        headers: { Authorization: "Bearer " + token }, signal: controller.signal,
      }).then(({ data }) => {
        if (!controller.signal.aborted && data?.cards && data?.review) setDetail(data);
      }).catch(() => { /* Legacy messages may have no template details. */ });
    };
    const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer?.disconnect();
        load();
      }
    });
    if (observer) observer.observe(marker.current);
    else load();
    return () => { controller.abort(); observer?.disconnect(); };
  }, [id, instance, lastReply, path, token, wppApi]);

  const selected = detail?.selectedIndex;
  const canReview = !readOnly && parameters["customer_detail_edit_enabled"] === "true";
  const review = (data: Detail) => {
    if (!canReview || !data.customerId) return;
    openModal(<CustomerCrmDetailModal customerId={data.customerId} onClose={closeModal} canEdit
      flowReview={{ messageId: id, fields: data.review.filter(item => item.crm) }} />);
  };
  return (
    <div ref={marker} onClick={event => event.stopPropagation()} className="min-w-0 break-words text-sm">
      {detail && <>
        <button type="button" className="mt-1 block text-left font-semibold underline underline-offset-2"
          aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
          {expanded ? "Recolher" : "Ver"} {detail.cards.length ? detail.cards.length + " cartões" : "respostas do formulário"}
        </button>
        {selected != null && detail.cards[selected] && <div className="mt-1 font-medium">
          Escolha do cliente · {selected + 1} · {detail.cards[selected].body}
        </div>}
        {expanded && <div className="mt-2 grid max-h-96 gap-2 overflow-auto">
          {detail.cards.map((card, index) => <div key={index}
            className={"rounded-lg border p-2 " + (selected === index ? "border-emerald-600" : "border-current/20")}>
            <strong>{selected === index ? "✓ Escolhido" : "Cartão"} {index + 1}</strong>
            {card.hasMedia && <CardMedia path={path + "/cards/" + index + "/media"} video={card.format === "VIDEO"} />}
            <div className="whitespace-pre-wrap">{card.body}</div>
            <small>{card.buttons.join(" · ")}</small>
          </div>)}
          {detail.review.map(({ label, value }, index) => <div key={index}>
            <strong>{label}</strong><div className="whitespace-pre-wrap">{value}</div>
          </div>)}
          {canReview && detail.review.some(f => f.crm) && (detail.customerId ?
            <button type="button" className="rounded border border-current p-1" onClick={() => review(detail)}>Revisar cadastro</button> :
            <p>Identifique e vincule o cliente correto ao contato antes de revisar o cadastro.</p>)}
        </div>}
      </>}
    </div>
  );
}
