// ---------- Bespoke Dashboard Renderers for the curated themes ----------
// Canonical Vision (liquidMidnight) keeps renderLiquidHome untouched in 22b-liquid-home.js.
// Each Refero theme renders its own native dashboard architecture (no shared Vision tick ruler,
// no forced Days carousel, no boilerplate Vision notice stack unless the theme's DESIGN.md calls for it).

function rfCurveSvg(parent, pts, toneCls, opts) {
  const W = 600, H = (opts && opts.h) || 210, P = 8;
  const vals = [0, ...pts.map((p) => p.total)];
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const x = (i) => P + (i / Math.max(1, vals.length - 1)) * (W - 2 * P);
  const y = (v) => P + (1 - (v - lo) / span) * (H - 2 * P);
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const host = parent.createDiv({ cls: 'rf-curve-plot' });
  const svg = svgEl(host, 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': tx('Cumulative P&L') });
  svgEl(svg, 'line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'rf-curve-zero' });
  svgEl(svg, 'path', { d: line, class: `rf-curve-line ${toneCls || ''}`, pathLength: 1 });
  if (pts.length) {
    const ends = parent.createDiv({ cls: 'rf-curve-ends' });
    ends.createSpan({ text: pts[0].day });
    ends.createSpan({ text: pts[pts.length - 1].day });
  }
}

function rfWeekBars(parent, days, cash, tone, today) {
  const most = Math.max(1, ...days.map((d) => Math.abs(d.pnl)));
  const list = parent.createDiv({ cls: 'rf-week-rows' });
  for (const d of days) {
    const row = list.createDiv({ cls: `rf-week-row${d.day === today ? ' is-today' : ''}` });
    row.createSpan({ cls: 'rf-week-day', text: new Date(`${d.day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short' }) });
    const track = row.createDiv({ cls: 'rf-week-track' });
    const fill = track.createDiv({ cls: `rf-week-fill ${tone(d.pnl)}` });
    fill.style.transform = `scaleX(${(d.trades ? Math.max(0.04, Math.abs(d.pnl) / most) : 0).toFixed(3)})`;
    row.createSpan({ cls: `rf-week-val ${tone(d.pnl)} tvj-lq-money`, text: d.trades ? cash(d.pnl) : '—' });
  }
}

function rfRecentTrades(parent, items, cash, tone, view, limit) {
  const list = parent.createDiv({ cls: 'rf-recent-rows' });
  const latest = items.slice().sort((a, b) => String(b.trade.date || '').localeCompare(String(a.trade.date || '')) || byTime(b.trade, a.trade)).slice(0, limit || 5);
  for (const item of latest) {
    const tr = item.trade, p = netPnl(tr), rr = rMultiple(tr);
    const row = list.createEl('button', { cls: 'rf-recent-row', attr: { type: 'button' } });
    const left = row.createDiv({ cls: 'rf-recent-l' });
    left.createSpan({ cls: `rf-recent-dot ${tone(p)}` });
    left.createSpan({ cls: 'rf-recent-sym', text: tr.symbol || '—' });
    left.createSpan({ cls: 'rf-recent-date', text: tr.date || '' });
    const right = row.createDiv({ cls: 'rf-recent-r' });
    if (rr !== null && Number.isFinite(rr)) right.createSpan({ cls: 'rf-recent-r-val', text: `${rr > 0 ? '+' : ''}${rr.toFixed(1)}R` });
    right.createSpan({ cls: `rf-recent-pnl ${tone(p)} tvj-lq-money`, text: cash(p) });
    if (item.file) row.addEventListener('click', () => view.app.workspace.getLeaf(false).openFile(item.file));
  }
}

function rfMountFilters(parent, view, allTrades, groups) {
  const bar = parent.createDiv({ cls: 'rf-filters' });
  view.plugin.scopeSelect(bar, allTrades, groups, view.accountScope, (v) => { view.accountScope = v; view.render(); }, { onAdd: (name) => { view.accountScope = `account:${name}`; view.render(); } });
  view.plugin.periodSelect(bar, allTrades, view.period, (v) => { view.period = v; view.render(); });
  return bar;
}

/** Zero-lag scoped scroll-reveal observer for bespoke Refero dashboards.
 *  Never writes to document.body.style; toggles .is-in on each section once as it enters the viewport. */
function rfAttachScrollReveal(shell) {
  if (!shell || typeof IntersectionObserver === 'undefined' || edReducedMotion()) return;
  const kids = [...shell.children].filter((el) => el && el.nodeType === 1);
  const vh = (typeof window !== 'undefined' && window.innerHeight) || 900;
  kids.forEach((el, idx) => {
    el.classList.add('rf-sec');
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    if (idx <= 1 || (r && r.top < vh * 1.1)) el.classList.add('is-in');
  });
  const io = new IntersectionObserver((entries) => {
    for (const ent of entries) {
      if (ent.isIntersecting) {
        ent.target.classList.add('is-in');
        io.unobserve(ent.target);
      }
    }
  }, { threshold: 0.05, rootMargin: '0px 0px -12px 0px' });
  kids.filter((el) => !el.classList.contains('is-in')).forEach((el) => io.observe(el));
}

/** Concentric Keynote activity rings (Apple Pro hero): Rules Kept, Win Rate, Clean Index. */
function rfAppleRingsSvg(parent, rulesPct, wrPct, cleanPct) {
  const wrap = parent.createDiv({ cls: 'rf-apple-rings' });
  const svg = svgEl(wrap, 'svg', { viewBox: '0 0 240 240', role: 'img', 'aria-label': `${tx('Rules kept')} ${rulesPct === null ? '—' : `${rulesPct}%`}, ${tx('Win rate')} ${wrPct}%, ${tx('Index')} ${cleanPct}` });
  const ring = (r, pct, col, track) => {
    const circ = 2 * Math.PI * r;
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    svgEl(svg, 'circle', { cx: 120, cy: 120, r, fill: 'none', stroke: track, 'stroke-width': 15 });
    svgEl(svg, 'circle', {
      cx: 120, cy: 120, r, fill: 'none', stroke: col, 'stroke-width': 15, 'stroke-linecap': 'round',
      'stroke-dasharray': circ.toFixed(1), 'stroke-dashoffset': (circ * (1 - p / 100)).toFixed(1),
      transform: 'rotate(-90 120 120)',
    });
  };
  const track = 'currentColor';
  ring(98, rulesPct, '#0071e3', track);
  ring(74, wrPct, '#30d158', track);
  ring(50, cleanPct, '#bf5af2', track);
  const known = [rulesPct, wrPct, cleanPct].filter((n) => n !== null); // the index is the average of the rings that have a figure
  const idxVal = Math.round(sum(known) / known.length);
  const t = svgEl(svg, 'text', { x: 120, y: 127, 'text-anchor': 'middle', class: 'rf-ring-num' });
  t.textContent = String(idxVal);
  return wrap;
}

/** monopo's backdrop as ONE still picture: a diagonal banded field and a real glass sphere.
 *  Drawn once into a 2D canvas (the WebGL context is released straight after). No frame loop, no
 *  timers, no pointer. Redraws only when the size or light/dark changes, or the canvas is restored. */
function monopoAttachShader(host) {
  if (!host || typeof document === 'undefined') return;
  const canvas = host.createEl('canvas', { cls: 'rf-mono-gl', attr: { 'aria-hidden': 'true' } });
  const ctx = canvas.getContext && canvas.getContext('2d'); // test doubles have no canvas
  if (!ctx) { canvas.remove(); return; }
  const vsSrc = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';
  const fsSrc = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 u_res;
    uniform float u_light;

    float hash(vec2 p){
      vec3 p3=fract(vec3(p.xyx)*0.1031);
      p3+=dot(p3,p3.yzx+33.33);
      return fract((p3.x+p3.y)*p3.z);
    }
    float ss(float a,float b,float x){ return smoothstep(a,b,x); }

    // one band, core to gap: very dark green, muted sage, thin warm amber, brown, black
    vec3 ramp(float d){
      vec3 core =vec3(0.118,0.146,0.112);
      vec3 sage =vec3(0.320,0.380,0.265);
      vec3 olive=vec3(0.490,0.455,0.300);
      vec3 amber=vec3(0.725,0.540,0.325);
      vec3 brown=vec3(0.270,0.195,0.122);
      vec3 black=vec3(0.040,0.036,0.032);
      vec3 c=mix(core,sage,ss(0.050,0.155,d));
      c=mix(c,olive,ss(0.125,0.215,d));
      c=mix(c,amber,ss(0.180,0.260,d));
      c=mix(c,brown,ss(0.255,0.365,d));
      c=mix(c,black,ss(0.300,0.440,d));
      return c;
    }

    // q is in "screen heights", y down. The bands run top-left to bottom-right.
    vec3 field(vec2 q){
      float u=dot(q,vec2(0.62,0.785));
      float v=dot(q,vec2(0.785,-0.62));
      float bend=0.002+0.066*sin((u-0.15)*6.6);
      float s=(v-bend)/1.00;
      s+=0.030*sin(q.x*3.3+q.y*1.9+0.6)+0.018*sin(q.y*5.1-q.x*2.4+1.9);
      float d=abs(fract(s+0.5)-0.5);
      vec3 c=ramp(d);
      // uneven light, so no two bands read the same
      c*=0.90+0.20*sin(q.x*2.3-q.y*1.4+2.2)*sin(q.y*2.0+q.x*0.9+0.4);
      return c;
    }

    float blob(vec2 m,vec2 at,vec2 size){ vec2 d=(m-at)/size; return exp(-dot(d,d)); }

    // What the glass shows, in ball radii from its centre (y down): large calm dark and warm areas,
    // and one broad S-shaped band. The view is bent a little toward the edge, like a lens.
    vec3 inner(vec2 m){
      float r2=dot(m,m);
      vec2 p=m*(1.04-0.12*r2*r2);
      p+=0.022*sin(p.yx*vec2(7.0,6.0)+vec2(0.8,2.4));
      vec3 c=vec3(0.052,0.046,0.034);
      c=mix(c,vec3(0.092,0.118,0.088),0.95*blob(p,vec2(-0.16,0.06),vec2(0.46,0.24)));
      c=mix(c,vec3(0.275,0.180,0.095),0.90*blob(p,vec2(-0.14,0.55),vec2(0.46,0.36)));
      c=mix(c,vec3(0.570,0.465,0.270),0.93*blob(p,vec2(-0.04,0.54),vec2(0.40,0.31)));
      c=mix(c,vec3(0.310,0.375,0.255),0.88*blob(p,vec2(0.19,0.34),vec2(0.25,0.22)));
      c=mix(c,vec3(0.030,0.028,0.022),0.90*blob(p,vec2(-0.56,0.55),vec2(0.24,0.21)));
      c=mix(c,vec3(0.300,0.205,0.110),0.80*blob(p,vec2(-0.66,0.80),vec2(0.34,0.13)));
      // the S band: amber, sage, very dark green, sage, amber
      float x=clamp(p.x,-1.2,-0.30);
      float yc=0.34-3.5*(x+0.78)*(x+0.78)+0.045*sin((x+0.78)*11.0);
      float slope=-7.0*(x+0.78)+0.5*cos((x+0.78)*11.0);
      float d=abs(p.y-yc)/sqrt(1.0+slope*slope*0.8);
      float live=1.0-ss(-0.46,-0.30,p.x);
      vec3 band=mix(vec3(0.070,0.095,0.070),vec3(0.270,0.335,0.225),ss(0.030,0.066,d));
      band=mix(band,vec3(0.610,0.470,0.285),ss(0.060,0.098,d));
      band=mix(band,vec3(0.250,0.170,0.095),ss(0.095,0.135,d));
      return mix(c,band,live*(1.0-ss(0.105,0.200,d)));
    }

    vec3 scene(vec2 px){
      float H=u_res.y;
      float unit=max(u_res.x/1.6,H*0.75);
      float R=0.737*min(H,u_res.x/1.2);
      vec2 C=vec2(0.885*u_res.x,0.08*H);
      vec2 origin=vec2(0.8*unit-0.5*u_res.x,0.5*unit-0.5*H);
      vec2 n=(px-C)/R;
      float r=length(n);
      float aa=1.4/R;
      vec3 outside=field((px+origin)/unit);
      if(r>=1.0+aa) return outside;
      vec2 m=n*min(1.0,0.9995/max(r,0.0001));
      float rm=min(r,0.9995);
      vec2 base=(C+origin)/unit;
      float k=R/unit;
      float ang=atan(m.y,m.x);
      vec3 glass=inner(m)*1.16;
      // one thin fold of the world outside, squeezed into the last tenth of the glass; a hint of colour split
      float t=ss(0.84,1.0,rm);
      vec2 dir=m/max(rm,0.0001);
      float bendBy=0.20+1.05*t*t+0.05*sin(ang*3.0+1.0)*t;
      vec3 fold=vec3(field(base-dir*k*(bendBy-0.006*t)).r,field(base-dir*k*bendBy).g,field(base-dir*k*(bendBy+0.006*t)).b);
      glass=mix(glass,fold,0.88*ss(0.845,0.925,rm));
      float low=ss(0.15,1.0,dot(m,vec2(-0.66,0.75)));
      glass*=1.0-0.45*low*ss(0.55,0.97,rm);
      glass*=1.0-0.10*ss(0.90,1.0,rm);
      glass+=vec3(0.070,0.060,0.042)*pow(rm,24.0)*(1.0-low)+vec3(0.34,0.27,0.15)*ss(0.925,0.972,rm)*(1.0-ss(0.978,1.0,rm))*ss(0.40,0.92,m.y)
        +vec3(0.11,0.14,0.095)*blob(m,vec2(-0.04,0.91),vec2(0.24,0.040));
      return mix(glass,outside,ss(1.0-aa,1.0+aa,r));
    }

    void main(){
      vec2 px=vec2(gl_FragCoord.x,u_res.y-gl_FragCoord.y);
      float R=0.737*min(u_res.y,u_res.x/1.2);
      float r=length(px-vec2(0.885*u_res.x,0.08*u_res.y))/R;
      vec3 col;
      if(r>0.72&&r<1.02){
        col=0.25*(scene(px+vec2(-0.25,-0.25))+scene(px+vec2(0.25,-0.25))
                 +scene(px+vec2(-0.25,0.25))+scene(px+vec2(0.25,0.25)));
      }else col=scene(px);
      vec2 uv=px/u_res;
      col*=1.16; // the theme shows this canvas at 78% over black
      // quiet the middle, where the figure and its labels sit
      vec2 mid=(uv-vec2(0.5,0.52))*vec2(1.7,2.5);
      col*=1.0-0.23*exp(-dot(mid,mid));
      vec2 lab=(uv-vec2(0.21,0.25))*vec2(3.0,7.0);
      col*=1.0-0.28*exp(-dot(lab,lab));
      vec2 low=(uv-vec2(0.50,0.63))*vec2(3.2,8.0);
      col*=1.0-0.28*exp(-dot(low,low));
      col*=1.0-0.14*ss(0.16,0.0,uv.y);
      col*=1.0-0.22*ss(0.80,1.0,uv.y);
      float g=hash(floor(gl_FragCoord.xy))+hash(floor(gl_FragCoord.xy)+vec2(41.7,289.3))-1.0;
      if(u_light>0.5){
        vec3 paper=vec3(0.968,0.965,0.945);
        col=mix(paper,col*0.74+0.30,0.38)+g*0.022;
      }else col+=g*0.043;
      gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
    }
  `;

  const isLight = () => !!document.body && document.body.getAttribute('data-tvj-scheme') === 'light';
  let drawn = '', raf = 0, seen = '', mo = null, ro = null;

  const cleanup = () => {
    if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
    if (ro) ro.disconnect();
    if (mo) mo.disconnect();
    canvas.removeEventListener('contextrestored', repaint);
  };
  const giveUp = () => { cleanup(); canvas.remove(); };

  const sizeKey = () => {
    const r = host.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return null;
    let k = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    k = Math.min(k, 2880 / r.width, 1800 / r.height);
    return { w: Math.max(2, Math.round(r.width * k)), h: Math.max(2, Math.round(r.height * k)) };
  };

  const render = (w, h, light) => {
    const src = document.createElement('canvas');
    src.width = w; src.height = h;
    const gl = src.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return false;
    const compile = (type, code) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, code);
      gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    };
    const vs = compile(gl.VERTEX_SHADER, vsSrc), fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    let ok = false;
    if (vs && fs) {
      const prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.useProgram(prog);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'p');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.viewport(0, 0, w, h);
        gl.uniform2f(gl.getUniformLocation(prog, 'u_res'), w, h);
        gl.uniform1f(gl.getUniformLocation(prog, 'u_light'), light ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        canvas.width = w; canvas.height = h;
        ctx.drawImage(src, 0, 0);
        ok = true;
      }
    }
    try { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch { /* ok */ }
    return ok;
  };

  const paint = () => {
    const size = sizeKey();
    if (!size) return;
    const light = isLight();
    const key = `${size.w}x${size.h}:${light}`;
    if (key === drawn) return;
    if (render(size.w, size.h, light)) drawn = key; else if (!drawn) giveUp();
  };
  function repaint() { drawn = ''; paint(); }

  // while a window is being dragged, wait for the size to hold still for a frame, then draw once
  const settle = () => {
    raf = 0;
    const s = sizeKey(), now = s ? `${s.w}x${s.h}` : '';
    if (now !== seen) { seen = now; raf = window.requestAnimationFrame(settle); return; }
    paint();
  };
  const onSize = () => {
    if (drawn && !canvas.isConnected) { cleanup(); return; }
    if (!drawn) paint();
    else if (!raf) raf = window.requestAnimationFrame(settle);
  };

  canvas.addEventListener('contextrestored', repaint);
  if (typeof MutationObserver !== 'undefined' && document.body) {
    mo = new MutationObserver(() => {
      if (drawn && !canvas.isConnected) cleanup(); else paint();
    });
    mo.observe(document.body, { attributes: true, attributeFilter: ['data-tvj-scheme'] });
  }
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(onSize); ro.observe(host); }
  else paint();
}

function renderReferoHome(themeId, view, root, allItems, groups) {
  if (themeId === TL_THEME) return renderTrueLabHome(view, root, allItems, groups);
  const allTrades = allItems.map((x) => x.trade);
  const picked = new Set(filterScope(filterPeriod(allTrades, view.period), view.accountScope, groups));
  const items = allItems.filter((x) => picked.has(x.trade));
  const trades = items.map((x) => x.trade);
  if (!allItems.length || !trades.length) return false; // fall back to canonical empty state

  const today = isoDay(new Date());
  const cash = (n) => money(n);
  const tone = (n) => (n !== 0 && Math.abs(n) <= MONEY_FX.breakEven ? 'is-even' : n > 0 ? 'is-up' : n < 0 ? 'is-down' : '');
  const s = computeStats(trades);
  const winR = avgWinR(trades);
  const ratio = s.avgLoss ? s.avgWin / -s.avgLoss : null;
  const pts = cumulativeByDay(trades);
  const days = weekPnl(trades, today);
  const wsum = toCent(sum(days.map((d) => d.pnl)));
  const spokes = homeScore(trades);
  const overall = Math.round(spokes.reduce((a, [, v]) => a + v, 0) / spokes.length);
  const since = new Date(); since.setDate(since.getDate() - 6);
  const weekTrades = trades.filter((t) => t.date >= isoDay(since));
  const week = sumPnl(weekTrades);
  const { wins: weekW, losses: weekL } = computeStats(weekTrades);
  const waiting = view.plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
  const ms = payoutMilestones((view.plugin.settings && view.plugin.settings.payouts) || []);
  const stSettings = (view.plugin && view.plugin.settings) || {};
  const cleanList = typeof tradeCleanScore === 'function' ? trades.map(tradeCleanScore).filter((n) => n !== null) : [];
  const cleanAvg = cleanList.length ? Math.round(cleanList.reduce((a, b) => a + b, 0) / cleanList.length) : overall;
  const rkObj = typeof rulesKeptStats === 'function' ? rulesKeptStats(trades) : null;
  const rulesPct = rkObj ? rkObj.pct : null, rulesText = rulesPct === null ? '—' : `${rulesPct}%`; // no rule ticked yet: no figure
  const ses = sessionNow(view.plugin); // the phase, the mistakes and the plan are the session's; the calendar figures keep `today`
  const pInfo = ses.win;
  const phaseLabel = pInfo ? (pInfo.phase === 'live' ? 'LIVE' : pInfo.phase === 'prepare' ? tx('Prepare') : tx('Ended')) : 'ETH';
  const mTally = typeof mistakeTally === 'function' ? mistakeTally(stSettings, ses.day) : null;
  const mCount = mTally && Number.isFinite(mTally.total) ? mTally.total : 0;
  const mCap = Number(stSettings.mistakeLimit) || 2;
  let ddSummary = s.maxDrawdown ? cash(-s.maxDrawdown) : '—';
  // the live account in this scope that is closest to its limit, its name in the tooltip
  const inScope = filterScope(view.plugin.allAccounts(allTrades).map((account) => ({ account })), view.accountScope, groups).map((x) => x.account);
  const tightest = drawdownBoard(inScope, allTrades, stSettings.accountInfo || {}, stSettings.payouts || [], today).rows[0] || null;
  if (tightest) ddSummary = `${cash(Math.round(tightest.room))} ${tx('DD left')}`;
  const ddTip = tightest ? { title: tightest.name } : {};

  const openNew = () => new NewTradeModal(view.app, view.plugin).open();
  const openPlan = () => new DayReviewModal(view.app, view.plugin, ses.day, view.plugin.todayScope(), 'plan').open();
  const openReview = () => new PendingTradeSuggest(view.app, view.plugin).open();
  const openJournal = () => view.plugin.openView(JOURNAL_VIEW_TYPE);
  const openAnalytics = () => view.plugin.openDashboardTab('analytics');
  const finish = () => { rfAttachScrollReveal(shell); return true; };

  const rrStr = winR !== null ? `${winR.toFixed(2)}R` : '—';
  const wrStr = `${Math.round(s.winRate)}%`;
  const wlStr = ratio === null ? '—' : `${ratio.toFixed(2)}×`;

  const shell = root.createDiv({ cls: `rf-home rf-home--${themeId}` });

  // ==================== 2. MONOPO (monopo.vn — Full-Bleed Living Void, Zero Vision Template) ====================
  if (themeId === 'liquidMonopo') {
    // Helpers for exact monopo.vn masked reveal + slot-roll italic hover
    const monoMask = (parent, cls, text, delayMs) => {
      const m = parent.createDiv({ cls: 'rf-mono-mask' });
      return m.createDiv({ cls: `${cls} rf-mono-reveal`, text, attr: { style: `--md:${delayMs}ms` } });
    };
    const monoRollBtn = (parent, cls, label, onClick) => {
      const b = parent.createEl('button', { cls: `${cls} rf-mono-roll`, attr: { type: 'button' } });
      const trk = b.createSpan({ cls: 'rf-mono-roll-track' });
      trk.createSpan({ cls: 'rf-mono-roll-a', text: label });
      trk.createSpan({ cls: 'rf-mono-roll-b', text: label, attr: { 'aria-hidden': 'true' } });
      if (onClick) b.addEventListener('click', onClick);
      return b;
    };

    // Mount WebGL shader on the full viewport shell so it fills behind nav, hero, and every scroll chapter
    const bgHost = shell.createDiv({ cls: 'rf-mono-backdrop', attr: { 'aria-hidden': 'true' } });
    bgHost.createDiv({ cls: 'rf-mono-fallback' });
    monopoAttachShader(bgHost);

    // Chapter 01 — Full-viewport calm screensaver hero (pure breathing room, asymmetric editorial anchor)
    const ch1 = shell.createDiv({ cls: 'rf-mono-vp' });
    const meta = ch1.createDiv({ cls: 'rf-mono-meta-top' });
    monoMask(meta, 'rf-mono-k', `${periodLabel(view.period, trades).toUpperCase()}  —  ${trades.length} ${tx('trades').toUpperCase()}`, 40);
    const fWrap = meta.createDiv({ cls: 'rf-mono-filters' });
    view.plugin.scopeSelect(fWrap, allTrades, groups, view.accountScope, (v) => { view.accountScope = v; softRender(view); }, { onAdd: (name) => { view.accountScope = `account:${name}`; softRender(view); } });
    view.plugin.periodSelect(fWrap, allTrades, view.period, (v) => { view.period = v; softRender(view); });

    const bestTr = trades.slice().sort((a, b) => netPnl(b) - netPnl(a))[0] || null;
    const monoSlides = [
      { k: tx('Total P&L'), acc: waiting ? `${waiting} ${tx('to review').toLowerCase()}` : vbSay('quiet review', 'xem lại tĩnh'), v: cash(s.net), sub: `${weekW}W / ${weekL}L  ·  ${cash(week)} ${tx('in 7 days')}  ·  ${rulesText} ${tx('Rules kept')}` },
      { k: tx('Win rate'), acc: vbSay('precision', 'độ chính xác'), v: wrStr, sub: `${s.wins}W · ${s.losses}L  ·  ${trades.length} ${tx('trades')}` },
      { k: tx('Profit factor'), acc: vbSay('edge', 'lợi thế'), v: s.profitFactor !== null ? s.profitFactor.toFixed(2) : '—', sub: `${wlStr} ${vbSay('avg payoff', 'tỷ lệ lời/lỗ')}  ·  ${ddSummary}`, tip: ddTip },
      { k: tx('Avg win RR'), acc: vbSay('asymmetry', 'tỷ lệ R'), v: rrStr, sub: `${trades.length} ${tx('trades')}  ·  ${phaseLabel} ${mCount}/${mCap}` },
      { k: tx('Best trade'), acc: vbSay('peak', 'đỉnh cao'), v: bestTr ? cash(netPnl(bestTr)) : '—', sub: bestTr ? `${bestTr.symbol || '—'}  ·  ${bestTr.date || '—'}` : '—' },
      { k: tx('Rules kept'), acc: vbSay('discipline', 'kỷ luật'), v: rulesText, sub: `${ddSummary}  ·  ${cash(week)} ${tx('in 7 days')}`, tip: ddTip },
    ];

    const floor = ch1.createDiv({ cls: 'rf-mono-centerstage' });
    const rotator = floor.createDiv({ cls: 'rf-mono-rotator' });
    const slideEls = monoSlides.map((sl, i) => {
      const el = rotator.createDiv({ cls: `rf-mono-slide${i === 0 ? ' is-active' : ''}`, attr: { 'aria-hidden': String(i !== 0) } });
      const ey = el.createDiv({ cls: 'rf-mono-eyebrow' });
      ey.createSpan({ text: `${sl.k}  ` });
      ey.createSpan({ cls: 'rf-mono-serif', text: sl.acc });
      vibeFitFigure(el.createDiv({ cls: 'rf-mono-monument tvj-lq-money', text: sl.v }));
      el.createDiv({ cls: 'rf-mono-whisper', text: monoRow(sl.sub), attr: sl.tip || {} });
      return el;
    });
    const dotsWrap = floor.createDiv({ cls: 'rf-mono-dots' });
    const dotCounter = dotsWrap.createSpan({ cls: 'rf-mono-k rf-mono-dotnum', text: `01 / ${String(monoSlides.length).padStart(2, '0')}` });
    const dotBtns = monoSlides.map((sl, i) => {
      const db = dotsWrap.createEl('button', { cls: `rf-mono-dot${i === 0 ? ' is-active' : ''}`, attr: { type: 'button', 'aria-label': sl.k } });
      return db;
    });
    let sIdx = 0;
    const goSlide = (next) => {
      const target = (next + slideEls.length) % slideEls.length;
      if (target === sIdx) return;
      slideEls[sIdx].classList.remove('is-active');
      slideEls[sIdx].classList.add('is-exit');
      slideEls[sIdx].setAttribute('aria-hidden', 'true');
      const prevEl = slideEls[sIdx];
      prevEl.addEventListener('transitionend', () => prevEl.classList.remove('is-exit'), { once: true });
      dotBtns[sIdx].classList.remove('is-active');
      sIdx = target;
      slideEls[sIdx].classList.remove('is-exit');
      slideEls[sIdx].classList.add('is-active');
      slideEls[sIdx].setAttribute('aria-hidden', 'false');
      dotBtns[sIdx].classList.add('is-active');
      dotCounter.textContent = `${String(sIdx + 1).padStart(2, '0')} / ${String(monoSlides.length).padStart(2, '0')}`;
    };
    dotBtns.forEach((db, i) => db.addEventListener('click', () => goSlide(i)));
    if (typeof window !== 'undefined' && !(typeof edReducedMotion === 'function' && edReducedMotion()) && !(document.body && document.body.classList && document.body.classList.contains('tvj-motion-still'))) {
      const rotTimer = window.setInterval(() => {
        if (!rotator.isConnected) { window.clearInterval(rotTimer); return; }
        if (document.hidden) return;
        goSlide(sIdx + 1);
      }, 4200);
      if (view && typeof view.register === 'function') view.register(() => window.clearInterval(rotTimer));
    }

    const right = floor.createDiv({ cls: 'rf-mono-floor-r rf-mono-reveal is-late' });
    monoRollBtn(right, 'rf-mono-pill is-solid', `+ ${tx('New trade')}`, openNew);
    monoRollBtn(right, 'rf-mono-pill', `${tx('Analytics')} →`, openAnalytics);
    monoRollBtn(right, 'rf-mono-pill', waiting ? `${tx('Review them')} (${waiting})` : `${tx('Journal')} →`, waiting ? openReview : openJournal);

    // Bottom-left rotating circular SCROLL DOWN badge (exact live monopo.vn signature)
    const badge = ch1.createDiv({ cls: 'rf-mono-scrollbadge', attr: { 'aria-hidden': 'true' } });
    const bSvg = svgEl(badge, 'svg', { viewBox: '0 0 100 100', width: '78', height: '78' });
    const defs = svgEl(bSvg, 'defs', {});
    svgEl(defs, 'path', { id: 'rfMonoRing', d: 'M50,50 m-36,0 a36,36 0 1,1 72,0 a36,36 0 1,1 -72,0' });
    const txt = svgEl(bSvg, 'text', { fill: 'currentColor', 'font-size': '11' });
    const tp = svgEl(txt, 'textPath', { href: '#rfMonoRing', textLength: '222', lengthAdjust: 'spacing' }); // spread evenly round the 226 ring, so the two ends never meet
    tp.textContent = 'SCROLL DOWN · SCROLL DOWN ·';
    svgEl(bSvg, 'circle', { cx: '50', cy: '44', r: '7.5', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.35' });
    svgEl(bSvg, 'circle', { cx: '50', cy: '56', r: '7.5', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.35' });

    // Chapter 02 — Horizontal Slice Accordion (exact flex-grow 1→6 physics floating on the living void)
    const chAcc = shell.createDiv({ cls: 'rf-mono-chapter' });
    const cah = chAcc.createDiv({ cls: 'rf-mono-ch-head' });
    const wkOffset = Math.min(0, Number(view._monoWeekOffset) || 0);
    const wkRef = (() => {
      const d = new Date(`${today}T12:00:00`);
      d.setDate(d.getDate() + wkOffset * 7);
      return isoDay(d);
    })();
    const wkAll = wkOffset === 0 ? days : weekPnl(trades, wkRef);
    const wkDays = wkOffset === 0 ? wkAll.filter((d) => d.day <= today) : wkAll;
    const wkSum = toCent(sum(wkDays.map((d) => d.pnl)));
    const wkTitle = wkOffset === 0 ? tx('This week') : wkOffset === -1 ? tx('Last week') : `${wkDays[0].day} → ${wkDays[wkDays.length - 1].day}`;
    const cahL = cah.createDiv({ cls: 'rf-mono-wk-left' });
    cahL.createSpan({ cls: 'rf-mono-k', text: `01 / ${wkTitle.toUpperCase()}` });
    const wkNav = cahL.createDiv({ cls: 'rf-mono-wk-nav' });
    const prevBtn = wkNav.createEl('button', { cls: 'rf-mono-link', text: '←', attr: { type: 'button', 'aria-label': tx('Last week') } });
    prevBtn.addEventListener('click', () => { view._monoWeekOffset = wkOffset - 1; view.render(); });
    const nextBtn = wkNav.createEl('button', { cls: 'rf-mono-link', text: '→', attr: { type: 'button', 'aria-label': tx('This week'), ...(wkOffset >= 0 ? { disabled: 'true' } : {}) } });
    if (wkOffset < 0) nextBtn.addEventListener('click', () => { view._monoWeekOffset = wkOffset + 1; view.render(); });
    cah.createSpan({ cls: 'rf-mono-k', text: `${cash(wkSum)}` });
    const accRow = chAcc.createDiv({ cls: 'rf-mono-acc' });
    const maxDay = Math.max(1, ...wkDays.map((d) => Math.abs(d.pnl)));
    let openIdx = Math.max(0, wkDays.length - 1);
    const sliceEls = [];
    const setOpen = (idx) => {
      openIdx = idx;
      sliceEls.forEach((el, k) => {
        el.classList.toggle('is-open', k === idx);
        el.setAttribute('aria-expanded', String(k === idx));
      });
    };
    wkDays.forEach((d, i) => {
      const hPct = d.trades ? Math.max(14, Math.round((Math.abs(d.pnl) / maxDay) * 100)) : 4;
      const sl = accRow.createEl('button', {
        cls: `rf-mono-slice${d.pnl < 0 ? ' is-down' : ''}${i === openIdx ? ' is-open' : ''}`,
        attr: { type: 'button', 'aria-expanded': String(i === openIdx), style: `--h:${hPct}%` },
      });
      sl.createSpan({ cls: 'rf-mono-slice-no', text: String(i + 1).padStart(2, '0') });
      sl.createDiv({ cls: 'rf-mono-slice-bar' });
      const info = sl.createDiv({ cls: 'rf-mono-slice-body' });
      info.createDiv({ cls: 'rf-mono-k', text: `${new Date(`${d.day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short' }).toUpperCase()}  ·  ${d.day}` });
      info.createDiv({ cls: `rf-mono-slice-net tvj-lq-money ${tone(d.pnl)}`, text: d.trades ? cash(d.pnl) : '—' });
      info.createDiv({ cls: 'rf-mono-whisper', text: d.trades ? `${d.trades} ${tx(d.trades === 1 ? 'trade' : 'trades')}` : '—' });
      sl.addEventListener('click', () => setOpen(i));
      sl.addEventListener('pointerenter', () => setOpen(i));
      sliceEls.push(sl);
    });

    // Chapter 03 — Selected Trades editorial index (hairlines only, floating directly on living void)
    const ch2 = shell.createDiv({ cls: 'rf-mono-chapter' });
    const c2h = ch2.createDiv({ cls: 'rf-mono-ch-head' });
    c2h.createSpan({ cls: 'rf-mono-k', text: `02 / ${tx('Recent trades').toUpperCase()}` });
    monoRollBtn(c2h, 'rf-mono-link', `${tx('Journal')} →`, openJournal);
    const idx = ch2.createDiv({ cls: 'rf-mono-index' });
    const latest = items.slice().sort((a, b) => String(b.trade.date || '').localeCompare(String(a.trade.date || '')) || byTime(b.trade, a.trade)).slice(0, 8);
    latest.forEach((item, i) => {
      const tr = item.trade, p = netPnl(tr), rr = rMultiple(tr);
      const row = idx.createEl('button', { cls: 'rf-mono-idx-row rf-mono-roll', attr: { type: 'button' } });
      row.createSpan({ cls: 'rf-mono-idx-no', text: String(i + 1).padStart(2, '0') });
      const symTrack = row.createSpan({ cls: 'rf-mono-idx-sym rf-mono-roll-track' });
      symTrack.createSpan({ cls: 'rf-mono-roll-a', text: tr.symbol || '—' });
      symTrack.createSpan({ cls: 'rf-mono-roll-b', text: tr.symbol || '—', attr: { 'aria-hidden': 'true' } });
      row.createSpan({ cls: 'rf-mono-idx-setup', text: (Array.isArray(tr.setups) && tr.setups[0]) || tr.setup || String(tr.direction || 'long').toUpperCase() });
      row.createSpan({ cls: 'rf-mono-idx-date', text: tr.date || '—' });
      row.createSpan({ cls: 'rf-mono-idx-r', text: rr !== null && Number.isFinite(rr) ? `${rr > 0 ? '+' : ''}${rr.toFixed(2)}R` : '—' });
      row.createSpan({ cls: `rf-mono-idx-pnl tvj-lq-money ${tone(p)}`, text: cash(p) });
      row.addEventListener('click', () => { if (item.file) view.app.workspace.getLeaf().openFile(item.file); });
    });

    // Chapter 04 — Calm Cumulative P&L Scrubber (lit path to hovered day, dimmed tail, editorial dates)
    const monoDate = (iso) => {
      if (!iso) return '';
      const d = new Date(`${iso}T12:00:00`);
      return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'short', day: 'numeric' });
    };
    const ch3 = shell.createDiv({ cls: 'rf-mono-chapter' });
    const c3h = ch3.createDiv({ cls: 'rf-mono-ch-head' });
    c3h.createSpan({ cls: 'rf-mono-k', text: `03 / ${tx('Cumulative P&L').toUpperCase()}` });
    const c3Read = c3h.createDiv({ cls: 'rf-mono-curve-read' });
    const idleRange = pts.length ? `${monoDate(pts[0].day)} — ${monoDate(pts[pts.length - 1].day)}` : '';
    const rDate = c3Read.createSpan({ cls: 'rf-mono-k rf-mono-cr-date', text: idleRange });
    const rDay = c3Read.createSpan({ cls: 'rf-mono-cr-day tvj-lq-money' });
    const rTot = c3Read.createSpan({ cls: 'rf-mono-cr-tot tvj-lq-money' });
    const openCurve = ch3.createDiv({ cls: 'rf-mono-curve rf-mono-curve-scrub' });
    if (pts.length) {
      const W = 680, H = 260, P = 12;
      const vals = [0, ...pts.map((p) => p.total)];
      const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
      const xAt = (i) => P + (i / Math.max(1, pts.length - 1)) * (W - 2 * P);
      const yAt = (v) => P + (1 - (v - lo) / span) * (H - 2 * P);
      const lineD = pts.map((p, i) => `${i ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(p.total).toFixed(1)}`).join(' ');
      const clipId = `rfMonoClip-${Math.random().toString(36).slice(2, 8)}`;
      const gradId = `rfMonoGrad-${Math.random().toString(36).slice(2, 8)}`;
      const stage = openCurve.createDiv({ cls: 'rf-mono-curve-stage' });
      const svg = svgEl(stage, 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': tx('Cumulative P&L') });
      const defs = svgEl(svg, 'defs', {});
      const clip = svgEl(defs, 'clipPath', { id: clipId });
      const clipRect = svgEl(clip, 'rect', { x: 0, y: 0, width: W, height: H });
      const lg = svgEl(defs, 'linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
      svgEl(lg, 'stop', { offset: '0%', 'stop-color': '#7ca686' });
      svgEl(lg, 'stop', { offset: '70%', 'stop-color': '#d4a55d' });
      svgEl(lg, 'stop', { offset: '100%', 'stop-color': '#f7f7f5' });
      svgEl(svg, 'line', { x1: 0, x2: W, y1: yAt(0).toFixed(1), y2: yAt(0).toFixed(1), class: 'rf-curve-zero' });
      svgEl(svg, 'path', { d: lineD, class: 'rf-mono-curve-dim' });
      svgEl(svg, 'path', { d: lineD, class: 'rf-mono-curve-lit', stroke: `url(#${gradId})`, 'clip-path': `url(#${clipId})` });
      const guide = stage.createDiv({ cls: 'rf-mono-curve-guide' });
      const halo = stage.createDiv({ cls: 'rf-mono-curve-halo' });
      const dot = stage.createDiv({ cls: 'rf-mono-curve-dot' });
      const ends = openCurve.createDiv({ cls: 'rf-curve-ends' });
      ends.createSpan({ text: monoDate(pts[0].day) });
      ends.createSpan({ text: monoDate(pts[pts.length - 1].day) });

      const setIdx = (idx) => {
        if (idx === null) {
          clipRect.setAttribute('width', String(W));
          guide.classList.remove('is-on');
          halo.classList.remove('is-on');
          dot.classList.remove('is-on');
          rDate.textContent = idleRange;
          rDay.textContent = '';
          rTot.textContent = '';
          rDay.className = 'rf-mono-cr-day tvj-lq-money';
          return;
        }
        const p = pts[idx];
        const dayPnl = idx === 0 ? p.total : p.total - pts[idx - 1].total;
        const cx = xAt(idx), cy = yAt(p.total);
        const xPct = `${((cx / W) * 100).toFixed(3)}%`;
        const yPct = `${((cy / H) * 100).toFixed(3)}%`;
        clipRect.setAttribute('width', cx.toFixed(1));
        guide.style.left = xPct;
        halo.style.left = xPct; halo.style.top = yPct;
        dot.style.left = xPct; dot.style.top = yPct;
        guide.classList.add('is-on');
        halo.classList.add('is-on');
        dot.classList.add('is-on');
        rDate.textContent = `${monoDate(pts[0].day)} — ${monoDate(p.day)}`;
        rDay.textContent = `${cash(dayPnl)}`;
        rDay.className = `rf-mono-cr-day tvj-lq-money ${tone(dayPnl)}`;
        rTot.textContent = `${cash(p.total)}`;
      };
      const onMove = (e) => {
        const r = svg.getBoundingClientRect();
        if (!r.width) return;
        const rel = Math.max(0, Math.min(1, (((e.clientX - r.left) / r.width) * W - P) / (W - 2 * P)));
        setIdx(Math.round(rel * (pts.length - 1)));
      };
      svg.addEventListener('pointermove', onMove);
      svg.addEventListener('pointerdown', onMove);
      svg.addEventListener('pointerleave', () => setIdx(null));
    } else {
      rfCurveSvg(openCurve, pts, tone(s.net), { h: 260 });
    }

    const figures = ch3.createDiv({ cls: 'rf-mono-figures' });
    for (const [k, v, tip] of [
      [tx('Win rate'), wrStr],
      [tx('Profit factor'), s.profitFactor !== null ? s.profitFactor.toFixed(2) : '—'],
      [tx('Avg win RR'), rrStr],
      [tx('Max drawdown'), ddSummary, ddTip],
    ]) {
      const f = figures.createDiv({ cls: 'rf-mono-fig' });
      f.createSpan({ cls: 'rf-mono-k', text: k.toUpperCase() });
      f.createSpan({ cls: 'rf-mono-fig-v tvj-lq-money', text: v, attr: tip || {} });
    }
    return finish();
  }

  // ==================== 1. APPLE PRO (Obsidian Monograph / Novel) ====================
  if (themeId === 'liquidApplePro') {
    // 72px Apple Announcement Strip
    const strip = shell.createDiv({ cls: 'rf-apple-ribbon' });
    strip.createSpan({ text: waiting ? `${waiting} ${tx('Unreviewed')} · ` : `${weekW}W / ${weekL}L ${tx('in 7 days')} · ` });
    const rLink = strip.createEl('button', { cls: 'rf-apple-link', text: waiting ? `${tx('Review them')} ›` : `${tx('Start pre-market plan')} ›` });
    rLink.addEventListener('click', waiting ? openReview : openPlan);

    // Centered Obsidian/White Hardware Launch Stage + Spatial Activity Rings + Floating Capsule
    const stage = shell.createDiv({ cls: 'rf-apple-stage' });
    const hGrid = stage.createDiv({ cls: 'rf-apple-hero-grid' });
    rfAppleRingsSvg(hGrid, rulesPct, Math.round(s.winRate), cleanAvg);
    const hRight = hGrid.createDiv({ cls: 'rf-apple-hero-r' });
    hRight.createDiv({ cls: 'rf-apple-eyebrow', text: tx('Total P&L') });
    hRight.createDiv({ cls: `rf-apple-headline ${tone(s.net)} tvj-lq-money`, text: cash(s.net) });
    hRight.createDiv({ cls: 'rf-apple-sub', text: `${trades.length} ${tx('logged')} · ${wrStr} ${tx('Win rate')} · ${cash(week)} ${tx('in 7 days')}` });
    const hChips = hRight.createDiv({ cls: 'rf-apple-chips' });
    hChips.createSpan({ cls: 'rf-apple-chip is-blue', text: `${tx('Rules kept')} ${rulesText}` });
    hChips.createSpan({ cls: 'rf-apple-chip is-green', text: `${tx('Clean')} ${cleanAvg}` });
    hChips.createSpan({ cls: 'rf-apple-chip is-purple', text: `${tx('Mistakes')} ${mCount}/${mCap}` });
    const capsule = hRight.createDiv({ cls: 'rf-apple-capsule' });
    rfMountFilters(capsule, view, allTrades, groups);
    const buy = capsule.createEl('button', { cls: 'rf-cta', text: `+ ${tx('New trade')}` });
    buy.addEventListener('click', openNew);

    const guardBar = shell.createDiv({ cls: 'rf-apple-guard' });
    for (const [k, v, tip] of [
      [tx('Session'), phaseLabel],
      [tx('Unreviewed'), String(waiting)],
      [tx(tightest ? 'DD left' : 'Max drawdown'), ddSummary, ddTip],
    ]) {
      const g = guardBar.createDiv({ cls: 'rf-apple-guard-item' });
      g.createSpan({ cls: 'rf-k', text: k });
      g.createSpan({ cls: 'rf-apple-guard-v tvj-lq-money', text: v, attr: tip || {} });
    }

    // 28px Media Frame: Equity Curve
    const media = shell.createDiv({ cls: 'rf-apple-media' });
    const mh = media.createDiv({ cls: 'rf-sec-head' });
    mh.createDiv({ cls: 'rf-sec-title', text: tx('Cumulative P&L') });
    mh.createSpan({ cls: `rf-sec-val ${tone(wsum)} tvj-lq-money`, text: `${tx('This week')} ${cash(wsum)}` });
    rfCurveSvg(media, pts, tone(s.net), { h: 240 });

    // Highlights: the figures play one at a time (apple.com's gallery), each with the comparison behind it
    const big = trades.reduce((a, t) => (netPnl(t) > netPnl(a) ? t : a), trades[0]);
    const share = (a, b) => Math.abs(a) / (Math.max(Math.abs(a), Math.abs(b)) || 1);
    const lossR = trades.filter((t) => vcOutcome(netPnl(t)) === 'loss').map(rMultiple).filter((n) => n !== null && Number.isFinite(n));
    const avgLossR = lossR.length ? lossR.reduce((a, b) => a + b, 0) / lossR.length : null;
    const low = spokes.reduce((a, b) => (b[1] < a[1] ? b : a));
    appleHighlights(shell, view, [
      { k: tx('Win rate'), line: `${s.wins} ${tx('won')}, ${s.losses} ${tx('lost')}.`, v: wrStr, bars: [[tx('Won'), share(s.wins, s.losses), String(s.wins)], [tx('Lost'), share(s.losses, s.wins), String(s.losses)]] },
      { k: tx('Avg win / loss'), line: labSay('What a win makes against what a loss takes.', 'Một lệnh thắng so với một lệnh thua.'), v: wlStr, bars: [[tx('Avg win'), share(s.avgWin, s.avgLoss), cash(s.avgWin)], [tx('Avg loss'), share(s.avgLoss, s.avgWin), cash(s.avgLoss)]] },
      ...(winR !== null ? [{ k: tx('Avg win RR'), line: s.avgR === null ? '' : `${tx('Avg R')} ${s.avgR.toFixed(2)}.`, v: rrStr, bars: [[tx('Avg win'), share(winR, avgLossR || 0), rrStr], ...(avgLossR === null ? [] : [[tx('Avg loss'), share(avgLossR, winR), `${avgLossR.toFixed(2)}R`]])] }] : []),
      { k: tx('Score'), line: `${tx('Weakest')}: ${tx(low[0])}.`, v: String(overall), bars: spokes.map(([name, n]) => [tx(name), n / 100, String(Math.round(n))]) },
      { k: tx('Best trade'), line: [big.symbol, big.date].filter(Boolean).join(', '), v: cash(netPnl(big)), bars: [[tx('Best trade'), share(netPnl(big), s.avgWin), cash(netPnl(big))], [tx('Avg win'), share(s.avgWin, netPnl(big)), cash(s.avgWin)]] },
      ...(ms.total > 0 ? [{ k: tx('Total paid out'), line: labSay('Paid to you so far, next to total P&L.', 'Đã rút về, so với tổng lãi lỗ.'), v: cash(Math.round(ms.total)), bars: [[tx('Total paid out'), share(ms.total, s.net), cash(Math.round(ms.total))], [tx('Total P&L'), share(s.net, ms.total), cash(s.net)]] }] : []),
    ]);

    // Bottom 2-column Week + Recent Trades
    const bot = shell.createDiv({ cls: 'rf-split-2' });
    const wkCard = bot.createDiv({ cls: 'rf-apple-panel' });
    wkCard.createDiv({ cls: 'rf-sec-title', text: tx('This week') });
    rfWeekBars(wkCard, days, cash, tone, today);
    const recCard = bot.createDiv({ cls: 'rf-apple-panel' });
    recCard.createDiv({ cls: 'rf-sec-title', text: tx('Recent trades') });
    rfRecentTrades(recCard, items, cash, tone, view, 5);
    return finish();
  }

  // ==================== 2. CURSOR (Warm Research Notebook) ====================
  if (themeId === 'liquidCursor') {
    const hero = shell.createDiv({ cls: 'rf-cur-hero' });
    const hLeft = hero.createDiv({ cls: 'rf-cur-hero-l' });
    hLeft.createDiv({ cls: 'rf-k', text: tx('Total P&L') });
    hLeft.createDiv({ cls: `rf-cur-total ${tone(s.net)} tvj-lq-money`, text: cash(s.net) });
    hLeft.createDiv({ cls: 'rf-cur-sub', text: `${cash(week)} ${tx('in 7 days')} · ${wrStr} ${tx('Win rate')} · ${trades.length} ${tx('logged')}` });
    const acts = hLeft.createDiv({ cls: 'rf-cur-acts' });
    const b1 = acts.createEl('button', { cls: 'rf-cta', text: `+ ${tx('New trade')}` });
    b1.addEventListener('click', openNew);
    const b2 = acts.createEl('button', { cls: 'rf-ghost', text: `${tx('Start pre-market plan')} →` });
    b2.addEventListener('click', openPlan);
    rfMountFilters(hLeft, view, allTrades, groups);

    // The task window: four small jobs run over your own trades, one after another
    cursorTasks(hero, view, cursorTaskList({ trades, week, weekW, weekL, waiting, s, ddSummary, ddTip, cash, open: { analytics: openAnalytics, review: openReview, journal: openJournal, accounts: () => view.plugin.openView(ACCOUNTS_VIEW_TYPE) } }));

    // The editor window: file tabs switch the left pane, recent trades stay at the right
    const win = shell.createDiv({ cls: 'rf-cur-window' });
    const chrome = win.createDiv({ cls: 'rf-cur-chrome' });
    const dots = chrome.createDiv({ cls: 'rf-cur-dots' });
    dots.createSpan(); dots.createSpan(); dots.createSpan();
    const files = chrome.createDiv({ cls: 'vt-files', attr: { role: 'tablist' } });
    chrome.createSpan({ cls: 'rf-cur-status', text: `${weekW}W / ${weekL}L` });
    const body = win.createDiv({ cls: 'rf-cur-body' });
    const paneL = body.createDiv({ cls: 'rf-cur-pane' });
    const tabs = [
      [tx('Cumulative P&L'), (el) => rfCurveSvg(el, pts, tone(s.net), { h: 240 })],
      [tx('This week'), (el) => rfWeekBars(el, days, cash, tone, today)],
    ].map(([label, draw], i) => {
      const tab = files.createEl('button', { cls: 'vt-file', text: label, attr: { type: 'button', role: 'tab' } });
      const pane = paneL.createDiv({ cls: 'vt-file-pane', attr: { role: 'tabpanel' } });
      draw(pane);
      tab.addEventListener('click', () => { view._cursorFile = i; showFile(i); });
      return [tab, pane];
    });
    const showFile = (n) => tabs.forEach(([tab, pane], i) => { tab.classList.toggle('is-on', i === n); tab.setAttribute('aria-selected', String(i === n)); pane.classList.toggle('is-on', i === n); });
    showFile(view._cursorFile || 0);
    const paneR = body.createDiv({ cls: 'rf-cur-pane is-side' });
    paneR.createDiv({ cls: 'rf-k', text: tx('Recent trades') });
    rfRecentTrades(paneR, items, cash, tone, view, 6);

    // Horizontal Parchment Spec Strip
    const strip = shell.createDiv({ cls: 'rf-cur-strip' });
    for (const [k, v] of [
      [tx('Win rate'), wrStr],
      [tx('Avg win RR'), rrStr],
      [tx('Avg win / loss'), wlStr],
      [tx('This week'), cash(wsum)],
      [tx('Score'), String(overall)],
    ]) {
      const cell = strip.createDiv({ cls: 'rf-cur-cell' });
      cell.createDiv({ cls: 'rf-k', text: k });
      cell.createDiv({ cls: 'rf-v tvj-lq-money', text: v });
    }
    return finish();
  }



  return false;
}
