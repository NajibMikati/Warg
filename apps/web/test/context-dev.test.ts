/**
 * Context.dev brand wrapper, unit tests. The SDK is fully mocked, so NO live API
 * call is made and no key/credits are needed. Proves: missing-key handling, that
 * each input kind routes to the right SDK method, the parsed brand is returned,
 * and the in-process cache collapses repeated lookups to one upstream call.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const retrieve = vi.fn();
const retrieveByEmail = vi.fn();
const retrieveByName = vi.fn();
const retrieveByTicker = vi.fn();

vi.mock("context.dev", () => {
  class MockContextDev {
    brand = { retrieve, retrieveByEmail, retrieveByName, retrieveByTicker };
  }
  return { default: MockContextDev, APIError: class APIError extends Error {} };
});

// Re-import the module fresh each time so its lazy client + cache reset.
async function load() {
  vi.resetModules();
  return import("../lib/context-dev");
}

beforeEach(() => {
  retrieve.mockReset().mockResolvedValue({ brand: { domain: "stripe.com", title: "Stripe" } });
  retrieveByEmail.mockReset().mockResolvedValue({ brand: { domain: "stripe.com" } });
  retrieveByName.mockReset().mockResolvedValue({ brand: { title: "Stripe" } });
  retrieveByTicker.mockReset().mockResolvedValue({ brand: { stock: { ticker: "AAPL" } } });
  process.env.CONTEXT_DEV_API_KEY = "test-key";
});

afterEach(() => {
  delete process.env.CONTEXT_DEV_API_KEY;
});

describe("getBrand", () => {
  it("throws a config error when the key is missing, without calling the SDK", async () => {
    delete process.env.CONTEXT_DEV_API_KEY;
    const { getBrand, ContextDevConfigError } = await load();
    await expect(getBrand({ domain: "stripe.com" })).rejects.toBeInstanceOf(ContextDevConfigError);
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("routes each input kind to the matching SDK method", async () => {
    const { getBrand } = await load();
    await getBrand({ domain: "stripe.com" });
    await getBrand({ email: "person@stripe.com" });
    await getBrand({ name: "Stripe" });
    await getBrand({ ticker: "AAPL" });
    expect(retrieve).toHaveBeenCalledWith({ domain: "stripe.com" });
    expect(retrieveByEmail).toHaveBeenCalledWith({ email: "person@stripe.com" });
    expect(retrieveByName).toHaveBeenCalledWith({ name: "Stripe" });
    expect(retrieveByTicker).toHaveBeenCalledWith({ ticker: "AAPL" });
  });

  it("returns the parsed brand profile", async () => {
    const { getBrand } = await load();
    const brand = await getBrand({ domain: "stripe.com" });
    expect(brand).toEqual({ domain: "stripe.com", title: "Stripe" });
  });

  it("caches repeated lookups, one upstream call per key unless fresh", async () => {
    const { getBrand } = await load();
    await getBrand({ domain: "stripe.com" });
    await getBrand({ domain: "stripe.com" });
    expect(retrieve).toHaveBeenCalledTimes(1);
    await getBrand({ domain: "stripe.com" }, { fresh: true });
    expect(retrieve).toHaveBeenCalledTimes(2);
  });
});

describe("isContextDevConfigured", () => {
  it("reflects whether the key is set", async () => {
    const { isContextDevConfigured } = await load();
    expect(isContextDevConfigured()).toBe(true);
    delete process.env.CONTEXT_DEV_API_KEY;
    expect(isContextDevConfigured()).toBe(false);
  });
});
