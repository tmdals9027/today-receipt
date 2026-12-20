import { TDSMobileAITProvider } from "@toss/tds-mobile-ait";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App.tsx";
import "./index.css";

// 영수증 UI의 포인트 컬러(토스 블루)예요. 원하는 색으로 바꿔도 돼요.
const PRIMARY_COLOR = "#3182F6";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TDSMobileAITProvider brandPrimaryColor={PRIMARY_COLOR}>
      <App />
    </TDSMobileAITProvider>
  </StrictMode>,
);
