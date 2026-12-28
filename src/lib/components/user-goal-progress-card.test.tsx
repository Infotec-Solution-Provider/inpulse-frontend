import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { GoalIndicator, UserGoal } from "@/lib/services/user-goals.service";
import { UserGoalProgressCard } from "./user-goal-progress-card";

const sales: GoalIndicator = {
  label: "Quantidade de vendas", unit: "vendas", direction: "higher", aggregation: "count",
};
const responseTime: GoalIndicator = {
  label: "Tempo de primeira resposta", unit: "segundos", direction: "lower", aggregation: "average",
};

const observedAt = "2026-12-28T22:28:00.000Z";
const baseGoal: UserGoal = {
  id: "meta-de-teste",
  indicator: "sales",
  kind: "individual",
  target: 10,
  startOn: "2026-12-22",
  endOn: "2026-12-31",
  createdAt: "2026-12-21T12:00:00.000Z",
  timeZone: "America/Sao_Paulo",
  participantCount: 1,
  participants: [{ id: 140, name: "Marina" }],
  formulaVersion: 1,
  version: 1,
  status: "open",
  visible: true,
  canManage: true,
  evaluation: null,
};

function available(value: number, met = false): NonNullable<UserGoal["evaluation"]> {
  return {
    state: "available",
    total: { value, sum: value, samples: value },
    met,
    firstMetAt: null,
    through: observedAt,
    observedAt,
  };
}

function renderCard(changes: Partial<UserGoal> = {}, indicator = sales, mode: "manage" | "mine" = "manage") {
  return renderToStaticMarkup(
    <UserGoalProgressCard goal={{ ...baseGoal, ...changes }} indicator={indicator} mode={mode} onAction={vi.fn()} />,
  );
}

function bar(html: string) {
  return html.match(/<[^>]+\brole="progressbar"[^>]*>/)?.[0];
}

describe("card de progresso direto de metas", () => {
  it("expõe o progresso de uma meta de quantidade, inclusive com realizado zero", () => {
    expect(bar(renderCard({ evaluation: available(5) }))).toContain('aria-valuenow="50"');

    const html = renderCard({ evaluation: available(0) });
    expect(bar(html)).toContain('aria-valuenow="0"');
    expect(html).toContain("0 vendas");
    expect(html).not.toContain("Sem amostra");
  });

  it("só enche a barra ao atingir o alvo", () => {
    const almostFull = bar(renderCard({ target: 1000, evaluation: available(999) }));
    const percentage = Number(almostFull?.match(/\baria-valuenow="([\d.]+)"/)?.[1]);
    expect(percentage).toBeGreaterThanOrEqual(99);
    expect(percentage).toBeLessThan(100);
    expect(bar(renderCard({ evaluation: available(12, true) }))).toContain('aria-valuenow="100"');
    expect(bar(renderCard({ target: 0, evaluation: available(0, true) }))).toBeUndefined();
  });

  it("mostra o valor e o limite das metas de menor tempo sem usar uma barra", () => {
    const html = renderCard({ indicator: "firstResponse", target: 60, evaluation: available(45, true) }, responseTime);
    expect(html).toContain("45 segundos");
    expect(html).toContain("60 segundos");
    expect(html).toMatch(/limite/i);
    expect(bar(html)).toBeUndefined();
  });

  it("distingue sem amostra de uma falha e conserva a leitura válida com data", () => {
    const empty = renderCard({ evaluation: { state: "no_sample", firstMetAt: null, observedAt } });
    expect(empty).toContain("Sem amostra");
    expect(bar(empty)).toBeUndefined();

    const unavailable = renderCard({
      evaluation: {
        state: "unavailable", firstMetAt: null, observedAt,
        reason: "Falha ao consultar as vendas.", lastValid: available(4),
      },
    });
    expect(unavailable).toContain("Indisponível");
    expect(unavailable).toContain("Falha ao consultar as vendas.");
    expect(unavailable).toMatch(/última leitura válida/i);
    expect(unavailable).toContain("4 vendas");
    expect(bar(unavailable)).toBeUndefined();
  });

  it("restringe o menu e a visibilidade ao CRUD de quem pode gerenciar", () => {
    const manager = renderCard({ visible: false });
    expect(manager).toMatch(/aria-haspopup="(?:menu|true)"/);
    expect(manager).toMatch(/oculta/i);

    for (const html of [renderCard({ visible: false, canManage: false }), renderCard({ visible: false }, sales, "mine")]) {
      expect(html).not.toMatch(/aria-haspopup="(?:menu|true)"/);
      expect(html).not.toMatch(/oculta/i);
    }
  });
});
