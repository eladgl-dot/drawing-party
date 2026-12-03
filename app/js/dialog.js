// In-app yes/no question in place of Chrome's confirm() (owner round 7): big buttons, Hebrew RTL, app look.
// ask(text, { yes, no, icon }) → Promise<boolean>. Only one is open at a time; a new one answers the old with "no".
let open = null;

export function ask(text, { yes = "כן", no = "ביטול", icon = "" } = {}) {
  if (window.__dpAutoYes) return Promise.resolve(true);   // tests only
  if (open) open(false);
  return new Promise((resolve) => {
    const ui = Object.assign(document.createElement("div"), { className: "hsheet askUi", dir: "rtl" });
    ui.innerHTML = `<div class="hbox" role="dialog" aria-modal="true"><div class="askIcon"></div><h3></h3>
      <div class="hbtns"><button class="go" data-a="1"></button><button class="b2" data-a="0"></button></div></div>`;
    ui.querySelector("h3").textContent = text;
    ui.querySelector(".askIcon").textContent = icon;
    ui.querySelector(".askIcon").hidden = !icon;
    ui.querySelector("[data-a='1']").textContent = yes;
    ui.querySelector("[data-a='0']").textContent = no;
    const done = (v) => { if (open !== done) return; open = null; ui.remove(); removeEventListener("keydown", key); resolve(v); };
    const key = (e) => { if (e.key === "Escape") done(false); };
    ui.addEventListener("click", (e) => {
      const b = e.target.closest("[data-a]");
      if (b) done(b.dataset.a === "1");
      else if (e.target === ui) done(false);       // tap outside the box = no
    });
    addEventListener("keydown", key);
    open = done;
    document.body.append(ui);
    ui.querySelector("[data-a='0']").focus();      // a stray Enter must not confirm a destructive question
  });
}
export const asking = () => !!open;
/** The screen moved on (turn ended, game over, exit): an open question no longer applies – answer it "no". */
export function closeAsk() { if (open) open(false); }
