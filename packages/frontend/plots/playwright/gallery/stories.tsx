import type { ReactNode } from "react";
import { ThemeProvider } from "@grit42/client-library/components";
import { Plot } from "@grit42/plots";
import { DATASETS } from "../../src/datasets";
import { summarise } from "../../src/summarise";

export interface FigureProps {
  dataset: string;
  theme?: "dark" | "light";
  width?: number;
  height?: number;
}

/** A playground dataset's plot in a fixed frame. */
export const Figure = ({
  dataset,
  theme = "dark",
  width = 960,
  height = 540,
}: FigureProps) => {
  const found = DATASETS.find(({ id }) => id === dataset);
  if (!found) throw new Error(`Unknown dataset: ${dataset}`);
  const { included } = summarise(found, found.plot);
  return (
    <ThemeProvider colorScheme={theme}>
      <div data-testid="figure" style={{ width, height }}>
        <Plot
          def={found.plot}
          data={included}
          dataProperties={found.properties}
        />
      </div>
    </ThemeProvider>
  );
};

export const STORIES: Record<string, (props: never) => ReactNode> = {
  "plots/Figure": Figure,
};
