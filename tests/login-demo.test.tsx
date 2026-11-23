// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const flags = { demo: true };
const api = vi.fn();
vi.mock("../src/services/api", () => ({
  api: (...a: unknown[]) => api(...a),
  get demoEnabled() {
    return flags.demo;
  },
}));
const auth = {
  mode: "online" as "online" | "demo",
  login: vi.fn(),
  switchDemoRole: vi.fn(),
  enterDemo: vi.fn(),
};
vi.mock("../src/context/AuthState", () => ({ useAuth: () => auth }));
vi.mock("../src/context/AppState", () => ({
  useApp: () => ({ setCurrentTab: vi.fn() }),
}));

import { LoginView } from "../src/components/auth/LoginView";

beforeEach(() => {
  flags.demo = true;
  auth.mode = "online";
  auth.enterDemo.mockReset();
  api.mockReset();
});
afterEach(cleanup);

const demoButton = () =>
  screen.queryByRole("button", { name: /try demo, no sign-in/i });

describe("no-sign-in demo button", () => {
  it("is shown online when demo mode is enabled", () => {
    render(<LoginView />);
    expect(demoButton()).not.toBeNull();
  });

  it("clicking enters local demo mode and sends no request", () => {
    render(<LoginView />);
    fireEvent.click(demoButton()!);
    expect(auth.enterDemo).toHaveBeenCalledTimes(1);
    expect(api).not.toHaveBeenCalled();
  });

  it("is hidden when demo mode is disabled", () => {
    flags.demo = false;
    render(<LoginView />);
    expect(demoButton()).toBeNull();
  });

  it("is hidden once already in demo mode", () => {
    auth.mode = "demo";
    render(<LoginView />);
    expect(demoButton()).toBeNull();
  });
});
