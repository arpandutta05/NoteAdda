import React, { useEffect, useState } from "react";
import {
  NavLink,
  Link,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import {
  NotebookPen,
  Moon,
  Sun,
  ArrowRight,
  LockKeyhole,
  Tags,
  Share2,
  Check,
  Pin,
  Feather,
} from "lucide-react";
import { deviceOnly, api, Icon, Modal } from "./ui";
import { Auth, Settings } from "./Account";
import { SnapshotReader } from "./components/ShareNote";
import NoteList, { Reader } from "./components/NoteList";
import { deviceUser } from "./device";
import Transfer from "./Transfer";
function Credit() {
  return (
    <span>
      Built by <a href="https://arpandutta.vercel.app">Arpan Dutta</a> ·{" "}
      <a href="https://github.com/arpandutta05">GitHub</a>
    </span>
  );
}
function Home({ user }) {
  return (
    <>
      <section className="hero">
        <div>
          <span className="eyebrow">
            <Feather size={17} /> A personal notepad
          </span>
          <h1>
            Make room
            <br />
            for <i>ideas.</i>
          </h1>
          <p>
            Write, organize, and share your notes in one quiet space. Private
            until you choose to share.
          </p>
          <div className="tools">
            <Link className="primary" to={user ? "/notes" : "/device"}>
              {user ? "Open workspace" : "Write without login"}{" "}
              <ArrowRight size={19} />
            </Link>
            {deviceOnly ? (
              <Link to="/about">About NoteAdda</Link>
            ) : (
              <Link to="/transfer">Send text or files</Link>
            )}
          </div>
        </div>
        <div className="preview" aria-label="Example notes">
          <article className="travel">
            <span className="tape" />
            <div className="row">
              Travel journal <Pin size={19} />
            </div>
            <h2>Weekend in the Alps</h2>
            <img src="/alps.svg" alt="A red cabin beside an alpine lake" />
            <p>
              Take the early train and walk the lakeside trail before sunset.
            </p>
            <small># travel　 # outdoors</small>
          </article>
          <article className="packing">
            <b>Packing list</b>
            {["Camera", "Trail map", "Sketchbook"].map((x, i) => (
              <div key={x}>
                <span>{i < 2 && <Check size={14} />}</span>
                {x}
              </div>
            ))}
          </article>
          <svg
            className="spark"
            viewBox="0 0 64 64"
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
          >
            <path d="M30 42 8 31M42 29 26 6M55 26 57 8" />
          </svg>
        </div>
      </section>
      <section className="features">
        {[
          [
            LockKeyhole,
            "Private by default",
            deviceOnly
              ? "Notes stay in this browser until shared."
              : "Only you can open a new note.",
          ],
          [
            Tags,
            "Find your way back",
            "Pin ideas, add tags, and search your text.",
          ],
          [
            Share2,
            "Share on your terms",
            deviceOnly
              ? "Send a snapshot or a text copy."
              : "Send a link or publish for everyone.",
          ],
        ].map(([I, t, d]) => (
          <div key={t}>
            <I />
            <div>
              <b>{t}</b>
              <p>{d}</p>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
const pages = {
  about: [
    "About NoteAdda",
    "NoteAdda is a personal notebook for drafts, lists and public writing. Your notes start private. Explore brings together writing people choose to publish.",
  ],
  privacy: [
    "Privacy policy",
    "Device notes stay in this browser unless you share a copy. Snapshot links contain the note and cannot be revoked. Transfer shows an anonymous count of open transfer tabs. Room files and text stay on the server until the host ends the room. Host access is saved in this browser profile. We store your username, optional profile information, hashed password, preferences and notes in MongoDB to provide your workspace. A session cookie signs you in. This browser stores theme choices. Public notes display your username. Anyone with an unlisted link can read that note and see your username. Change visibility to revoke access. Trash is retained until permanently deleted. Deleting your account removes your records from the active database. Copies made by readers may remain.",
  ],
  terms: [
    "Terms and conditions",
    "You retain ownership of your writing. Only upload content you have permission to store and share. Do not misuse accounts, distribute harmful material or interfere with the service. By sharing a note you authorize NoteAdda to display it to the selected audience. Keep independent backups of important writing.",
  ],
  unauthorized: [
    "Sign in required",
    "Sign in to access your private workspace.",
  ],
};
export default function App() {
  const [user, set] = useState(),
    [msg, say] = useState(""),
    [ask, show] = useState(),
    [theme, change] = useState(localStorage.theme || "system");
  const path = useLocation().pathname;
  useEffect(() => {
    const expired = () => set(null),
      tell = (e) => say(e.detail),
      confirm = (e) => show(e.detail);
    window.addEventListener("expired", expired);
    window.addEventListener("toast", tell);
    window.addEventListener("confirmAction", confirm);
    if (deviceOnly) set(null);
    else
      api
        .get("/auth/me")
        .then(set)
        .catch(() => set(null));
    return () => {
      window.removeEventListener("expired", expired);
      window.removeEventListener("toast", tell);
      window.removeEventListener("confirmAction", confirm);
    };
  }, []);
  useEffect(() => {
    const t = setTimeout(() => say(""), 3500);
    return () => clearTimeout(t);
  }, [msg]);
  useEffect(() => {
    if (user) change(user.preferences.theme);
  }, [user]);
  useEffect(() => {
    localStorage.theme = theme;
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () => {
    const next =
      theme === "dark" ||
      (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches)
        ? "light"
        : "dark";
    change(next);
    if (user)
      api
        .patch("/users/preferences", { theme: next })
        .then(set)
        .catch(() => {});
  };
  const guard = (el) =>
    user === undefined ? (
      <div className="loading" />
    ) : user ? (
      el
    ) : (
      <Navigate to="/unauthorized" replace />
    );
  return (
    <>
      <header>
        <nav aria-label="Main">
          <Link className="brand" to="/">
            <NotebookPen />
            NoteAdda
          </Link>
          <div className="navPill">
            <NavLink to="/device">Device</NavLink>
            {!deviceOnly && (
              <>
                <NavLink to="/transfer">Transfer</NavLink>
                <NavLink className="wide" to="/explore">
                  Explore
                </NavLink>
              </>
            )}
            <NavLink className={deviceOnly ? "" : "wide"} to="/about">
              About
            </NavLink>
          </div>
          <div className="accountLinks">
            <Icon
              label="Toggle theme"
              icon={theme === "dark" ? Sun : Moon}
              onClick={toggle}
            />
            {deviceOnly ? null : user ? (
              <>
                <Link to="/notes">Notes</Link>
                <Link to="/settings" className="avatar" title="Settings">
                  {user.avatar ? (
                    <img src={user.avatar} alt="Settings" />
                  ) : (
                    user.username[0]
                  )}
                </Link>
              </>
            ) : (
              <>
                <Link to="/login">Log in</Link>
                <Link className="primary" to="/register">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>
      <main key={path}>
        <Routes>
          <Route path="/" element={<Home user={user} />} />
          {!deviceOnly && (
            <>
              {["login", "register"].map((x) => (
                <Route
                  key={x}
                  path={"/" + x}
                  element={
                    user ? (
                      <Navigate to="/notes" replace />
                    ) : (
                      <Auth register={x === "register"} set={set} />
                    )
                  }
                />
              ))}
              <Route path="/notes" element={guard(<NoteList user={user} />)} />
              <Route
                path="/settings"
                element={guard(<Settings user={user} set={set} />)}
              />

              <Route path="/transfer" element={<Transfer />} />
              <Route path="/explore" element={<NoteList />} />
              <Route path="/u/:username" element={<NoteList />} />

              <Route path="/s/:id" element={<Reader />} />
            </>
          )}
          <Route path="/shared" element={<SnapshotReader />} />
          <Route path="/device" element={<NoteList user={deviceUser} />} />
          {Object.entries(pages).map(([k, [t, d]]) => (
            <Route
              key={k}
              path={"/" + k}
              element={
                <section className="panel">
                  <h2>{t}</h2>
                  <p>
                    {deviceOnly && k === "privacy"
                      ? "Notes are stored in this browser profile. Anyone using the profile can read them. Clearing site data removes them. A snapshot link contains a copy that anyone with the link can read and forward. It cannot be revoked."
                      : deviceOnly && k === "about"
                        ? "Write and organize sticky notes in this browser. Share a read-only snapshot or send a copy as text. Accounts and transfer rooms require a connected server."
                        : d}
                  </p>
                  {k === "unauthorized" && !deviceOnly ? (
                    <Link to="/login">Log in</Link>
                  ) : (
                    <Credit />
                  )}
                </section>
              }
            />
          ))}
          <Route
            path="*"
            element={
              <section className="panel">
                <h2>404 · Page missing</h2>
                <Link to="/">Back home</Link>
              </section>
            }
          />
        </Routes>
      </main>
      <footer>
        <Credit />
        {!deviceOnly && <Link to="/explore">Explore</Link>}
        <Link to="/about">About</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
      </footer>
      {ask && (
        <Modal label={ask.label} close={() => show(null)}>
          <p>{ask.message}</p>
          <div className="tools">
            <button onClick={() => show(null)}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                show(null);
                ask.run();
              }}
            >
              {ask.label}
            </button>
          </div>
        </Modal>
      )}
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </>
  );
}
