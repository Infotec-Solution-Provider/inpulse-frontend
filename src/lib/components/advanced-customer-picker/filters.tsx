import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { CatalogSelect, choiceLabel, isSelectField } from "./catalog-select";
import { DocumentFilter, formatFilterDocument } from "./document-filter";
import {
  type Choice,
  type LoadCatalog,
  type CustomerFilterGroup,
  type FilterInput,
  type FilterValue,
  customerCriteria,
  hasValue,
  stateCodes,
  type Field,
  type FieldName,
  catalog,
} from "./model";

export function filterSections(
  groups: readonly CustomerFilterGroup[],
  fields?: readonly FieldName[],
) {
  return groups
    .map((key) => ({
      key,
      label: catalog[key].label,
      fields: catalog[key].fields.filter(
        (field) =>
          !fields ||
          fields.includes(field.name) ||
          (field.name === "state" && (fields.includes("city") || fields.includes("cityExact"))) ||
          fields.includes(field.name.replace(/(Id|Exact)$/, "") as FieldName),
      ) as Field[],
    }))
    .filter((section) => section.fields.length > 0);
}

type FilterProps = {
  sections: ReturnType<typeof filterSections>;
  values: FilterInput;
  onChange: (key: FieldName, value: FilterValue) => void;
};

/** With the panel collapsed each selected value can still be removed independently. */
export function ActiveFilters({ sections, values, onChange }: FilterProps) {
  const criteria = customerCriteria(values);
  const multipleStates = stateCodes(values).length > 1;
  return (
    <div className="cp-active-filters" role="group" aria-label="Filtros aplicados">
      {sections.flatMap(({ fields }) =>
        fields.flatMap(({ name, label, options, date }) => {
          const value = values[name];
          if (!value || !hasValue(value)) return [];
          const choices = Array.isArray(value)
            ? value
            : [
                {
                  value,
                  label:
                    name === "document" || name === "stateRegistration"
                      ? formatFilterDocument(name, criteria)
                      : date
                        ? value.split("-").reverse().join("/")
                        : value.trim(),
                },
              ];
          return choices.map((item) => {
            const text = options?.[item.value] ?? label + " · " + choiceLabel(item, multipleStates);
            return (
              <button
                type="button"
                key={[name, item.state, item.value].join(":")}
                title={text}
                aria-label={"Remover filtro " + text}
                onClick={(event) => {
                  const current = event.currentTarget;
                  const group = current.parentElement;
                  const index = group ? Array.from(group.children).indexOf(current) : 0;
                  const trigger = current
                    .closest(".ip-customer-picker")
                    ?.querySelector("button[aria-controls]");
                  onChange(
                    name,
                    Array.isArray(value) ? value.filter((choice) => choice !== item) : "",
                  );
                  // Removing a state may also remove the next several city chips.
                  requestAnimationFrame(() => {
                    const target = group?.isConnected
                      ? (group.children[index] ?? group.lastElementChild)
                      : trigger;
                    if (target instanceof HTMLButtonElement) target.focus();
                  });
                }}
              >
                <span>{text}</span>
                <X size={14} aria-hidden />
              </button>
            );
          });
        }),
      )}
    </div>
  );
}

export function AdvancedFilters({
  sections,
  values,
  onChange,
  loadCatalog,
}: FilterProps & { loadCatalog: LoadCatalog }) {
  const states = stateCodes(values);
  const criteria = customerCriteria(values);
  const [selected, setSelected] = useState(sections[0].key);
  // Never share option lists across sessions or companies.
  const cache = useMemo(() => new Map<string, Choice[]>(), [loadCatalog]);
  const current = sections.find((section) => section.key === selected) ?? sections[0];
  return (
    <div className="cp-advanced">
      <div className="cp-flex cp-groups" role="group" aria-label="Grupo de filtros">
        {sections.map(({ key, label, fields }) => {
          const count = fields.filter((field) => hasValue(values[field.name])).length;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={key === current.key}
              onClick={() => setSelected(key)}
            >
              {label}
              {count ? " (" + count + ")" : ""}
            </button>
          );
        })}
      </div>
      <div className="cp-grid">
        {current.fields.map((field) => {
          const { name, label, date, inputMode, maxLength } = field;
          const value = values[name];
          if (name === "document" || name === "stateRegistration")
            return (
              <DocumentFilter
                key={name}
                name={name}
                label={label}
                values={criteria}
                onChange={onChange}
              />
            );
          if (isSelectField(field))
            return (
              <CatalogSelect
                key={name === "cityExact" ? "cities:" + states.join(",") : name}
                field={field}
                states={states}
                selected={Array.isArray(value) ? value : undefined}
                onChange={onChange}
                load={loadCatalog}
                cache={cache}
              />
            );
          return (
            <label key={name}>
              {label}
              <input
                type={date ? "date" : "text"}
                autoComplete="off"
                maxLength={maxLength ?? 120}
                inputMode={inputMode}
                max={date ? "9999-12-31" : undefined}
                value={typeof value === "string" ? value : ""}
                disabled={current.key === "purchases" && criteria.purchaseStatus === "no"}
                onChange={(e) => onChange(name, e.target.value)}
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
