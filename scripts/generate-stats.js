// generates assets/stats-card.svg from live GitHub data
// run inside GitHub Actions where GITHUB_TOKEN + GH_USERNAME are available

const fs = require("fs");

const username = process.env.GH_USERNAME;
const token = process.env.GITHUB_TOKEN;

const LANG_COLORS = {
  Go: "#00ADD8",
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572A5",
  Java: "#b07219",
  C: "#555555",
  HTML: "#e34c26",
  CSS: "#563d7c",
  Shell: "#89e051",
  SCSS: "#c6538c",
};

async function gh(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `token ${token}`,
      "User-Agent": "stats-card-generator",
    },
  });
  if (!res.ok) throw new Error(`GitHub API ${path} failed: ${res.status}`);
  return res.json();
}

async function main() {
  const user = await gh(`/users/${username}`);

  let repos = [];
  let page = 1;
  while (true) {
    const batch = await gh(`/users/${username}/repos?per_page=100&page=${page}&type=owner`);
    repos = repos.concat(batch);
    if (batch.length < 100) break;
    page++;
  }

  const owned = repos.filter((r) => !r.fork);
  const totalStars = owned.reduce((s, r) => s + (r.stargazers_count || 0), 0);

  const langCount = {};
  for (const r of owned) {
    if (r.language) langCount[r.language] = (langCount[r.language] || 0) + 1;
  }
  const topLangs = Object.entries(langCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const totalLangRepos = topLangs.reduce((s, [, c]) => s + c, 0) || 1;

  const barWidth = 500;
  let cursor = 0;
  const segments = topLangs.map(([lang, count]) => {
    const w = (count / totalLangRepos) * barWidth;
    const seg = { lang, w, x: cursor, color: LANG_COLORS[lang] || "#64748b", pct: Math.round((count / totalLangRepos) * 100) };
    cursor += w;
    return seg;
  });

  const legendItems = segments
    .map(
      (s, i) => `
    <g transform="translate(${20 + i * 165}, 158)">
      <rect width="11" height="11" rx="3" fill="${s.color}"/>
      <text x="18" y="10" fill="#94a3b8" font-size="12">${s.lang} · ${s.pct}%</text>
    </g>`
    )
    .join("");

  const barSegments = segments
    .map((s) => `<rect x="${190 + s.x}" y="118" width="${Math.max(s.w, 1)}" height="10" fill="${s.color}"/>`)
    .join("");

  const stat = (x, label, value, color) => `
    <g transform="translate(${x},0)">
      <text x="0" y="66" fill="${color}" font-size="34" font-weight="700">${value}</text>
      <text x="0" y="88" fill="#64748b" font-size="12" letter-spacing="0.5">${label}</text>
    </g>`;

  const svg = `<svg viewBox="0 0 900 190" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" font-family="'Fira Code','Cascadia Code',monospace">
  <defs>
    <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
      <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#1e2a44" stroke-width="1"/>
    </pattern>
    <clipPath id="round"><rect width="900" height="190" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#round)">
    <rect width="900" height="190" fill="#0b1220"/>
    <rect width="900" height="190" fill="url(#grid)" opacity="0.5"/>
    <text x="20" y="34" fill="#38bdf8" font-size="14" letter-spacing="1">$ gh stats --user ${username}</text>
    <line x1="0" y1="46" x2="900" y2="46" stroke="#1e2a44"/>
    ${stat(20, "PUBLIC REPOS", user.public_repos, "#38bdf8")}
    ${stat(190, "TOTAL STARS", totalStars, "#a78bfa")}
    ${stat(360, "FOLLOWERS", user.followers, "#34d399")}
    <text x="190" y="100" fill="#64748b" font-size="12" letter-spacing="0.5">TOP LANGUAGES</text>
    <rect x="190" y="118" width="${barWidth}" height="10" rx="5" fill="#1e2a44"/>
    ${barSegments}
    ${legendItems}
  </g>
</svg>`;

  fs.mkdirSync("assets", { recursive: true });
  fs.writeFileSync("assets/stats-card.svg", svg);
  console.log("wrote assets/stats-card.svg");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
