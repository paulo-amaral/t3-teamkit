// Optional names, because "ask Otter" is easier to remember than "ask Backend".
export const THEMES = {
  roles: { label: "Keep the role names", hint: "Product, Backend, QA" },
  animals: { label: "Animals", hint: "Otter, Falcon, Owl", names: [["Lynx", "🐆"], ["Falcon", "🦅"], ["Otter", "🦦"], ["Toucan", "🦜"], ["Fox", "🦊"], ["Bear", "🐻"], ["Quokka", "🐾"], ["Dolphin", "🐬"], ["Gecko", "🦎"], ["Panda", "🐼"], ["Owl", "🦉"], ["Badger", "🦡"], ["Rhino", "🦏"], ["Koala", "🐨"]] },
  space: { label: "Space", hint: "Atlas, Nova, Orion", names: [["Atlas", "🪐"], ["Nova", "🌟"], ["Orion", "🔭"], ["Luna", "🌙"], ["Comet", "🌠"], ["Vega", "✨"], ["Apollo", "🚀"], ["Titan", "🛸"], ["Pulsar", "💫"], ["Rover", "🤖"], ["Sentinel", "🔐"], ["Aegis", "🧿"], ["Gaia", "🌍"], ["Echo", "📡"]] },
};
export function applyTheme(team, id) {
  const names = THEMES[id]?.names;
  if (!names) return team;
  let i = 0;
  for (const g of team.groups) for (const a of g.agents) {
    const [name, emoji] = names[i % names.length];
    const round = Math.floor(i++ / names.length);
    a.role = a.role ?? a.name;
    a.name = round ? `${name} ${round + 1}` : name;
    if (!a.lead) a.emoji = emoji;
  }
  return team;
}
