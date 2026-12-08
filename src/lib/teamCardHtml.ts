/**
 * Разметка Team Card Wrapped -- буквально та же вёрстка, что в эталонном
 * артефакте (project/TeamCard.dc.html), с подставленными данными команды.
 *
 * Рендерится настоящим Chromium (`htmlCardRender.ts`), а не Satori, поэтому
 * CSS grid, clip-path и шрифт Manrope со всеми начертаниями работают как есть
 * -- без переписывания на flexbox-приближение.
 */

export interface MiniTeamData {
  teamNumber: number;
  name: string | null;
  avatar: string | null;
}

export interface RankColData {
  label: string;
  total: number | null;
  rank: number | null;
}

export interface MatchLineData {
  label: string;
  score: number | null;
  partner: MiniTeamData | null;
  opponents: MiniTeamData[];
  opponentScore: number | null;
}

export interface TeamCardData {
  teamNumber: number;
  teamName: string;
  avatar: string | null;
  flagSvg: string | null;
  region: string | null;
  eventName: string;
  eventDate: string | null;
  eventLocation: string | null;
  seasonLogo: string;
  asOf: string;

  bestOprHere: boolean;
  npOpr: number | null;
  world: RankColData;
  country: RankColData;
  region2: RankColData;
  autoOpr: number | null;
  teleOpr: number | null;
  worldAutoTeleRank: [number | null, number | null];
  countryAutoTeleRank: [number | null, number | null];
  regionAutoTeleRank: [number | null, number | null];
  bestMatchScore: number | null;
  bestMatchRawTotal: number | null;
  bestMatchAtThisEvent: boolean;
  bestMatchPartner: MiniTeamData | null;

  quals: { outcome: 'win' | 'loss' | 'tie' | 'unplayed' }[] | null;
  qualRecord: string | null;
  qualWinPct: number | null;
  rpRank: string | null;
  avgRp: number | null;
  avgQualTotal: number | null;
  oprRank: string | null;
  qualNpOpr: number | null;
  qualAuOpr: number | null;
  qualTeOpr: number | null;
  schedule: { word: string; bg: string; ink: string } | null;
  bestQual: MatchLineData | null;

  playoffs: { outcome: 'win' | 'loss' | 'tie' | 'unplayed' }[] | null;
  playoffRecord: string | null;
  allianceSeat: string | null;
  avgPlayoffPts: number | null;
  playoffMultiplier: number | null;
  playoffPartner: MiniTeamData | null;
  bestPlayoff: MatchLineData | null;
  faAward: boolean;
  inspireAward: { season: number; place: string } | null;
}

const esc = (value: string | number | null | undefined): string =>
  String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const n = (value: number | null, digits = 0): string =>
  value === null || !Number.isFinite(value) ? '--' : value.toFixed(digits);

const compact = (value: number | null): string => {
  if (value === null) return '--';
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(value);
};

function miniTeam(team: MiniTeamData, size = 28): string {
  const avatar = team.avatar
    ? `<img src="${esc(team.avatar)}" class="logo" style="width:${size}px; height:${size}px; border-radius:${Math.round(size / 4)}px;">`
    : `<div style="width:${size}px; height:${size}px; flex-shrink:0;"></div>`;
  return `<div style="display:flex; align-items:center; gap:10px;">
    ${avatar}
    <span style="font-size:15px; color:#ededed; font-weight:800;">${team.teamNumber}</span>
    ${team.name ? `<span style="font-size:15px; color:#a3a3a3; font-weight:500;">${esc(team.name)}</span>` : ''}
  </div>`;
}

