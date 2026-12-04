// @vitest-environment happy-dom
import { beforeEach, describe, expect, test, vi } from "vitest";
import { buildDownloadRequest, downloadPlot } from "../lib/PlotBase/download";

/** A legend 377 px tall; the plot leaves it its height less 104 px. */
const LEGEND = 377;
let share = 1;

const Plotly = vi.hoisted(() => ({
  downloadImage: vi.fn(),
  newPlot: vi.fn(),
  purge: vi.fn(),
}));
vi.mock("plotly.js-cartesian-dist-min", () => ({ default: Plotly }));

beforeEach(() => {
  vi.clearAllMocks();
  share = 1;
  Plotly.newPlot.mockImplementation(
    (probe: object, _data: unknown, layout: { height: number }) => {
      const room = (layout.height - 104) * share;
      Object.assign(probe, {
        _fullLayout: { legend: { _height: LEGEND, _maxHeight: room } },
      });
    },
  );
});

const graph = (maxHeight: number, showlegend = true) =>
  ({
    data: [{ name: "HC01" }],
    layout: { showlegend },
    _fullLayout: {
      width: 700,
      height: 321,
      showlegend,
      legend: { _height: LEGEND, _maxHeight: maxHeight },
    },
  }) as unknown as HTMLElement;

const request = buildDownloadRequest({ format: "svg", filename: "plot" });
const saved = () => Plotly.downloadImage.mock.calls[0]!;

describe("a download", () => {
  test("is the graph as drawn when its legend fits", async () => {
    const div = graph(400);
    await downloadPlot(div, request);
    expect(Plotly.newPlot).not.toHaveBeenCalled();
    expect(saved()).toEqual([div, request]);
  });

  test("grows so a legend that scrolls on screen loses nothing", async () => {
    const div = graph(217);
    await downloadPlot(div, request);
    expect(saved()).toEqual([div, { ...request, width: 700, height: 481 }]);
  });

  test("grows again where the legend gets part of the height", async () => {
    share = 0.5;
    await downloadPlot(graph(108), request);
    expect(Plotly.newPlot).toHaveBeenCalledTimes(3);
    expect(saved()[1].height).toBeGreaterThan(590);
  });

  test("draws a hidden legend in a copy as tall as it needs", async () => {
    const div = graph(0, false);
    await downloadPlot(div, request, { legend: true });
    const [figure, options] = saved();
    expect(figure).not.toBe(div);
    expect(figure.layout.showlegend).toBe(true);
    expect(options).toEqual({ ...request, width: 700, height: 481 });
  });

  test("leaves the probe off the page", async () => {
    await downloadPlot(graph(217), request);
    expect(Plotly.purge).toHaveBeenCalledOnce();
    expect(document.body.children).toHaveLength(0);
  });
});
