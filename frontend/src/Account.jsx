import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, X } from "lucide-react";
import {
  deviceOnly,
  ServiceNotice,
  api,
  toast,
  Icon,
  confirmAction,
  download,
  Swatches,
} from "./ui";
function Password({ label = "Password", name = "password", onChange }) {
  const [show, toggle] = useState(false);
  return (
    <label>
      {label}
      <span className="password">
        <input
          name={name}
          required
          type={show ? "text" : "password"}
          minLength={10}
          maxLength={72}
          autoComplete={
            name === "current" ? "current-password" : "new-password"
          }
          onChange={onChange}
        />
        <Icon
          icon={show ? EyeOff : Eye}
          label={show ? "Hide password" : "Show password"}
          onClick={(e) => {
            e.preventDefault();
            toggle(!show);
          }}
        />
      </span>
    </label>
  );
}
export function Auth({ register, set }) {
  const [name, N] = useState(""),
    [pass, P] = useState(""),
    [again, A] = useState(""),
    [status, S] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    if (deviceOnly || !register || !name) return;
    if (!/^\w{3,30}$/.test(name)) {
      S("Use 3–30 letters, numbers or underscores");
      return;
    }
    let active = true;
    const t = setTimeout(
      () =>
        api
          .get("/auth/available", { params: { username: name } })
          .then((r) => active && S(r.available ? "Available" : "Already taken"))
          .catch(() => active && S("Could not check availability")),
      350,
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [name, register]);
  const title = register ? "Create account" : "Log in";
  async function submit(e) {
    e.preventDefault();
    if (deviceOnly) return;
    B(true);
    const f = new FormData(e.currentTarget);
    try {
      set(
        await api.post(register ? "/auth/register" : "/auth/login", {
          username: name,
          password: pass,
          remember: f.has("remember"),
          ...(register ? { email: f.get("email") } : {}),
        }),
      );
      toast(register ? "Account created" : "Welcome back");
    } catch {
      B(false);
    }
  }
  return (
    <form className="panel" onSubmit={submit}>
      <h2>{title}</h2>
      {deviceOnly && <ServiceNotice feature="Accounts are" />}
      <fieldset className="authFields" disabled={deviceOnly}>
        <label>
          Username
          <input
            autoComplete="username"
            required
            pattern="[a-zA-Z0-9_]{3,30}"
            value={name}
            onChange={(e) => {
              N(e.target.value);
              S("");
            }}
          />
        </label>
        <small aria-live="polite">{status}</small>
        {register && (
          <label>
            Email (optional)
            <input type="email" name="email" />
          </label>
        )}
        <Password
          name={register ? "password" : "current"}
          onChange={(e) => P(e.target.value)}
        />
        {register ? (
          <>
            <meter
              min="0"
              max="4"
              value={
                Number(pass.length >= 10) +
                Number(pass.length >= 15) +
                Number(/\d/.test(pass)) +
                Number(/[^a-z0-9]/i.test(pass))
              }
              aria-label="Password strength"
            />
            <small>10 characters minimum, up to 72 bytes</small>
            <Password
              label="Confirm password"
              name="confirm"
              onChange={(e) => A(e.target.value)}
            />
            {again && again !== pass && <small>Passwords differ</small>}
          </>
        ) : (
          <label>
            <input type="checkbox" name="remember" /> Remember me for 30 days
          </label>
        )}
        <button
          className="primary"
          disabled={
            busy || (register && (again !== pass || status !== "Available"))
          }
        >
          {title}
        </button>
      </fieldset>
      <Link to={register ? "/login" : "/register"}>
        {register ? "Already registered? Log in" : "Create an account"}
      </Link>
    </form>
  );
}
async function backup() {
  const notes = [];
  for (let page = 1; ; page++) {
    const data = await api.get("/notes", { params: { page, view: "Export" } });
    notes.push(...data.items);
    if (!data.more) break;
  }
  download("noteadda.json", JSON.stringify(notes, null, 2));
}
export function Settings({ user, set }) {
  const navigate = useNavigate();
  const fromApp = useLocation().state?.from;
  const [prefs, U] = useState(user.preferences),
    [avatar, V] = useState(user.avatar || "");
  function leave() {
    set(null);
    navigate("/");
  }
  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await api.patch("/users/profile", {
      displayName: f.get("displayName"),
      email: f.get("email"),
      avatar,
    });
    set(await api.patch("/users/preferences", prefs));
    toast("Settings saved");
  }
  function picture(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 100000) return toast("Choose an image under 100 KB");
    const reader = new FileReader();
    reader.onload = () => V(reader.result);
    reader.readAsDataURL(file);
  }
  return (
    <section className="panel">
      <div className="row">
        <h2 style={{ overflowWrap: "anywhere" }}>@{user.username}</h2>
        <Icon
          label="Close profile"
          icon={X}
          onClick={() =>
            fromApp ? navigate(-1) : navigate("/notes", { replace: true })
          }
        />
      </div>
      <div className="row tools">
        <Link to={"/u/" + user.username}>My public notes</Link>
        <button
          onClick={() =>
            api
              .post("/auth/logout")
              .then(leave)
              .catch(() => {})
          }
        >
          Log out everywhere
        </button>
      </div>
      <form onSubmit={(e) => save(e).catch(() => {})}>
        <label>
          Display name
          <input
            name="displayName"
            defaultValue={user.displayName}
            maxLength={60}
          />
        </label>
        <label>
          Email
          <input name="email" type="email" defaultValue={user.email} />
        </label>
        <label>
          Profile picture · 100 KB max
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={picture}
          />
        </label>
        {avatar && (
          <button type="button" onClick={() => V("")}>
            Remove picture
          </button>
        )}
        <label>
          Theme
          <select
            value={prefs.theme}
            onChange={(e) => U({ ...prefs, theme: e.target.value })}
          >
            {["light", "dark", "system"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Writing size · {prefs.size}px
          <input
            type="range"
            min="14"
            max="26"
            value={prefs.size}
            onChange={(e) => U({ ...prefs, size: +e.target.value })}
          />
        </label>
        Default note color
        <Swatches
          value={prefs.color}
          onChange={(color) => U({ ...prefs, color })}
        />
        <label>
          <input
            type="checkbox"
            checked={prefs.discover}
            onChange={(e) => U({ ...prefs, discover: e.target.checked })}
          />{" "}
          Show public publishing controls
        </label>
        <small>New notes always start private.</small>
        <button className="primary">Save settings</button>
      </form>
      <button onClick={() => backup().catch(() => {})}>
        Export all notes as JSON
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          api
            .patch("/auth/password", Object.fromEntries(new FormData(form)))
            .then(() => {
              form.reset();
              toast("Password changed");
            })
            .catch(() => {});
        }}
      >
        <Password name="current" label="Current password" />
        <Password label="New password" />
        <button>Change password</button>
      </form>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          confirmAction(
            "Delete account",
            "Permanently erase this account and all notes?",
            () =>
              api
                .delete("/users/account", { data })
                .then(leave)
                .catch(() => {}),
          );
        }}
      >
        <label>
          Type your username to delete your account
          <input required name="confirm" />
        </label>
        <Password name="current" label="Confirm current password" />
        <button className="danger">Delete account</button>
      </form>
    </section>
  );
}
