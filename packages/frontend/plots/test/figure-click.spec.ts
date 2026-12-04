// @vitest-environment happy-dom
import { describe, expect, test, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { act, createElement } from "react";
import Plot from "../lib/Plot";
import type { SourceDataProperties } from "../lib/types";

const properties: SourceDataProperties = [
  { name: "response", display_name: "Response (%)", type: "decimal" },
  { name: "concentration", display_name: "Concentration", type: "decimal" },
];

const data = [
  { response: -2, concentration: 1 },
  { response: 50, concentration: 5 },
];

type GraphDiv = HTMLElement & { emit: (event: string, data: unknown) => void };

/** A drawn scatter plot's Plotly graph, its handlers attached. */
const draw = async (onClick?: (event: unknown) => void) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  await act(async () => {
    createRoot(host).render(
      createElement(Plot, {
        def: {
          type: "scatter",
          x: { key: "concentration", axisType: "linear" },
          y: { key: "response", axisType: "linear" },
        },
        data,
        dataProperties: properties,
        onClick,
      } as never),
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  const graph = host.querySelector(".js-plotly-plot") as GraphDiv | null;
  if (!graph) throw new Error("plot did not render");
  return graph;
};

describe("a figure's clicks", () => {
  test("reach the host", async () => {
    const onClick = vi.fn();
    const graph = await draw(onClick);
    const event = { points: [{ x: 5, y: 50 }] };
    await act(async () => graph.emit("plotly_click", event));
    expect(onClick).toHaveBeenCalledWith(event);
  });

  test("need no handler", async () => {
    const graph = await draw();
    await act(async () => graph.emit("plotly_click", { points: [] }));
  });
});
