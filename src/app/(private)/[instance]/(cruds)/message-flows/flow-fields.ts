import type {
  FlowField,
  ResponseContract,
  StructuralSchema,
  StudioStep,
} from "@/lib/services/message-flow-studio.service";
import { edgesOf, isHttpQuery, isLegacyQuery, sorted, stepName } from "./step-model";

export interface FieldOption extends FlowField {
  group: string;
  source?: "http" | "sql" | "customer";
}

const reserved = new Set(["__proto__", "prototype", "constructor"]);

function validSegment(key: string) {
  return key.length > 0 && !key.includes(".") && !reserved.has(key);
}

export function contractOf(step: StudioStep): ResponseContract | undefined {
  return step.config?.responseContract as ResponseContract | undefined;
}

export function schemaFields(
  schema: StructuralSchema,
  root: string,
  rootLabel: string,
  pathOptional = false,
): FlowField[] {
  const fields: FlowField[] = [];
  function visit(node: StructuralSchema | boolean, path: string, label: string, optional: boolean) {
    if (typeof node === "boolean") {
      if (node) fields.push({ path, label, type: "unknown", optional });
      return;
    }
    const type = Array.isArray(node.type) ? node.type.join(" | ") : node.type;
    fields.push({
      path,
      label: node.title || label,
      type: type || (node.properties ? "object" : node.items ? "array" : "unknown"),
      optional,
    });
    for (const [key, property] of Object.entries(node.properties ?? {})) {
      if (validSegment(key))
        visit(property, path + "." + key, key, optional || !node.required?.includes(key));
    }
    if (node.items !== undefined) visit(node.items, path + ".0", "Primeiro item", true);
  }
  if (validSegment(root)) visit(schema, root, rootLabel, pathOptional);
  return fields;
}

export function nativeFieldOptions(catalog: FlowField[]): FieldOption[] {
  return catalog
    .map((field) => ({
      ...field,
      group: field.path.startsWith("contact.")
        ? "Contato"
        : field.path.startsWith("message.")
          ? "Mensagem"
          : "Dados do fluxo",
    }))
    .sort((first, second) => first.group.localeCompare(second.group, "pt-BR"));
}

export function scalarField(type: string) {
  return ["string", "number", "integer", "boolean"].includes(type);
}

export function fieldTypeLabel(type: string) {
  const labels: Record<string, string> = {
    string: "Texto",
    number: "Número",
    integer: "Número inteiro",
    boolean: "Sim ou não",
    null: "Nulo",
    date: "Data e hora",
    json: "JSON",
    binary: "Binário",
    object: "Objeto",
    array: "Lista",
    unknown: "Tipo não declarado",
  };
  return type
    .split(" | ")
    .map((part) => labels[part] || part)
    .join(" ou ");
}

export function fieldsForStep(
  native: FieldOption[],
  steps: StudioStep[],
  consumer: StudioStep,
): FieldOption[] {
  const active = sorted(steps).filter((step) => step.enabled !== false);
  const terminal = new Set(["ASSIGN", "SEND_TO_ADMIN", "SEND_TO_SECTOR_USER"]);
  const edges = new Map(
    active.map((step) => [
      step.stepNumber,
      edgesOf(step).filter((edge) => edge.label !== "Seguinte" || !terminal.has(step.type)),
    ]),
  );
  function canReach(start: number, target: number, excluded?: number, skipSuccessOf?: number) {
    const seen = new Set<number>();
    const pending = [start];
    while (pending.length) {
      const number = pending.pop()!;
      if (number === excluded || seen.has(number) || !edges.has(number)) continue;
      if (number === target) return true;
      seen.add(number);
      for (const edge of edges.get(number)!) {
        if (number !== skipSuccessOf || edge.label !== "Seguinte") pending.push(edge.to);
      }
    }
    return false;
  }

  const target = consumer.stepNumber;
  const options = [...native];
  for (const step of active) {
    if (step.type !== "QUERY" || step.stepNumber === target || step.nextStepId == null) continue;
    const variable = step.config?.storeAs;
    if (typeof variable !== "string" || !validSegment(variable)) continue;
    if (!canReach(1, step.stepNumber, target) || !canReach(step.nextStepId, target)) continue;
    const group = `${step.stepNumber}. ${stepName(step)}`;
    const optional = canReach(1, target, undefined, step.stepNumber);
    const contract = contractOf(step);
    if (step.config?.operation === "resolveContactCustomer") {
      options.push(
        {
          group,
          source: "customer",
          path: variable + ".status",
          label: "Situação do vínculo",
          type: "string",
          optional,
        },
        {
          group,
          source: "customer",
          path: variable + ".customerId",
          label: "Código do cliente encontrado",
          type: "number",
          optional: true,
        },
        {
          group,
          source: "customer",
          path: variable + ".reason",
          label: "Motivo da identificação",
          type: "string",
          optional: true,
        },
      );
    } else if (isHttpQuery(step) || isLegacyQuery(step)) {
      const legacy = isLegacyQuery(step);
      const row = contract?.schema;
      const schema: StructuralSchema =
        legacy && step.config?.single !== true
          ? { type: "array", ...(row && { items: row }) }
          : row || { type: legacy ? "object" : "unknown" };
      const mayReturnNoRow =
        legacy && step.config?.single === true && step.config.required !== true;
      options.push(
        ...schemaFields(
          schema,
          variable,
          "Resultado de " + stepName(step),
          optional || mayReturnNoRow,
        ).map((field): FieldOption => ({ ...field, group, source: legacy ? "sql" : "http" })),
      );
    }
  }
  return [...new Map(options.map((option) => [option.path, option])).values()];
}
