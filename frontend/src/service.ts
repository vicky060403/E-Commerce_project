import axios from "axios";
import { QueryClient } from "@tanstack/react-query";
import { configureStore, createSlice } from "@reduxjs/toolkit";
export const query = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});
const ui = createSlice({
  name: "ui",
  initialState: { message: "" },
  reducers: {
    notify(state, action) {
      state.message = action.payload;
    },
  },
});
export const store = configureStore({ reducer: ui.reducer });
let timer: number;
export function notify(message: string) {
  store.dispatch(ui.actions.notify(message));
  clearTimeout(timer);
  timer = window.setTimeout(() => store.dispatch(ui.actions.notify("")), 4500);
}
export const api = axios.create({
  baseURL: "/api/v1",
  timeout: 15000,
  headers: { "X-Morrow": "1" },
});
export function access(token = "") {
  api.defaults.headers.common.Authorization = token ? "Bearer " + token : "";
}
let pending: Promise<void> | undefined;
export function refresh() {
  const rotate = () =>
    api.post("/auth/refresh").then((r) => access(r.data.access));
  return (pending ??= (
    navigator.locks
      ? navigator.locks.request("morrow-refresh", rotate)
      : rotate()
  ).finally(() => (pending = undefined)));
}
api.interceptors.response.use(
  (r) => r,
  async (e) => {
    const config = e.config;
    if (
      e.response?.status === 401 &&
      !config.retry &&
      !config.url.startsWith("/auth/") &&
      config.headers.Authorization
    ) {
      config.retry = true;
      try {
        await refresh();
        config.headers.Authorization =
          api.defaults.headers.common.Authorization;
        return api(config);
      } catch {
        access();
      }
    }
    if (!["/auth/refresh", "/users/me"].includes(config?.url))
      notify(
        e.response?.status === 429
          ? "Too many requests. Try again in a minute."
          : e.response?.data?.detail ||
              "Could not reach the shop. Please retry.",
      );
    throw e;
  },
);
export async function write(
  path: string,
  data: unknown = {},
  method = "post",
  headers: Record<string, string> = {},
) {
  const result = await api.request({ url: path, data, method, headers });
  await query.invalidateQueries();
  return result.data;
}
export const money = (n: number | string) =>
  "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export type Product = {
  id: number;
  title: string;
  store: string;
  price: number;
  mrp: number;
  image: string;
  category: string;
  available: number;
  product: number;
  qty: number;
  label: string;
  description: string;
  rating: number | null;
  sku: string;
  review_count: number;
  demo_catalog: boolean;
};
import { useQuery } from "@tanstack/react-query";
export function useResource<T>(path: string, enabled = true) {
  return useQuery<T>({
    queryKey: [path],
    queryFn: async () =>
      path === "/users/me" && !api.defaults.headers.common.Authorization
        ? null
        : (await api.get(path)).data,
    staleTime: path === "/users/me" ? 30000 : 0,
    enabled,
  });
}
export function useData<T>(path: string, enabled = true) {
  return useResource<T>(path, enabled).data;
}
export type Me = {
  mobile: string | null;
  gender: string | null;
  id: number;
  name: string;
  email: string;
  admin: boolean;
  manage_accounts: boolean;
  seller?: { status: string };
};
export function useMe() {
  return useData<Me>("/users/me");
}
