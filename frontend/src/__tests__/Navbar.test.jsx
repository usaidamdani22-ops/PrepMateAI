import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import Navbar from "../Navbar";

beforeAll(() => {
  window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});

const user = { name: "Ali Khan", email: "ali@example.com", is_admin: false };

describe("Navbar", () => {
  it("guest sees login button and the 4 tools + Home + Contact, no Settings", () => {
    render(<Navbar user={null} route="/" scrolled={false} onLogout={() => {}} />);
    expect(screen.getByRole("link", { name: /login \/ sign up/i })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: /main/i });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent.replace(/\W/gu, ""))).toEqual(
      ["Home", "Interview", "Resume", "JobMatch", "Roadmap", "Contact"].map((x) => x)
    );
    expect(screen.queryByText("Settings")).toBeNull();
  });

  it("logged-in: Settings/History/Logout are NOT in the bar, they are inside the user menu", () => {
    const onLogout = vi.fn();
    render(<Navbar user={user} route="/" scrolled={false} onLogout={onLogout} />);
    const nav = screen.getByRole("navigation", { name: /main/i });
    expect(within(nav).queryByText(/settings/i)).toBeNull();
    expect(screen.queryByRole("menu")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /account menu/i }));
    const menu = screen.getByRole("menu");
    expect(within(menu).getByText("ali@example.com")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: /my history/i })).toHaveAttribute("href", "#/history");
    expect(within(menu).getByRole("menuitem", { name: /settings/i })).toHaveAttribute("href", "#/settings");
    expect(within(menu).queryByRole("menuitem", { name: /admin/i })).toBeNull();

    fireEvent.click(within(menu).getByRole("menuitem", { name: /logout/i }));
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("admin gets the Admin item", () => {
    render(<Navbar user={{ ...user, is_admin: true }} route="/" scrolled={false} onLogout={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /account menu/i }));
    expect(screen.getByRole("menuitem", { name: /admin/i })).toHaveAttribute("href", "#/admin");
  });

  it("menu closes on Escape and on outside click, aria-expanded follows", () => {
    render(<Navbar user={user} route="/" scrolled={false} onLogout={() => {}} />);
    const btn = screen.getByRole("button", { name: /account menu/i });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(btn).toHaveFocus();

    fireEvent.click(btn);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("menu closes when the route changes", () => {
    const { rerender } = render(<Navbar user={user} route="/" scrolled={false} onLogout={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /account menu/i }));
    rerender(<Navbar user={user} route="/settings" scrolled={false} onLogout={() => {}} />);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("active page is marked", () => {
    render(<Navbar user={null} route="/resume" scrolled={false} onLogout={() => {}} />);
    expect(screen.getByRole("link", { name: /resume/i })).toHaveAttribute("aria-current", "page");
  });

  it("mobile drawer opens with tools + account links + logout, and closes on Escape", () => {
    const onLogout = vi.fn();
    const { container } = render(<Navbar user={{ ...user, is_admin: true }} route="/" scrolled={false} onLogout={onLogout} />);
    fireEvent.click(screen.getByRole("button", { name: /open menu/i }));
    const drawer = container.querySelector("#pm-drawer");
    expect(drawer).not.toBeNull();
    for (const t of ["Interview", "Resume", "Job Match", "Roadmap", "My History", "Settings", "Admin", "Logout"]) {
      expect(within(drawer).getByText(t)).toBeInTheDocument();
    }
    fireEvent.keyDown(document, { key: "Escape" });
    expect(container.querySelector("#pm-drawer")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /open menu/i }));
    fireEvent.click(within(container.querySelector("#pm-drawer")).getByText("Logout"));
    expect(onLogout).toHaveBeenCalled();
  });
});
