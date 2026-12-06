import { createRoot } from "react-dom/client";
import { ArcadeAuthProvider } from "./auth.tsx";
import { App } from "./App.tsx";
import "./styles.css";
import "./guide.css";
import "./dark.css";

createRoot(document.getElementById("root")!).render(
  <ArcadeAuthProvider><App /></ArcadeAuthProvider>,
);
