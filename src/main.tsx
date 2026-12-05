import React from "react";
import ReactDOM from "react-dom/client";
import Home from "./app/page";
import { AdminApp } from "./admin/AdminApp";
import { SiteBackground } from "./components/SiteBackground";
import "./app/globals.css";

if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";

const isAdminRoute = window.location.pathname === "/admin" || window.location.pathname.startsWith("/admin/");

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <SiteBackground />
    {isAdminRoute ? <AdminApp /> : <Home />}
  </React.StrictMode>
);
