export const STYLE = `
:root { --green:#73c991; --yellow:#e2c08d; --blue:#6cb6ff; --red:#f0705f; --purple:#b392f0; --orange:#ff9f43;
  --c-ok:var(--green); --c-warn:var(--yellow); --c-info:var(--blue); --c-danger:var(--red); --c-purple:var(--purple); --c-conflict:var(--orange); --c-repo-mark:var(--c-purple);
  --accent:var(--orca-primary, var(--orca-foreground)); --on-accent:var(--orca-primary-foreground, var(--orca-background));
  --popup:var(--orca-popover, var(--orca-background)); --on-popup:var(--orca-popover-foreground, var(--orca-foreground)); --ring:var(--orca-ring, var(--c-info));
  --bg-err:color-mix(in srgb, var(--c-danger) 20%, transparent); --bg-warn:color-mix(in srgb, var(--c-warn) 20%, transparent); --bg-ok:color-mix(in srgb, var(--c-ok) 20%, transparent);
  --hit:color-mix(in srgb, var(--c-warn) 35%, transparent);
  --surface: color-mix(in srgb, var(--orca-foreground) 6%, var(--orca-background));
  --knob: color-mix(in srgb, var(--orca-foreground) 35%, var(--orca-background));
  --line: color-mix(in srgb, var(--orca-foreground) 16%, transparent); --hover: color-mix(in srgb, var(--orca-foreground) 8%, transparent);
  --sel: color-mix(in srgb, var(--orca-foreground) 15%, transparent); --dim: color-mix(in srgb, var(--orca-foreground) 62%, transparent);
  --shadow-popup:0 2px 8px rgb(0 0 0 / 40%);
  --font-ui:var(--orca-font-sans, system-ui, sans-serif); --font-mono:var(--orca-font-mono, ui-monospace,SFMono-Regular,Menlo,monospace);
  --text-2xs:11px; --text-xs:11.5px; --text-sm:12px; --text-md:12.5px; --text-base:13px; --text-lg:14px;
  --radius:6px; --radius-sm:4px; --radius-pill:999px;
  --pane-pad:14px; --pane-head:28px; --pane-action:22px; --pane-min:90px; --pane-min-repo:200px; --list-tools-h:32px }

.menu { position:fixed; z-index:900; min-width:160px; max-width:280px; max-height:calc(100vh - 16px); overflow-y:auto; padding:4px; border-radius:var(--radius); display:flex; flex-direction:column;
  color:var(--on-popup); background:var(--popup); border:1px solid var(--line); box-shadow:var(--shadow-popup) }
.menu-dialog { gap:6px; padding:8px; width:260px; max-width:calc(100vw - 24px) }
.menu-path { overflow-wrap:anywhere; font-size:var(--text-2xs) }
.menu-explain { font-size:var(--text-sm) }
.menu-head { font-size:var(--text-2xs); color:var(--dim); padding:2px 8px 4px }
.menu-item { font:inherit; font-size:var(--text-sm); text-align:left; display:flex; align-items:baseline; gap:8px; padding:4px 8px; border:0; border-radius:var(--radius-sm); color:inherit; background:transparent; cursor:pointer; min-width:0 }
.menu-item:hover, .menu-item:focus-visible { background:var(--hover); outline:none }
.menu-label { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.menu-input { font:inherit; font-size:var(--text-sm); margin:0 4px; padding:3px 8px; border-radius:var(--radius-sm); color:inherit; background:transparent; border:1px solid var(--line) }
.menu-input:focus { outline:1px solid var(--ring); outline-offset:-1px }
.menu-dialog .menu-input { margin:0; width:100%; min-width:0 }
.menu-item.danger { color:var(--c-danger) } .menu-sep { height:1px; margin:4px 0; background:var(--line) }
.menu-err { font-size:var(--text-2xs); padding:2px 8px; overflow-wrap:anywhere } .menu-err:empty { display:none }

.tip { display:none; position:fixed; z-index:1000; max-width:260px; padding:4px 8px; border-radius:var(--radius); font-size:var(--text-sm); line-height:1.35;
  pointer-events:none; color:var(--on-popup); background:var(--popup); border:1px solid var(--line); box-shadow:var(--shadow-popup) }
html, body { height:100% }

body { margin:0; padding:10px 0 0; height:100vh; box-sizing:border-box; display:flex; flex-direction:column; font:var(--text-base) var(--font-ui); color:var(--orca-foreground);
  background:var(--surface); }
#app { display:flex; flex-direction:column; gap:8px; flex:1; min-height:0 }
.header { flex:none; display:flex; flex-direction:column; gap:8px; max-height:45%; overflow:auto; padding:0 var(--pane-pad) }
.panes { flex:1; min-height:0; display:flex; flex-direction:column; overflow:auto }
.pane { display:flex; flex-direction:column; min-height:var(--pane-min); border-top:1px solid var(--line) }
.pane-repo { min-height:var(--pane-min-repo) } .pane.collapsed { min-height:auto }
.pane-head { flex:none; display:flex; align-items:center; gap:4px; min-height:var(--pane-head); padding-right:var(--pane-pad) }
.pane-toggle { flex:1; min-width:0; display:flex; align-items:center; gap:6px; padding:3px 4px; font:inherit; color:inherit; background:none; border:0; cursor:pointer; text-align:left }
.pane-grip, .pane-grip-space { flex:none; width:14px }
.pane-grip { align-self:stretch; padding:0; font:inherit; font-size:var(--text-sm); line-height:1; letter-spacing:-2px; color:var(--dim); background:none; border:0; cursor:grab; opacity:.6 }
.pane-grip:hover, .pane-grip:focus-visible { opacity:1; color:inherit }
.pane-grip:focus-visible { outline:1px solid var(--ring); outline-offset:-1px }
.pane[data-dragging] { opacity:.55 }
.pane[data-drop-side] { position:relative }
.pane[data-drop-side]::after { content:''; position:absolute; left:0; right:0; height:3px; border-radius:var(--radius-pill); background:var(--c-warn); pointer-events:none; z-index:2 }
.pane[data-drop-side='before']::after { top:-2px }
.pane[data-drop-side='after']::after { bottom:-2px }
.pane-toggle:focus-visible { outline:1px solid var(--ring); outline-offset:-1px }
.pane-toggle::before { content:'›'; flex:none; width:10px; font-size:var(--text-lg); line-height:1; color:var(--dim); transition:transform .1s }
.pane-toggle[aria-expanded='true']::before { transform:rotate(90deg) }
.pane-title { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:600 }
.pane-context-title { display:flex; min-width:0 }
.pane-label { flex:none; white-space:pre }
.pane-path { min-width:0; overflow:hidden; text-overflow:ellipsis; direction:rtl; text-align:left; color:var(--c-info); font-weight:400 }
.pane-hash { min-width:0; overflow:hidden; text-overflow:ellipsis; color:var(--c-purple); font-weight:400 }
.pane-lead { flex:none; display:flex; flex-direction:column; gap:6px; padding:0 var(--pane-pad) 6px }
.pane-body { flex:1; min-height:0; overflow:auto; padding:0 var(--pane-pad) 8px; scrollbar-gutter:stable }
summary.cur { background:var(--sel) }
.pane-changed { flex:none; color:var(--c-warn); font-size:var(--text-sm) }
.gfill { height:100%; min-height:140px }
.hstack { display:flex; gap:6px; align-items:center } .between { justify-content:space-between }
.untrusted-row { padding:5px 0; border-top:1px solid var(--line) } .untrusted-row:first-child { border-top:0 }
.untrusted-path { overflow-wrap:anywhere } .pane-untrusted .pane-title { padding:3px var(--pane-pad) }
.untrusted-row .git-paths { display:flex; flex-direction:column; gap:2px; padding:2px 0 2px 16px; overflow-wrap:anywhere }
.fill { flex:1; min-width:0 } .trust-btn { flex:none; padding:1px 6px; font-size:var(--text-2xs) }
.stack { display:flex; flex-direction:column; gap:8px }
.stack-fill { min-height:100% } .list-rest { flex:1; min-height:8px }
:root[data-theme='light'] { --c-conflict:#b45309; --c-warn:#8a5a00; --c-danger:#b42318; --c-info:#0b5cad; --c-ok:#1a7f37; --c-purple:#6f42c1; --shadow-popup:0 2px 8px rgb(0 0 0 / 16%) }
[role='button']:focus-visible { outline:1px solid var(--ring); outline-offset:-1px }
.muted { color:var(--dim); font-size:var(--text-sm) } .dim { color:var(--dim) } .ignored { font-style:italic } .trunc { overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.mono { font-family:var(--font-mono) }
hr { width:100%; border:0; border-top:1px solid var(--line); margin:2px 0 }
.btn { font:inherit; font-size:var(--text-sm); padding:3px 9px; border-radius:var(--radius); cursor:pointer; color:inherit; background:transparent; border:1px solid var(--line) }
.ico-btn { display:inline-flex; align-items:center; justify-content:center; padding:4px 6px } .ico-btn svg { display:block }
.ico-btn.busy { color:var(--c-info) } .ico-btn.busy .ico-turn { display:inline-flex; animation:spin .8s linear infinite } .ico-btn.busy .ico-still { display:none }
.ico-btn.done-ok { color:var(--c-ok) } .ico-btn.done-failed { color:var(--c-danger) }

@media (prefers-reduced-motion: reduce) { .ico-btn.busy .ico-turn { display:none } .ico-btn.busy .ico-still { display:inline-flex } }
.btn:hover { background:var(--hover) } .btn.primary { background:var(--accent); border-color:var(--accent); color:var(--on-accent) }
.confirm-line { display:block } .stack-confirm { display:flex; flex-direction:column; gap:6px }
.btn.danger { color:var(--c-danger); border-color:color-mix(in srgb, var(--c-danger) 50%, transparent) }
.btn:disabled { opacity:.5; cursor:default }
.header-actions { display:flex; flex:none; gap:4px }
.pane-head .btn, .header-actions .btn { flex:none; width:var(--pane-action); height:var(--pane-action); padding:0; border-color:transparent }
.pane-head .btn.primary { background:var(--sel); color:inherit }
.pane-head .btn.count-btn, .header-actions .btn.count-btn { gap:3px; width:auto; padding:0 4px }
.pane-head .btn.skip-btn { color:var(--c-warn) }
.pane-head [hidden] { display:none }
.pane-head .btn.split-arrow { width:14px; margin-left:-3px }
.commit-box { gap:6px } .commit-actions { align-items:stretch } .commit-actions .primary { flex:1 } .commit-actions .ico-btn { flex:none; aspect-ratio:1 }
.commit-msg { font:inherit; font-size:var(--text-sm); padding:4px 6px; border-radius:var(--radius); resize:vertical; color:inherit; background:transparent; border:1px solid var(--line) }
.commit-msg:focus { outline:1px solid var(--ring); outline-offset:-1px }
.chip { font-size:var(--text-2xs); padding:1px 8px; border-radius:var(--radius-pill); border:1px solid var(--line); color:var(--dim); white-space:nowrap }
.root-block { display:flex; flex-direction:column; gap:1px; min-width:0 }
.root-head { gap:4px; min-height:var(--pane-action) } .root-name { font-size:var(--text-base) }
.root-source { gap:4px; min-width:0; color:var(--dim); font-size:var(--text-sm) } .root-source.warn { color:var(--c-warn) }
.root-source-icon { display:inline-flex; flex:none }
.btn.attn-btn { color:var(--c-danger); font-size:var(--text-2xs); font-weight:600 }
.btn.attn-btn.primary { background:var(--sel) }
.list { display:flex; flex-direction:column }
.row { padding:4px 8px; cursor:pointer } .row:hover { background:var(--hover) }
.row.cur { background:var(--sel) }
.row-btn { flex:none; padding:2px 3px; margin:-4px 0; border-color:transparent; opacity:0; color:var(--dim) }
.act-btn { display:none }
.row-btn:hover { color:var(--orca-foreground) } .act-btn + .act-btn { margin-left:-5px }
.row-btn.primary { opacity:1; color:var(--on-accent) }
.row-btn.busy, .row-btn.done-ok, .row-btn.done-failed { opacity:1 }
.row-btn.bm-on { opacity:1; color:var(--c-warn) } .bm-on svg { fill:currentcolor }
.row-btn.bm-on.repo-mark { color:var(--c-repo-mark) }
.row-btn:focus-visible, .row:hover > .title > .row-btn, summary:hover > .hide-btn, summary:hover > .sum-btn, .row.hidden .hide-btn { opacity:1 }
.row:hover > .title > .act-btn, .row.cur > .title > .act-btn, .row:focus-within > .title > .act-btn { display:inline-flex; opacity:1 }
.inline-hist { margin:2px 0 6px 20px; padding-left:8px; border-left:1px solid var(--line) }
.row.hidden { opacity:.5 }
.list > .row { margin:0 calc(-1 * var(--pane-pad)); padding:4px var(--pane-pad) } .tree > .row { margin-right:calc(-1 * var(--pane-pad)); padding-right:var(--pane-pad) }
.title { font-weight:500; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.desc { font-size:var(--text-xs); color:var(--dim); overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.repo { padding-top:6px; padding-bottom:6px } .repo .desc { margin-top:2px; gap:6px }
.dot { flex:none; width:8px; height:8px; border-radius:50% } .spin { flex:none; width:8px; height:8px; box-sizing:border-box; border-radius:50%; border:1.5px solid color-mix(in srgb, var(--orca-foreground) 25%, transparent); border-top-color:var(--orca-foreground); animation:spin .8s linear infinite }

@keyframes spin { to { transform:rotate(360deg) } } .d-ok { background:var(--c-ok) } .d-warn { background:var(--c-warn) } .d-info { background:var(--c-info) }
.d-danger { background:var(--c-danger) } .d-err { background:transparent; border:1.5px solid var(--c-danger); box-sizing:border-box }
.arrows { flex:none; font:var(--text-xs) var(--font-mono); color:var(--dim) } .branch { color:var(--orca-foreground); opacity:.85; flex:0 1 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.err-text { color:var(--c-danger) }
.pill { flex:none; font:var(--text-2xs) var(--font-mono); padding:0 6px; border-radius:var(--radius-pill); background:var(--hover) }
.p-ok { color:var(--c-ok) } .p-warn { color:var(--c-warn) } .p-danger { color:var(--c-danger) } .p-dim { color:var(--dim) }
.ficon { flex:none; display:inline-flex } .ficon svg { display:block }
.ticon { flex:none; width:14px; height:14px } .stitle .ticon { vertical-align:text-bottom; margin-right:6px }
details[open] > summary .ticon.closed, details:not([open]) > summary .ticon.opened { display:none }
.status-letter { flex:none; width:14px; text-align:right; font:700 var(--text-2xs) var(--font-mono) }
.status-letter.ignored-mark { font:400 var(--text-lg)/1 var(--font-sans) }
.st-warn { color:var(--c-warn) } .st-ok { color:var(--c-ok) } .st-danger { color:var(--c-danger) } .st-info { color:var(--c-info) } .st-conflict { color:var(--c-conflict) } .st-retyped { color:var(--c-purple) }
.staged-mark { flex:none; font:700 var(--text-2xs) var(--font-mono) } .staged-mark.partly { color:var(--dim) }
.frow { display:flex; align-items:center; gap:6px } .fname { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis }
.row.missing .fname { text-decoration:line-through; color:var(--dim) }
summary { cursor:pointer; display:flex; align-items:center; gap:6px; padding:3px 0; list-style:none; user-select:none }
summary::-webkit-details-marker { display:none }
summary::before { content:'›'; flex:none; width:10px; font-size:var(--text-lg); line-height:1; color:var(--dim); transition:transform .1s }
details[open] > summary::before { transform:rotate(90deg) }
.stitle { flex:1; min-width:0; font-size:var(--text-2xs); font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--dim); overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
.cnt { flex:none; min-width:14px; text-align:right; font-size:var(--text-2xs); font-weight:600; color:var(--dim) }
.btn.primary .cnt { color:inherit }
details.dir > summary .stitle { text-transform:none; letter-spacing:0; font-size:var(--text-md); font-weight:500 }
details.pr-thread > summary .stitle { flex:none; max-width:55%; text-transform:none; letter-spacing:0 }
details:not(.dir) > .list { padding-left:12px }
.tabs { display:flex; border-bottom:1px solid var(--line); container-type:inline-size }
.tab .tico { display:none } .end { justify-content:flex-end }

@container (max-width: 440px) { .tab { flex:1 1 0; display:inline-flex; justify-content:center; padding:6px 0 } .tab .tico { display:inline-flex } .tab .tlabel { display:none } }
.tab { position:relative; font:inherit; background:none; border:0; color:var(--dim); padding:5px 10px; cursor:pointer; border-bottom:2px solid transparent }
.tab-drag-preview { position:fixed; z-index:1000; display:inline-flex; align-items:center; gap:6px; padding:6px 10px; border:1px solid var(--line); border-radius:var(--radius); background:var(--orca-background); color:var(--orca-foreground); font-size:var(--text-sm); line-height:1.2; white-space:nowrap; box-shadow:0 2px 8px var(--line); pointer-events:none }
.tab-drag-preview .tico { display:inline-flex }
.tab[data-drop-side] { background:var(--hover) }
.tab[data-drop-side]::after { content:''; position:absolute; top:4px; bottom:4px; width:3px; border-radius:var(--radius-pill); background:var(--accent); pointer-events:none; z-index:1 }
.tab[data-drop-side='before']::after { left:-1px }
.tab[data-drop-side='after']::after { right:-1px }
.tab.on { color:var(--orca-foreground); border-bottom-color:var(--orca-foreground) }
.notice { padding:6px 8px; border-radius:var(--radius); font-size:var(--text-sm); white-space:pre-wrap }
.skip-text { overflow-wrap:anywhere }
.notice.err { background:var(--bg-err) } .notice.warn { background:var(--bg-warn) } .notice.ok { background:var(--bg-ok) }
.confirm { padding:6px 8px; border-radius:var(--radius); background:var(--hover) }
.diffbox { display:flex; flex-direction:column; gap:6px; margin-top:4px }
.hstack.wrap { flex-wrap:wrap }
.vsplit, .gsplit { position:relative; flex:none; touch-action:none }
.vsplit::before, .vsplit::after, .gsplit::before, .gsplit::after { content:''; position:absolute }
.vsplit::before, .gsplit::before { background:var(--line) }
.vsplit::after, .gsplit::after { border-radius:var(--radius-pill); background:var(--knob) }
.vsplit { height:7px; cursor:row-resize }
.vsplit::before { left:0; right:0; top:3px; height:1px }
.vsplit::after { left:50%; top:1px; width:28px; height:5px; margin-left:-14px }
.vsplit + .pane { border-top:0 }
.vsplit:focus-visible { outline:1px solid var(--ring); outline-offset:-1px }
.cmsg-one { font-size:var(--text-sm); opacity:.9 }
.gframe { flex:1 1 0; min-height:80px; display:flex; flex-direction:column; overflow:hidden; border:1px solid var(--line); border-radius:var(--radius) }
.gscroll { flex:1 1 0; min-height:0; overflow:auto; scrollbar-gutter:stable; container-type:inline-size }
.ginner { flex:none; position:relative; display:flex; align-items:flex-start }
.gstripe { position:absolute; left:0; right:0; pointer-events:none }
.gstripe.ghit { background:color-mix(in srgb, var(--sel) 50%, transparent) }
.gstripe.gfocus { background:var(--sel); outline:1px solid var(--ring); outline-offset:-1px }
.glanes { flex:none; min-width:32px; max-width:calc(100% - 85px); overflow:auto hidden }
.gline { flex:none; align-self:stretch; width:1px; background:var(--line) }
.gsplit { align-self:stretch; width:7px; cursor:col-resize }
.gsplit::before { top:0; bottom:0; left:3px; width:1px }
.gsplit::after { top:50%; left:1px; width:5px; height:28px; margin-top:-14px }
.vsplit:hover::before, .gsplit:hover::before, .vsplit:hover::after, .gsplit:hover::after { background:var(--accent) }
.gsplit:focus-visible { outline:1px solid var(--ring); outline-offset:-1px }
.gsubjects { flex:1; min-width:0; overflow:auto hidden }
.gtrack { position:relative; min-width:100% }
.gsubjects .gtrack { width:max-content }
.gsvg { position:absolute; left:0; top:0; z-index:1; pointer-events:none }
.gsvg circle.ring { display:none }
.gsvg circle.ring.sel { display:inline }
.gsvg circle.node.sel { r:4.5px }
.grow { display:flex; align-items:center; gap:6px; box-sizing:border-box; padding:0 8px; cursor:pointer; white-space:nowrap }
.glane { cursor:pointer }
.glane.hover, .grow.hover { background:var(--hover) }
.glane.cur, .grow.cur { background:var(--sel) }
.grow.gmiss, .glane.gmiss { opacity:.4 }
.gcount { flex:none; padding:0 2px 0 0; white-space:nowrap }
#q-graph { padding-right:0 }
.search-box > .btn.gstep { padding:1px 0 }
.gsub { flex:none } .grow.unc .gsub { font-style:italic; opacity:.8 }
.gmeta { display:none; font-size:var(--text-xs); color:var(--dim) }
.ghash { flex:none; font-size:var(--text-xs); color:var(--dim) }

@container (min-width: 560px) { .gmeta { display:inline } }
.ref { font-size:var(--text-2xs); padding:0 7px; border-radius:var(--radius-pill); border:1px solid var(--line); color:var(--dim); max-width:150px; overflow:hidden; text-overflow:ellipsis; flex:none }
.ref.head { color:var(--c-info); border-color:color-mix(in srgb, var(--c-info) 60%, transparent) } .ref.remote { color:var(--c-purple); border-color:color-mix(in srgb, var(--c-purple) 55%, transparent) }
button.ref-switch { font-family:inherit; line-height:inherit; background:transparent; cursor:pointer } button.ref-switch:hover { background:var(--hover) }
.ref.tag { color:var(--c-warn); border-color:color-mix(in srgb, var(--c-warn) 55%, transparent) } .ref.cur { font-weight:700 }
.gsub + .gmeta { margin-left:auto }
.grow .ref { max-width:110px }
.menu-ref { display:flex; padding:4px 8px; opacity:.6 }
.menu .ref { flex:0 1 auto; min-width:0; max-width:100%; overflow-wrap:anywhere } .menu-item .desc { flex:none; margin-left:auto }
.pr-branches { flex:1; min-width:0 }
.pr-body { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:6; overflow:hidden; white-space:pre-wrap; overflow-wrap:anywhere; font-size:var(--text-sm); margin:2px 0 6px }
.pr-lines { flex:none; display:inline-flex; gap:4px; font-size:var(--text-2xs); font-weight:400 }
.pr-viewed { flex:none; width:14px; height:14px; padding:0; display:inline-flex; align-items:center; justify-content:center; border:1px solid var(--dim); border-radius:var(--radius-sm); background:transparent; color:inherit; font-size:var(--text-2xs); line-height:1; cursor:pointer }
.pr-viewed[aria-checked='true'] { background:var(--accent); border-color:var(--accent); color:var(--on-accent) }
.pr-viewed:focus-visible { outline:1px solid var(--ring); outline-offset:1px }
.pr-commit { padding:3px 0 }
.pr-thread-first { min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis }
.pr-thread.resolved { opacity:.65 }
.pr-thread-body { padding:2px 0 6px 14px }
.pr-thread-body .pr-body { display:block }
.pr-comment + .pr-comment { border-top:1px solid var(--line); padding-top:4px }
.pr-diff-source button { font:inherit; color:var(--dim); background:var(--surface); border:1px solid var(--line); border-radius:var(--radius); padding:3px 6px; cursor:pointer }
.pr-diff-source button[aria-pressed='true'] { color:var(--accent); border-color:var(--accent); font-weight:600 }
details.pr-files > summary .ico-btn { padding:0 3px; margin:-3px 0 }
.pr-summary { font-size:var(--text-2xs); font-weight:600 }
details.pr-files > summary { position:sticky; top:0; z-index:1; background:var(--surface) }
.tree { margin-left:10px; padding-left:6px; border-left:1px solid var(--line) }
.cmsg { margin:0; white-space:pre-wrap; font:var(--text-sm) var(--font-mono); opacity:.9 }
.histlist { max-height:30vh; overflow:auto }
.histlist > .row { margin:0; padding:4px 6px }
.hstack:has(> .select), .select { min-width:0 }
.search-box { flex:1; min-width:0; display:flex; align-items:center; gap:2px; padding:0 3px 0 0; border-radius:var(--radius); border:1px solid var(--line) }
.search-box:focus-within { outline:1px solid var(--ring); outline-offset:-1px }
.search-box > .search { flex:1; min-width:0; font:inherit; font-size:var(--text-sm); padding:3px 8px; color:inherit; background:transparent; border:0; outline:0 }
.search-box > .btn { flex:none; padding:1px 4px; border-color:transparent } .search-box > .btn.primary { background:var(--sel); color:inherit }
.has-dot { position:relative } .has-dot::after { content:''; position:absolute; top:1px; right:1px; width:6px; height:6px; border-radius:var(--radius-pill); background:var(--c-warn) }
.menu-check { flex:none; width:12px }
.select { position:relative; display:inline-flex }
.list-tools > .sort-control { flex:none }
.pane-body .list-tools { position:sticky; top:0; z-index:2; margin:0 calc(-1 * var(--pane-pad)); padding:0 var(--pane-pad) 4px; background:var(--surface) }
.pane-body .list-tools ~ * * { scroll-margin-top:var(--list-tools-h) }
.sort-icon { position:absolute; left:7px; top:50%; transform:translateY(-50%); display:inline-flex; color:var(--dim); pointer-events:none }
.hits { margin:0 0 2px 22px }
.hit { display:flex; gap:6px; padding:1px 8px 1px 4px; cursor:pointer; font-size:var(--text-xs); border-radius:var(--radius-sm) } .hit:hover { background:var(--hover) }
.hit-ln { flex:none; min-width:2.5em; text-align:right; color:var(--dim); font-family:var(--font-mono) }
.hit-text { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:var(--font-mono) }
.hit-text mark { color:inherit; background:var(--hit); border-radius:var(--radius-sm) }
.hits > .hit-more { padding:1px 8px 1px 4px; font-size:var(--text-2xs) }
.select > select { appearance:none; min-width:0; max-width:100%; padding-right:26px; text-overflow:ellipsis }
.select.sort-control > select { padding-left:26px; padding-right:22px }
.select::after { content:''; position:absolute; right:10px; top:50%; width:5px; height:5px; border:solid var(--dim); border-width:0 1.5px 1.5px 0; transform:translateY(-70%) rotate(45deg); pointer-events:none }
.gtools .select { flex:1; min-width:0 } .gtools .select select { width:100% }
.gfoot { flex:none; display:flex; align-items:center; justify-content:space-between; gap:6px; padding:5px 8px; border-top:1px solid var(--line) }
.gtotal { margin-left:auto; font-size:var(--text-xs) }
.gstatus { display:flex; align-items:center; gap:8px; min-width:0; font-size:var(--text-xs) }
.gload { gap:4px; padding:1px 8px 1px 5px; font-size:var(--text-xs); border-color:transparent; background:var(--hover) }
.gload:disabled { cursor:default }
.gload:hover:not(:disabled) { background:var(--sel) }
.scheme-btn { flex:none; display:inline-flex; align-items:center; justify-content:center; line-height:0; padding:3px 6px; border-color:transparent }
.scheme-btn:hover { background:var(--hover) }
.gbar { display:flex; flex-direction:column; gap:4px }
.swatches { display:block; flex:none }
.menu-item[aria-checked="true"] { font-weight:600 } .menu-item .swatches { flex:none }
.repo-folder-bm { flex:none } .repo-folder-bm[aria-pressed="true"] svg { color:var(--c-warn); fill:currentcolor }
`;
