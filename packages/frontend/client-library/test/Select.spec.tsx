/**
 * Copyright 2025 grit42 A/S. <https://grit42.com/>
 *
 * This file is part of @grit42/client-library.
 *
 * @grit42/client-library is free software: you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation, either version 3 of the License, or  any later version.
 *
 * @grit42/client-library is distributed in the hope that it will be useful, but
 * WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY
 * or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along with
 * @grit42/client-library. If not, see <https://www.gnu.org/licenses/>.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Select from "../lib/components/Select";

afterEach(cleanup);

const OPTIONS = [
  { value: "t1", label: "Treatment 1" },
  { value: "t2", label: "Treatment 2" },
];

describe("Select", () => {
  it("is a combobox named by its label", () => {
    render(<Select label="Group 2" options={OPTIONS} />);
    const box = screen.getByRole("combobox", { name: "Group 2" });
    expect(box.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens a listbox it points at, and picks an option", () => {
    const onChange = vi.fn();
    render(<Select label="Group 2" options={OPTIONS} onChange={onChange} />);
    const box = screen.getByRole("combobox", { name: "Group 2" });
    fireEvent.focus(box);
    expect(box.getAttribute("aria-expanded")).toBe("true");
    const list = screen.getByRole("listbox", { name: "Group 2" });
    expect(box.getAttribute("aria-controls")).toBe(list.id);
    fireEvent.click(screen.getByRole("option", { name: "Treatment 2" }));
    expect(onChange.mock.calls[0]?.[0]).toBe("t2");
  });

  it("marks the selected option", () => {
    render(<Select label="Group 2" options={OPTIONS} value="t1" />);
    fireEvent.focus(screen.getByRole("combobox"));
    const selected = (name: string) =>
      screen.getByRole("option", { name }).getAttribute("aria-selected");
    expect(selected("Treatment 1")).toBe("true");
    expect(selected("Treatment 2")).toBe("false");
  });

  it("points at the option the keyboard reached", () => {
    render(<Select label="Group 2" options={OPTIONS} />);
    const box = screen.getByRole("combobox");
    fireEvent.focus(box);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    const active = box.getAttribute("aria-activedescendant");
    expect(document.getElementById(active!)?.getAttribute("role")).toBe(
      "option",
    );
  });

  it("is the search field itself when searchable", () => {
    render(<Select label="Endpoint" options={OPTIONS} isCombobox />);
    const box = screen.getByRole("combobox", { name: "Endpoint" });
    expect(box.tagName).toBe("INPUT");
  });

  it("lets a multiple select hold several options", () => {
    render(<Select label="Groups" options={OPTIONS} multiple />);
    fireEvent.focus(screen.getByRole("combobox"));
    const list = screen.getByRole("listbox", { name: "Groups" });
    expect(list.getAttribute("aria-multiselectable")).toBe("true");
  });
});
