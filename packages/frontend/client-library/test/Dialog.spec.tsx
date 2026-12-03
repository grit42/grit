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
import Dialog from "../lib/components/Dialog";

afterEach(cleanup);

describe("Dialog", () => {
  it("is a modal dialog named by its title", () => {
    render(
      <Dialog isOpen title="Download plot">
        <p>Body</p>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Download plot" });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
  });

  it("leaves focus with a field inside that asks for it", () => {
    render(
      <Dialog isOpen title="Add a note">
        <input aria-label="Note" autoFocus />
      </Dialog>,
    );
    expect(document.activeElement).toBe(screen.getByLabelText("Note"));
  });

  it("takes focus itself when nothing inside asks for it", () => {
    render(
      <Dialog isOpen title="Download plot">
        <input aria-label="File name" />
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.contains(dialog)).toBe(true);
  });
});
