import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const checker = fileURLToPath(new URL("../../scripts/check-novidades.mjs", import.meta.url));
const catalog = "src/app/(private)/[instance]/changelog/changelog-data.ts";

test("verifica os intervalos de uma entrega e a decisão editorial do pull request", t => {
  const cwd = mkdtempSync(join(tmpdir(), "inpulse-novidades-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  function commit(file, content) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), content);
    git("add", "-A");
    git("-c", "user.name=Teste", "-c", "user.email=teste@example.invalid", "-c", "commit.gpgsign=false", "commit", "-qm", "fixture");
    return git("rev-parse", "HEAD");
  }
  function check(args, env = {}) {
    return spawnSync(process.execPath, [checker, ...args], {
      cwd, env: { ...process.env, GITHUB_EVENT_NAME: "", ...env }, encoding: "utf8",
    });
  }

  git("init", "-q");
  const entry = 'export const CHANGELOG_ENTRIES = [\n  {\n    title: "Atendimento",\n    homologOnly: true,\n  },\n];\n';
  const base = commit(catalog, entry);
  const docs = commit("docs/manual.md", "Revisado");
  assert.equal(check([base, docs]).status, 0);
  const feature = commit("src/atendimento.ts", "export const compacta = true;");
  assert.equal(check([docs, feature]).status, 1);
  assert.equal(check([docs, feature, "--sem-impacto", "Atualização de tipos sem efeito no atendimento"]).status, 0);
  const comment = commit(catalog, "// Comentário editorial\n" + entry);
  assert.equal(check([docs, comment]).status, 1);
  const updated = commit(catalog, entry.replace("Atendimento", "Fila de atendimento"));
  assert.equal(check([docs, updated]).status, 0);
  const promoted = commit(catalog, entry.replace("Atendimento", "Fila de atendimento").replace("    homologOnly: true,\n", ""));
  assert.equal(check([updated, promoted]).status, 0);

  const publicAdmin = commit(catalog, entry.replace("Atendimento", "Monitoria para administradores"));
  assert.equal(check([promoted, publicAdmin]).status, 0);
  const internalTitle = commit(catalog, entry.replace("Atendimento", "Melhorias na Central Administrativa"));
  assert.equal(check([publicAdmin, internalTitle]).status, 1);
  const internalDescription = commit(catalog, entry.replace(
    "    homologOnly: true,",
    '    homologOnly: true,\n    instances: ["infotec"],\n    description:\n      "Em Administração → Saúde dos tenants, confira a disponibilidade.",',
  ));
  const rejected = check([publicAdmin, internalDescription, "--sem-impacto", "Entrega restrita à homologação"]);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /painel administrativo interno/);
  const removed = commit(catalog, 'export const CHANGELOG_ENTRIES = [];\n');
  assert.equal(check([internalDescription, removed, "--sem-impacto", "Retirada de nota interna do catálogo"]).status, 0);

  const eventPath = join(cwd, "pr.json");
  const env = { GITHUB_EVENT_NAME: "pull_request", GITHUB_EVENT_PATH: eventPath };
  function pullRequest(body) {
    writeFileSync(eventPath, JSON.stringify({ pull_request: { base: { sha: docs }, head: { sha: feature }, body } }));
    return check([], env).status;
  }
  assert.equal(pullRequest("<!-- Novidades dispensadas — instrução do modelo -->"), 1);
  assert.equal(pullRequest("Novidades dispensadas —\n\n## Testes"), 1);
  assert.equal(pullRequest("Novidades dispensadas — extração de código compartilhado sem mudança de comportamento"), 0);
});
