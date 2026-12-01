import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";

// ---- fake server -------------------------------------------------------------
const USER = { id: 7, name: "Sara", email: "sara@example.com", is_admin: false };
let loggedIn;

function jsonRes(status, body) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
}

beforeEach(() => {
  loggedIn = false;
  localStorage.clear();
  sessionStorage.clear();
  window.location.hash = "";
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.scrollTo = () => {};
  globalThis.IntersectionObserver = class { observe() {} disconnect() {} unobserve() {} };
  HTMLCanvasElement.prototype.getContext = () => null;

  globalThis.fetch = vi.fn((url, opts = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, "");
    if (path === "/health") return jsonRes(200, { status: "healthy" });
    if (path === "/api/auth/refresh") return loggedIn ? jsonRes(200, { access_token: "t", user: USER }) : jsonRes(401, { detail: "no" });
    if (path === "/api/auth/me") return loggedIn ? jsonRes(200, USER) : jsonRes(401, { detail: "no" });
    if (path === "/api/auth/login") {
      const body = JSON.parse(opts.body);
      if (body.password !== "Correct#Pass1") return jsonRes(401, { detail: "Incorrect email or password." });
      loggedIn = true;
      return jsonRes(200, { access_token: "t", user: USER });
    }
    if (path === "/api/auth/logout") { loggedIn = false; return jsonRes(200, { ok: true }); }
    if (path === "/api/account/usage") return jsonRes(200, { usage: { interview: { label: "Mock interview", used: 1, limit: 5 } } });
    if (path.startsWith("/api/roles")) return jsonRes(200, { roles: [] });
    return jsonRes(200, {});
  });
});

import App from "../App";

describe("App (whole site)", () => {
  it("guest: home loads, Settings is not reachable from the bar", async () => {
    render(<App />);
    expect(await screen.findByRole("link", { name: /login \/ sign up/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /account menu/i })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /settings/i })).toBeNull();
  });

  it("wrong password shows an error and stays logged out", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: /login \/ sign up/i }));
    fireEvent.change(await screen.findByLabelText(/email address/i), { target: { value: "sara@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "wrongwrong" } });
    fireEvent.submit(screen.getByLabelText(/email address/i).closest("form"));
    expect(await screen.findByText(/incorrect email or password/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /account menu/i })).toBeNull();
  });

  it("login -> avatar menu -> Settings page -> logout", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: /login \/ sign up/i }));
    fireEvent.change(await screen.findByLabelText(/email address/i), { target: { value: "sara@example.com" } });
    fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: "Correct#Pass1" } });
    fireEvent.submit(screen.getByLabelText(/email address/i).closest("form"));

    const menuBtn = await screen.findByRole("button", { name: /account menu for sara/i });
    // the bar has no Settings / Logout clutter any more
    expect(within(screen.getByRole("navigation", { name: /main/i })).queryByText(/settings/i)).toBeNull();

    fireEvent.click(menuBtn);
    fireEvent.click(screen.getByRole("menuitem", { name: /settings/i }));
    expect(await screen.findByRole("heading", { name: /^settings$/i })).toBeInTheDocument();
    expect(await screen.findByText(/1 \/ 5 used/)).toBeInTheDocument();
    expect(screen.queryByRole("menu")).toBeNull(); // closed after navigation

    fireEvent.click(screen.getByRole("button", { name: /account menu for sara/i }));
    fireEvent.click(screen.getByRole("menuitem", { name: /logout/i }));
    expect(await screen.findByRole("link", { name: /login \/ sign up/i })).toBeInTheDocument();
    expect(localStorage.getItem("prepmate_token")).toBeNull();
  });

  it("saved session: user is logged in after reload (cookie refresh)", async () => {
    loggedIn = true;
    render(<App />);
    expect(await screen.findByRole("button", { name: /account menu for sara/i })).toBeInTheDocument();
  });

  it("Settings page asks guests to login", async () => {
    window.location.hash = "#/settings";
    render(<App />);
    expect(await screen.findByText(/please login to continue/i)).toBeInTheDocument();
  });

  it("Admin page is blocked for normal users", async () => {
    loggedIn = true;
    window.location.hash = "#/admin";
    render(<App />);
    expect(await screen.findByText(/owner access only/i)).toBeInTheDocument();
  });
});

describe("robustness", () => {
  it("unknown URL shows a 404 page, and the tab title follows the page", async () => {
    window.location.hash = "#/does-not-exist";
    render(<App />);
    expect(await screen.findByText(/page not found/i)).toBeInTheDocument();
    expect(document.title).toMatch(/not found/i);
  });

  it("a crashing page shows the friendly error screen, not a blank page", async () => {
    const { default: ErrorBoundary } = await import("../ErrorBoundary");
    const Boom = () => { throw new Error("boom"); };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(screen.getByRole("alert")).toHaveTextContent(/something went wrong/i);
    spy.mockRestore();
  });
});
