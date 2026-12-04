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

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import Input from "../lib/components/Input";

afterEach(cleanup);

const noop = () => {};

describe("Input", () => {
  it("is named by its label, not its placeholder", () => {
    render(
      <Input
        type="string"
        label="Plot title"
        placeholder="Generated from the axes"
        value=""
        onChange={noop}
      />,
    );
    const field = screen.getByRole("textbox", { name: "Plot title" });
    expect(field).toBe(screen.getByLabelText("Plot title"));
  });

  it("names each kind of field", () => {
    render(
      <>
        <Input type="integer" label="Count" value={3} onChange={noop} />
        <Input type="textarea" label="Note" value="" onChange={noop} />
        <Input type="checkbox" label="Shown" value onChange={noop} />
      </>,
    );
    expect(screen.getByLabelText("Count").tagName).toBe("INPUT");
    expect(screen.getByLabelText("Note").tagName).toBe("TEXTAREA");
    expect(screen.getByRole("checkbox", { name: "Shown" })).toBeTruthy();
  });

  it("keeps an id it is given", () => {
    render(
      <Input
        type="string"
        id="title-field"
        label="Plot title"
        value=""
        onChange={noop}
      />,
    );
    expect(screen.getByLabelText("Plot title").id).toBe("title-field");
  });

  it("keeps two fields with the same label apart", () => {
    render(
      <>
        <Input type="string" label="Name" value="a" onChange={noop} />
        <Input type="string" label="Name" value="b" onChange={noop} />
      </>,
    );
    const [first, second] = screen.getAllByLabelText("Name");
    expect(first).not.toBe(second);
    expect(first!.id).not.toBe(second!.id);
  });
});
