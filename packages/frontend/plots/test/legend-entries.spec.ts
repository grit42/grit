// @vitest-environment happy-dom
import { describe, expect, test } from "vitest";
import { createRoot } from "react-dom/client";
import { act, createElement } from "react";
import Plotly from "plotly.js-cartesian-dist-min";
import type { PlotData, PlotlyHTMLElement } from "plotly.js";
import PlotlyChart from "../lib/PlotBase/PlotlyChart";
import { legendFollowers } from "../lib/PlotBase/legendEntries";

type Trace = Partial<PlotData>;

const line = (trace: Trace): Trace => ({
  type: "scatter",
  mode: "lines",
  x: [0, 1],
  y: [1, 1],
  ...trace,
});

/** Mean in two panels, listed in the first; an unlisted study. */
const data = (mean?: boolean | "legendonly") => [
  line({ name: "Mean", legendgroup: "limit mean", visible: mean }),
  line({
    name: "Mean",
    legendgroup: "limit mean",
    showlegend: false,
    xaxis: "x2",
    yaxis: "y2",
  }),
  line({ name: "HC01", legendgroup: "Site A", showlegend: false }),
];

describe("traces left out of the legend", () => {
  test("follow the entry with their group and name", () => {
    expect(legendFollowers(data("legendonly"))).toEqual({
      indices: [1],
      visible: ["legendonly"],
    });
  });

  test("come back with it", () => {
    const hidden = data(true);
    hidden[1]!.visible = "legendonly";
    expect(legendFollowers(hidden)).toEqual({ indices: [1], visible: [true] });
  });

  test("stay as they are where they agree, or have no entry", () => {
    expect(legendFollowers(data())).toEqual({ indices: [], visible: [] });
  });

  test("stay hidden where the host hid them", () => {
    const removed = data("legendonly");
    removed[1]!.visible = false;
    expect(legendFollowers(removed).indices).toEqual([]);
  });
});

test("a drawn chart hides an entry's other traces with it", async () => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  await act(async () => {
    createRoot(host).render(
      createElement(PlotlyChart, {
        data: data(),
        layout: { legend: { groupclick: "toggleitem" } },
      }),
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  const graph = host.querySelector(".js-plotly-plot") as PlotlyHTMLElement;

  // What a legend click does under toggleitem: the clicked trace alone.
  await act(async () => {
    await Plotly.restyle(graph, { visible: "legendonly" }, [0]);
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  const visible = graph.data.map((trace) => (trace as Trace).visible);
  expect(visible).toEqual(["legendonly", "legendonly", undefined]);
});