function rankColumn(data: RankColData, icon: string, autoTele: [number | null, number | null], first: boolean): string {
  return `<div style="text-align:center; ${first ? '' : 'border-left:1px solid #242424;'} padding:0 8px;">
    <div style="display:inline-flex; align-items:center; gap:5px; font-size:15px; font-weight:800; color:#a3a3a3; white-space:nowrap;">
      ${icon}${esc(data.label)} <span style="color:#666; font-weight:500;">${compact(data.total)}</span>
    </div>
    <div style="font-size:30px; font-weight:800; color:#ededed; margin-top:10px;">${data.rank ? `#${data.rank}` : '--'}</div>
    <div style="font-size:11px; color:#555; font-weight:600; margin-top:2px;">OPR rank</div>
  </div>`;
}

function autoTeleColumn(autoTele: [number | null, number | null]): string {
  const [auto, tele] = autoTele;
  return `<div style="text-align:center;">
    <div style="font-size:15px; font-weight:700; color:#a3a3a3;">${auto ? `#${auto}` : '--'} / ${tele ? `#${tele}` : '--'}</div>
    <div style="font-size:11px; color:#555; font-weight:600; margin-top:2px;">auOPR / teOPR rank</div>
  </div>`;
}

function pillRow(outcomes: { outcome: 'win' | 'loss' | 'tie' | 'unplayed' }[]): string {
  return `<div style="display:flex; gap:7px; margin-bottom:18px;">
    ${outcomes
      .map(({ outcome }) => {
        const bg = outcome === 'win' ? '#34d399' : outcome === 'loss' ? '#ff2a1f' : '#3a3a3a';
        const ink = outcome === 'win' ? '#06281c' : outcome === 'loss' ? '#2a0a08' : '#a3a3a3';
        const label = outcome === 'win' ? 'W' : outcome === 'loss' ? 'L' : outcome === 'tie' ? 'T' : '--';
        return `<div class="pill" style="flex:1; height:30px; background:${bg}; color:${ink};">${label}</div>`;
      })
      .join('\n')}
  </div>`;
}

function matchLine(m: MatchLineData): string {
  return `<div style="display:flex; justify-content:flex-start; align-items:flex-start; flex-wrap:wrap; gap:32px;">
    <div>
      <span style="font-size:14px; color:#8a8a8a; font-weight:600;">${esc(m.label)}</span>
      <div style="margin-top:6px;"><span style="font-size:30px; font-weight:800; color:#ff2a1f;">${n(m.score)}</span><span style="font-size:14px; color:#8a8a8a; font-weight:700;"> npPts</span></div>
    </div>
    ${
      m.partner
        ? `<div>
      <span style="font-size:13px; color:#666; font-weight:600;">with</span>
      <div style="margin-top:6px;">${miniTeam(m.partner)}</div>
    </div>`
        : ''
    }
    ${
      m.opponents.length > 0
        ? `<div style="font-size:14px; color:#ff2a1f; font-weight:700; white-space:nowrap;">vs</div>
    <div>
      <div style="font-size:14px; color:#ff2a1f; font-weight:700; margin-bottom:6px;">Total ${n(m.opponentScore)}</div>
      ${m.opponents.map((o, i) => `<div style="${i > 0 ? 'margin-top:6px;' : ''}">${miniTeam(o)}</div>`).join('\n')}
    </div>`
        : ''
    }
  </div>`;
}

export function buildTeamCardHtml(d: TeamCardData): string {
  const flagIcon = d.flagSvg ? `${d.flagSvg} ` : '';
  const winPct = d.qualWinPct !== null ? `${Math.round(d.qualWinPct * 100)}% win` : null;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap');
  * { box-sizing: border-box; }
  html, body { margin: 0; font-family: 'Manrope', system-ui, sans-serif; background: #0d0d0d; line-height: 1.3; }
  .card { background: #171717; border: 1px solid #2c2c2c; border-radius: 16px; }
  .label { font-size:13px; color:#8a8a8a; text-transform:uppercase; letter-spacing:0.02em; font-weight:700; }
  .logo { border-radius: 10px; object-fit: cover; flex-shrink: 0; display: block; }
  .pill { border-radius: 7px; text-align:center; display:flex; align-items:center; justify-content:center; font-size:13px; font-weight:800; }
  .hdiv { height:1px; background:#242424; }
  .ribbon { width:58px; flex-shrink:0; padding:7px 4px 12px; clip-path: polygon(0 0,100% 0,100% 78%,50% 100%,0 78%); color:#fff; text-align:center; background:linear-gradient(180deg,#f2a93c,#dd7e18); }
  .ribbon .yr { font-size:9px; font-weight:800; letter-spacing:0.03em; opacity:0.95; }
  .ribbon .ti { font-size:9.5px; font-weight:900; letter-spacing:0.01em; margin-top:1px; }
  .ribbon .ev { font-size:7px; font-weight:700; margin-top:3px; opacity:0.9; line-height:1.15; }
</style>
</head>
<body>
<div style="width: 940px; padding: 40px 44px 32px 44px; display: flex; flex-direction: column; gap: 20px; color: #ededed;">

  <div style="display:flex; justify-content:space-between; align-items:flex-start;">
    <div style="display:flex; gap:16px; align-items:center;">
      ${d.avatar ? `<img src="${esc(d.avatar)}" class="logo" style="width:83px; height:83px;">` : `<div class="logo" style="width:83px; height:83px; background:#171717; border:1px solid #2c2c2c;"></div>`}
      <div style="display:flex; flex-direction:column; gap:4px;">
        <div style="display:flex; align-items:baseline; gap:12px;">
          <span style="font-size:28px; font-weight:800; color:#ff2a1f;">${d.teamNumber}</span>
          ${
            d.region
              ? `<span style="display:inline-flex; align-items:center; gap:6px; font-size:16px; font-weight:700; color:#b5b5b5;">${flagIcon}${esc(d.region)}</span>`
              : ''
          }
        </div>
        <div style="font-size:25px; font-weight:800; color:#ffffff;">${esc(d.teamName.toUpperCase())}</div>
        <div style="font-size:16px; color:#c4c4c4; font-weight:700;">${esc(d.eventName)}</div>
        <div style="font-size:14px; color:#b5b5b5; font-weight:600; display:flex; gap:12px;">
          ${d.eventDate ? `<span>${esc(d.eventDate)}</span>` : ''}${d.eventLocation ? `<span>${esc(d.eventLocation)}</span>` : ''}
        </div>
      </div>
    </div>
    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:10px;">
      <span style="font-size:18px; font-weight:800; letter-spacing:-0.01em; color:#ededed;">FTCANALYTICS</span>
      <img src="${esc(d.seasonLogo)}" style="height:62px; width:auto; display:block;">
    </div>
  </div>

  <div class="card" style="padding:22px;">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
      <span class="label">Season Best OPR/Match &nbsp;<span style="color:#666; font-weight:500; text-transform:none;">so far</span></span>
      <span style="font-size:13px; color:#666; font-weight:600;">as of ${esc(d.asOf)}</span>
    </div>
    ${d.bestOprHere ? `<div style="margin-bottom:8px;"><span style="font-size:13px; color:#8a8a8a; font-weight:600;">Best OPR happened at this event</span></div>` : ''}
    <div style="display:grid; grid-template-columns: 1.2fr 1fr 1fr 1fr; gap:0; align-items:start;">
      <div style="padding-right:18px;">
        <div><span style="font-size:50px; font-weight:800; color:#ff2a1f;">${n(d.npOpr)}</span><span style="font-size:16px; color:#8a8a8a; font-weight:700;"> npOPR</span></div>
      </div>
      ${rankColumn(d.world, `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8a8a8a" stroke-width="1.6" style="flex-shrink:0; vertical-align:middle;"><circle cx="12" cy="12" r="9"></circle><ellipse cx="12" cy="12" rx="4" ry="9"></ellipse><line x1="3" y1="12" x2="21" y2="12"></line></svg>`, d.worldAutoTeleRank, true)}
      ${rankColumn(d.country, flagIcon, d.countryAutoTeleRank, false)}
      ${rankColumn(d.region2, '', d.regionAutoTeleRank, false)}
    </div>
    <div class="hdiv" style="margin:16px 0;"></div>
    <div style="display:grid; grid-template-columns: 1.2fr 1fr 1fr 1fr;">
      <div style="display:flex; gap:16px;">
        <span style="font-size:15px; font-weight:700; color:#ededed;"><b style="font-size:22px; color:#ff2a1f;">${n(d.autoOpr)}</b> auOPR</span>
        <span style="font-size:15px; font-weight:700; color:#ededed;"><b style="font-size:22px; color:#ff2a1f;">${n(d.teleOpr)}</b> teOPR</span>
      </div>
      ${autoTeleColumn(d.worldAutoTeleRank)}
      ${autoTeleColumn(d.countryAutoTeleRank)}
      ${autoTeleColumn(d.regionAutoTeleRank)}
    </div>
    ${
      d.bestMatchScore !== null
        ? `<div class="hdiv" style="margin:16px 0;"></div>
    <div style="display:flex; align-items:baseline; gap:14px; flex-wrap:wrap;">
      <span style="font-size:25px; font-weight:800; color:#ff2a1f;">${n(d.bestMatchScore)}</span>
      <span style="font-size:14px; color:#8a8a8a; font-weight:700;">${d.bestMatchRawTotal !== null && d.bestMatchRawTotal !== d.bestMatchScore ? 'npPts' : 'highest match'}</span>
      ${d.bestMatchRawTotal !== null && d.bestMatchRawTotal !== d.bestMatchScore ? `<span style="font-size:14px; color:#8a8a8a; font-weight:600;">${d.bestMatchRawTotal} Total</span>` : ''}
      <span style="font-size:13px; color:#666;">${d.bestMatchAtThisEvent ? 'Best Match happened at this event, with' : 'this season, with'}</span>
      ${d.bestMatchPartner ? miniTeam(d.bestMatchPartner, 24) : ''}
    </div>`
        : ''
    }
  </div>

  ${
    d.quals && d.qualRecord
      ? `<div class="card" style="padding:22px;">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
      <span class="label">Qualification</span>
      <span style="font-size:17px; font-weight:800; color:#ededed;">${esc(d.qualRecord)} ${winPct ? `<span style="color:#8a8a8a; font-weight:600;">| ${esc(winPct)}</span>` : ''}</span>
    </div>
    ${pillRow(d.quals)}
    <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px;">
      <div>
        <span class="label">RP Rank</span>
        <div style="font-size:30px; font-weight:800; color:#ff2a1f; margin-top:6px;">${esc(d.rpRank)}</div>
        ${d.avgRp !== null ? `<div style="font-size:13px; color:#8a8a8a; font-weight:600; margin-top:4px;">avg RP <b style="color:#ededed;">${n(d.avgRp, 2)}</b></div>` : ''}
        ${d.avgQualTotal !== null ? `<div style="font-size:13px; color:#8a8a8a; font-weight:600;">avg total <b style="color:#ededed;">${n(d.avgQualTotal)}</b></div>` : ''}
      </div>
      <div>
        <span class="label">OPR Rank</span>
        <div style="font-size:30px; font-weight:800; color:#ff2a1f; margin-top:6px;">${esc(d.oprRank)}</div>
      </div>
      <div style="text-align:right; margin-top:6px;">
        <div style="font-size:14px; font-weight:700; color:#a3a3a3;">npOPR <b style="color:#ededed;">${n(d.qualNpOpr)}</b></div>
        <div style="font-size:14px; font-weight:700; color:#a3a3a3;">auOPR <b style="color:#ededed;">${n(d.qualAuOpr)}</b></div>
        <div style="font-size:14px; font-weight:700; color:#a3a3a3;">teOPR <b style="color:#ededed;">${n(d.qualTeOpr)}</b></div>
      </div>
      ${
        d.schedule
          ? `<div style="text-align:center;">
        <span class="label">Schedule</span>
        <div class="pill" style="margin-top:8px; background:${d.schedule.bg}; color:${d.schedule.ink}; padding:7px 16px; display:inline-flex;">${esc(d.schedule.word)}</div>
      </div>`
          : ''
      }
    </div>
    ${
      d.bestQual
        ? `<div class="hdiv" style="margin:16px 0;"></div>
    ${matchLine(d.bestQual)}`
        : ''
    }
  </div>`
      : ''
  }

  ${
    d.playoffs && d.playoffRecord
      ? `<div class="card" style="padding: 22px">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:10px;">
      <span class="label">Playoffs</span>
      <span style="font-size:15px; font-weight:700; color:#ededed;">${d.allianceSeat ? `${esc(d.allianceSeat)} &nbsp;|&nbsp; ` : ''}${esc(d.playoffRecord)}</span>
    </div>
    ${
      d.playoffPartner || d.avgPlayoffPts !== null || d.playoffMultiplier !== null
        ? `<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:14px;">
      <div>${d.playoffPartner ? miniTeam(d.playoffPartner, 32) : ''}</div>
      <div style="display:flex; gap:32px;">
        ${
          d.avgPlayoffPts !== null
            ? `<div style="text-align:right;">
          <span class="label">Avg total pts</span>
          <div style="font-size:30px; font-weight:800; color:#ededed;">${n(d.avgPlayoffPts)}</div>
        </div>`
            : ''
        }
        ${
          d.playoffMultiplier !== null
            ? `<div style="text-align:right;">
          <span class="label">Playoff multiplier</span>
          <div style="font-size:30px; font-weight:800; color:#ededed;">${n(d.playoffMultiplier, 2)}</div>
        </div>`
            : ''
        }
      </div>
    </div>`
        : ''
    }
    ${pillRow(d.playoffs)}
    ${
      d.bestPlayoff || d.faAward || d.inspireAward
        ? `<div class="hdiv" style="margin:16px 0;"></div>
    <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:14px;">
      <div>${d.bestPlayoff ? matchLine(d.bestPlayoff) : ''}</div>
      ${
        d.faAward || d.inspireAward
          ? `<div style="display:flex; flex-direction:column; align-items:flex-end; gap:8px;">
        <span class="label">Awards</span>
        <div style="display:flex; align-items:center; gap:14px;">
          ${d.faAward ? `<span class="pill" style="background:#2c2c2c; color:#a3a3a3; padding:6px 14px; display:inline-flex; line-height:1; align-items:center;">FA</span>` : ''}
          ${
            d.inspireAward
              ? `<div class="ribbon" style="height:70px; display:flex; flex-direction:column; justify-content:center;">
            <div class="yr">${d.inspireAward.season}</div>
            <div class="ti">INSPIRE</div>
            <div class="ev">${esc(d.inspireAward.place)}</div>
          </div>`
              : ''
          }
        </div>
      </div>`
          : ''
      }
    </div>`
        : ''
    }
  </div>`
      : ''
  }

  <div style="display:flex; justify-content:center; padding-top:8px;">
    <span style="font-size:14px; color:#8a8a8a; font-weight:700;">SEE STATS &amp; ADVANCED WRAPPED AT FTCANALYTICS.KZ</span>
  </div>

</div>
</body>
</html>`;
}
