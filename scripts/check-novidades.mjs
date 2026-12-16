import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const catalog = "src/app/(private)/[instance]/changelog/changelog-data.ts";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });

function reviewRange() {
  const [base, head, option, reason, ...rest] = process.argv.slice(2);
  if (!base && process.env.GITHUB_EVENT_NAME === "pull_request") {
    const { pull_request: pr } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
    const body = (pr.body ?? "").replace(/<!--[\s\S]*?-->/g, "");
    return {
      base: git("merge-base", pr.base.sha, pr.head.sha).trim(),
      head: pr.head.sha,
      reason: body.match(/^[ \t]*Novidades dispensadas[ \t]*[—:][ \t]*([^\r\n]+)$/im)?.[1]?.trim(),
    };
  }
  if (!base || !head || rest.length || (option && (option !== "--sem-impacto" || !reason))) {
    throw new Error('Uso: node scripts/check-novidades.mjs BASE HEAD [--sem-impacto "motivo"]');
  }
  const commit = ref => git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").trim();
  return { base: commit(base), head: commit(head), reason: reason?.trim() };
}

function internalFile(path) {
  return /^(?:docs|tests|scripts|\.github)\//.test(path) ||
    /(?:^|\/)(?:__tests__|__mocks__)\//.test(path) ||
    /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path) ||
    /\.md$/i.test(path);
}

function editorialChange(diff) {
  // Inspect changed values so editing the interface or its comments alone cannot satisfy the check.
  const hunks = diff.split(/^@@.*@@.*$/m).slice(1);
  const entryValue = /^\+\s*(?:(?:title|description|date|category):\s*"[^"]|"(?:[^"\\]|\\.)+"[,]?\s*$)/m;
  return hunks.some(hunk => entryValue.test(hunk) ||
    (/^[+-]\s*(?:homologOnly|requiresActivation):\s*(?:true|false),?\s*$/m.test(hunk) &&
      !/^-\s*title:\s*"/m.test(hunk)));
}

function checkPublicCatalog(head) {
  const source = git("show", head + ":" + catalog);
  const fields = /^\s*(?:title|description):\s*"((?:[^"\\]|\\.)*)",\s*$/gm;
  const internalAdminReference =
    /\b(?:central (?:administrativa|de administracao)|painel de admin|painel administrativo interno|saude dos tenants|admin-console)\b|\badministracao\s*(?:→|->)/;
  for (const [, value] of source.matchAll(fields)) {
    const normalized = value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    if (internalAdminReference.test(normalized)) {
      throw new Error("Registre as mudanças do painel administrativo interno na documentação interna, conforme AGENTS.md.");
    }
  }
}

try {
  const { base, head, reason } = reviewRange();
  const files = git("diff", "--no-renames", "--name-only", "-z", base, head, "--").split("\0").filter(Boolean);
  if (files.includes(catalog)) checkPublicCatalog(head);
  if (files.every(internalFile)) {
    console.log("A comparação contém apenas arquivos internos ou está vazia.");
  } else if (files.includes(catalog) && editorialChange(git("diff", "--no-ext-diff", "--unified=0", base, head, "--", ":(literal)" + catalog))) {
    console.log("O catálogo contém uma alteração editorial. Confira a cobertura e o ambiente das notas na revisão.");
  } else if (reason && !/^(?:motivo|n\/?a|nenhum|[-.\s]+)$/i.test(reason)) {
    console.log("Dispensa de nota registrada para revisão:", reason);
  } else {
    throw new Error("Atualize Novidades com o efeito da entrega. Para uma mudança interna, registre o motivo da dispensa conforme AGENTS.md.");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
