import React, { useEffect, useRef } from "react";
import axios from "axios";
import { X } from "lucide-react";
export const deviceOnly =
  !import.meta.env.VITE_API_URL &&
  !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) &&
  location.pathname !== "/nearby";
export function ServiceNotice({ feature }) {
  return (
    <div role="status" className="serviceNotice">
      {feature} unavailable here because this site isn't connected to its
      server. <a href="/device">Open device notes</a>
    </div>
  );
}
export const api = axios.create({
  baseURL: deviceOnly
    ? "/api"
    : location.pathname === "/nearby"
      ? "/api"
      : import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  withCredentials: true,
  headers: { "X-Notepad": "1" },
  timeout: 20000,
});
export const colors = ["cream", "mint", "lilac", "sky", "peach", "rose"];
export function toast(message) {
  window.dispatchEvent(new CustomEvent("toast", { detail: message }));
}
api.interceptors.response.use(
  (r) => r.data,
  (e) => {
    if (
      e.response?.status === 401 &&
      e.config.url != "/auth/login" &&
      !document.querySelector("dialog .editor")
    )
      window.dispatchEvent(new Event("expired"));
    if (e.config.url != "/auth/me" && !e.config.silent)
      toast(
        e.response?.data?.error ||
          {
            429: "Too many attempts. Try later.",
            404: "Not found",
            401: "Please sign in again.",
          }[e.response?.status] ||
          "Request failed. Check your connection.",
      );
    return Promise.reject(e);
  },
);
export function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
export function copy(value) {
  navigator.clipboard?.writeText(value).then(
    () => toast("Copied"),
    () => toast("Clipboard unavailable"),
  ) || toast("Clipboard unavailable");
}
export function Icon({ icon: Symbol, label, ...props }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}>
      <Symbol size={18} />
    </button>
  );
}
export function Modal({ close, children, label }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      aria-label={label}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="row">
        <strong>{label}</strong>
        <Icon label="Close" icon={X} onClick={close} />
      </div>
      {children}
    </dialog>
  );
}
export function confirmAction(label, message, run) {
  window.dispatchEvent(
    new CustomEvent("confirmAction", { detail: { label, message, run } }),
  );
}
export function Swatches({ value, onChange }) {
  return (
    <div className="tools">
      {colors.map((c) => (
        <button
          type="button"
          key={c}
          aria-label={c}
          title={c}
          aria-pressed={c === value}
          className={"swatch " + c}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  );
}
