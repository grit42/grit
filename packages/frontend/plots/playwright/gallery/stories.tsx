import { useState, type ReactNode } from "react";
import { ThemeProvider } from "@grit42/client-library/components";
import { Plot, PlotSettingsPanel, type PlotNotice } from "@grit42/plots";
import { DATASETS } from "../../src/datasets";
import { summarise } from "../../src/summarise";

export interface FigureProps {
  dataset: string;
  theme?: "dark" | "light";
  width?: number;
  height?: number;
  /** The host's notices, ahead of the plot's own. */
  notices?: PlotNotice[];
}

const datasetOf = (id: string) => {
  const found = DATASETS.find((dataset) => dataset.id === id);
  if (!found) throw new Error(`Unknown dataset: ${id}`);
  return found;
};

/** A playground dataset's plot in a fixed frame. */
export const Figure = ({
  dataset,
  theme = "dark",
  width = 960,
  height = 540,
  notices,
}: FigureProps) => {
  const found = datasetOf(dataset);
  const { included } = summarise(found, found.plot);
  return (
    <ThemeProvider colorScheme={theme}>
      <div data-testid="figure" style={{ width, height }}>
        <Plot
          def={found.plot}
          data={included}
          dataProperties={found.properties}
          notices={notices}
        />
      </div>
    </ThemeProvider>
  );
};

/** The plot with its settings panel; changes and notes stay, as in a host. */
export const FigureWithSettings = ({
  dataset,
  theme = "dark",
  width = 1200,
  height = 680,
}: FigureProps) => {
  const found = datasetOf(dataset);
  const [plot, setPlot] = useState(found.plot);
  const { included } = summarise(found, plot);
  return (
    <ThemeProvider colorScheme={theme}>
      <div data-testid="figure" style={{ width, height }}>
        <PlotSettingsPanel
          plot={plot}
          data={included}
          properties={found.properties}
          onChange={setPlot}
        >
          <Plot
            def={plot}
            data={included}
            dataProperties={found.properties}
            onChange={setPlot}
            annotationAuthor="gallery"
          />
        </PlotSettingsPanel>
      </div>
    </ThemeProvider>
  );
};

export const STORIES: Record<string, (props: never) => ReactNode> = {
  "plots/Figure": Figure,
  "plots/FigureWithSettings": FigureWithSettings,
};
