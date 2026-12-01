import {
  collectValid,
  countsRows,
  toFiniteNumber,
  type PlotDefinition,
  type SourceDatum,
  type Validator,
} from "@grit42/plots";
import type { Dataset } from "./datasets";

const present = (value: unknown) =>
  value !== null && value !== undefined && value !== "";

// As a host would: its rules decide the rows, the plot reports the rest.
export const summarise = (dataset: Dataset, plot: PlotDefinition) => {
  const label = (key: string) =>
    dataset.properties.find((p) => p.name === key)?.display_name ?? key;
  const validators: Validator<SourceDatum>[] = [
    {
      valid: (row) => present(row[plot.x.key]),
      reason: `${label(plot.x.key)} missing`,
    },
  ];
  if (!countsRows(plot)) {
    validators.push({
      valid: (row) => toFiniteNumber(row[plot.y.key]) !== null,
      reason: `${label(plot.y.key)} missing or not a number`,
    });
  }
  const group = plot.groupBy?.[0];
  const groupOf = group ? (row: SourceDatum) => String(row[group]) : undefined;
  return collectValid(dataset.data, validators, {
    getGroup: groupOf,
    getCategory: groupOf,
  });
};
