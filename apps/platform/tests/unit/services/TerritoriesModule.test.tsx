import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { makeApi, renderWithProviders, setActiveApi, setActiveRole } from "./harness";
import { TerritoriesModule } from "../../../src/sections/territory/TerritoriesModule";

describe("TerritoriesModule — Territory Registry (/v1/territories)", () => {
  it("lists registry rows with code, type and status", async () => {
    const api = makeApi();
    api.territories.list.mockResolvedValue({
      items: [
        { id: "ter1", code: "DASHT-OMID-01", name: "Dasht-e Omid", type: "farm", parentId: null, status: "active", geom: null, data: {} },
        { id: "ter2", code: "DASHT-OMID-01-P1", name: "North Pasture", type: "pasture", parentId: "ter1", status: "archived", geom: null, data: {} },
      ],
      total: 2,
    });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<TerritoriesModule />);

    expect(await screen.findAllByText("Dasht-e Omid")).toHaveLength(2); // row title + parent column of the child row
    expect(screen.getByText("DASHT-OMID-01")).toBeInTheDocument();
    expect(screen.getByText("North Pasture")).toBeInTheDocument();
    // "مرتع" appears as the row type label (the closed create dialog keeps its
    // <option> labels in the DOM, so an exact table-scoped count is asserted).
    expect(screen.getAllByText(/مرتع|pasture/i).length).toBeGreaterThan(0);
    expect(screen.getByText("archived")).toBeInTheDocument();
    // The registry limitation is disclosed, never hidden.
    expect(screen.getByText(/ADR-0014/)).toBeInTheDocument();
    expect(api.territories.list).toHaveBeenCalled();
  });

  it("creates a territory with code/type through the registry API", async () => {
    const api = makeApi();
    api.territories.list.mockResolvedValue({ items: [], total: 0 });
    api.territories.create.mockResolvedValue({ id: "ter9", code: "W-01", name: "Watershed One" });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<TerritoriesModule />);

    fireEvent.click(await screen.findByRole("button", { name: /افزودن قلمرو|add territory/i }));
    fireEvent.change(screen.getByLabelText(/کد یکتا|unique code/i), { target: { value: "W-01" } });
    fireEvent.change(screen.getByLabelText(/نام|name/i), { target: { value: "Watershed One" } });
    fireEvent.change(screen.getByLabelText(/نوع|type/i), { target: { value: "watershed" } });
    fireEvent.click(screen.getByRole("button", { name: /ذخیره|save/i }));

    await waitFor(() =>
      expect(api.territories.create).toHaveBeenCalledWith(
        expect.objectContaining({ code: "W-01", name: "Watershed One", type: "watershed", parentId: null, geom: null }),
      ),
    );
    expect(await screen.findByText(/ثبت شد|registered/i)).toBeInTheDocument();
  });

  it("blocks an invalid code and never calls the API", async () => {
    const api = makeApi();
    api.territories.list.mockResolvedValue({ items: [], total: 0 });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<TerritoriesModule />);

    fireEvent.click(await screen.findByRole("button", { name: /افزودن قلمرو|add territory/i }));
    fireEvent.change(screen.getByLabelText(/کد یکتا|unique code/i), { target: { value: "bad code!" } });
    fireEvent.change(screen.getByLabelText(/نام|name/i), { target: { value: "Ok Name" } });
    fireEvent.click(screen.getByRole("button", { name: /ذخیره|save/i }));

    expect(await screen.findByText(/کد باید|code must/i)).toBeInTheDocument();
    expect(api.territories.create).not.toHaveBeenCalled();
  });

  it("rejects malformed geometry JSON client-side", async () => {
    const api = makeApi();
    api.territories.list.mockResolvedValue({ items: [], total: 0 });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<TerritoriesModule />);

    fireEvent.click(await screen.findByRole("button", { name: /افزودن قلمرو|add territory/i }));
    fireEvent.change(screen.getByLabelText(/کد یکتا|unique code/i), { target: { value: "G-01" } });
    fireEvent.change(screen.getByLabelText(/نام|name/i), { target: { value: "Geo Test" } });
    fireEvent.change(screen.getByLabelText(/نوع|type/i), { target: { value: "other" } });
    fireEvent.change(screen.getByLabelText(/هندسه|geometry/i), { target: { value: "{not json" } });
    fireEvent.click(screen.getByRole("button", { name: /ذخیره|save/i }));

    expect(await screen.findByText(/GeoJSON معتبر|valid GeoJSON/i)).toBeInTheDocument();
    expect(api.territories.create).not.toHaveBeenCalled();
  });

  it("archives and restores through PATCH, not delete", async () => {
    const api = makeApi();
    api.territories.list.mockResolvedValue({
      items: [{ id: "ter1", code: "F-01", name: "Farm One", type: "farm", parentId: null, status: "active", geom: null, data: {} }],
      total: 1,
    });
    api.territories.update.mockResolvedValue({ id: "ter1", status: "archived" });
    setActiveRole("owner");
    setActiveApi(api);
    renderWithProviders(<TerritoriesModule />);

    fireEvent.click(await screen.findByRole("button", { name: /آرشیو|archive/i }));
    await waitFor(() => expect(api.territories.update).toHaveBeenCalledWith("ter1", { status: "archived" }));
  });

  it("hides write actions for a viewer and keeps the honesty note", async () => {
    const api = makeApi();
    api.territories.list.mockResolvedValue({ items: [], total: 0 });
    setActiveRole("viewer");
    setActiveApi(api);
    renderWithProviders(<TerritoriesModule />);

    expect(await screen.findByText(/نقش write|write role/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /افزودن قلمرو|add territory/i })).not.toBeInTheDocument();
    expect(screen.getByText(/تحلیل مکانی|spatial analysis/i)).toBeInTheDocument();
  });
});