import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Provider } from "react-redux";
import { query, store, refresh } from "./service";
import App from "./App";
import "./index.css";
import "./market.css";
import "./profile.css";
import "./theme.css";
import "./shop.css";
refresh()
  .catch(() => {})
  .finally(() =>
    createRoot(document.getElementById("root")!).render(
      <Provider store={store}>
        <QueryClientProvider client={query}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </QueryClientProvider>
      </Provider>,
    ),
  );
