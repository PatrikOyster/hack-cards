// The character screen: pick race, gender and role; shows a portrait and the starting kit.
import { RACES, ROLES, ALIGNS } from "./data.js";
import { Game } from "./game.js";
import { heroPortrait, itemIcon } from "./view.js";

const $ = (id) => document.getElementById(id);
const GENDERS = [{ id: "m", name: "Male" }, { id: "f", name: "Female" }];
const ALIGN_OPTS = ALIGNS.map((a) => ({ id: a, name: a[0].toUpperCase() + a.slice(1) }));

export function setupCreator(game, onChange) {
  let char = { ...game.char };
  const buttons = {};
  const opts = (key, list) => {
    buttons[key] = list.map((o) => {
      const b = document.createElement("button");
      b.textContent = o.name; b.dataset.id = o.id;
      b.addEventListener("click", () => { char = { ...char, [key]: o.id }; apply(); });
      return b;
    });
    $("cc-" + key).replaceChildren(...buttons[key]);
  };
  opts("race", RACES); opts("gender", GENDERS); opts("role", ROLES); opts("align", ALIGN_OPTS);
  $("cc-random").addEventListener("click", () => { char = Game.randomChar(); apply(); });

  function apply() { onChange(char); render(); }

  function render() {
    for (const [key, list] of Object.entries(buttons)) for (const b of list) b.classList.toggle("on", b.dataset.id === char[key]);
    for (const b of buttons.role) { const r = ROLES.find((x) => x.id === b.dataset.id); b.textContent = char.gender === "f" && r.fem ? r.fem : r.name; }
    const race = RACES.find((r) => r.id === char.race), role = ROLES.find((r) => r.id === char.role);
    // NetHack: only the alignments both race and role allow
    const okAlign = Game.alignsFor(char);
    for (const b of buttons.align) { b.disabled = !okAlign.includes(b.dataset.id); b.classList.toggle("on", b.dataset.id === game.char.align); }
    $("cc-img").src = heroPortrait(game);
    $("cc-title").textContent = game.title();
    $("cc-stats").innerHTML = `<span><b>${game.p.maxhp}</b>HP</span><span><b>${game.ac()}</b>AC</span>` + (game.p.gold ? `<span><b>${game.p.gold}</b>gold</span>` : "");
    const kit = game.inv.map((it) => `<span class="${it.worn ? "worn" : ""}"><img src="${itemIcon(it.def, game.looks)}" alt="">${game.itemName(it).replace(/\buncursed /, "")}</span>`).join("");
    $("cc-info").innerHTML =
      `<div><b>${race.name}:</b> ${race.desc} <span class="perk">${race.perk}.</span></div>` +
      `<div><b>${char.gender === "f" && role.fem ? role.fem : role.name}:</b> ${role.desc} <span class="perk">${role.perk}.</span></div>` +
      `<div><b>${game.char.align[0].toUpperCase() + game.char.align.slice(1)}:</b> you serve ${game.godName()}. <span class="perk">Pray and offer at altars of your own alignment.</span></div>` +
      `<div class="kit">${kit}</div>`;
  }

  render();
  return { render };
}
