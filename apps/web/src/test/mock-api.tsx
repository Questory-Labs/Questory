import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { ResourceProvider, ResourceStore } from "@questorylabs/qhttp/react";
import type { Mock } from "vitest";

type Handler = (body: unknown) => unknown;

export const routeApi = (mock: Mock, routes: Record<string, unknown | Handler>) => {
  mock.mockImplementation(async (path: string, init: RequestInit = {}) => {
    const key = `${init.method ?? "GET"} ${path.split("?")[0]}`;
    if (!(key in routes)) throw new Error(`Unexpected request: ${key}`);
    const route = routes[key];
    const body: unknown = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    const result = typeof route === "function" ? (route as Handler)(body) : route;
    if (result instanceof Error) throw result;
    return result;
  });
};

export const sentTo = (mock: Mock, key: string): unknown[] =>
  mock.mock.calls
    .filter(([path, init]) => `${init?.method ?? "GET"} ${path}` === key)
    .map(([, init]) => (typeof init?.body === "string" ? JSON.parse(init.body) : undefined));

export const httpError = (status: number, message: string) =>
  Object.assign(new Error(JSON.stringify({ statusCode: status, message })), { status });

export const renderWithStore = (ui: ReactElement) =>
  render(
    <ResourceProvider store={new ResourceStore({ retries: false })}>{ui}</ResourceProvider>,
  );
