// 大头像适配 · SillyTavern 扩展
// 把每条消息的角色/用户头像挪到消息正中、放大显示，叠在任意美化主题之上。
(function () {
'use strict';

const VERSION = '1.0.0';
const MODULE = 'bigAvatar';
const STYLE_ID = 'ba-style';
const DEFAULTS = { enabled: true, size: 110, shape: 'circle', target: 'both', centerName: true };
const SHAPES = ['circle', 'rounded', 'original'];
const TARGETS = ['both', 'char', 'user'];
const MIN = 60, MAX = 200;

const ctx = () => { try { return (window.SillyTavern && window.SillyTavern.getContext && window.SillyTavern.getContext()) || {}; } catch (e) { return {}; } };
let _local = null;

function settings() {
    const c = ctx();
    const es = c.extensionSettings || window.extension_settings || (_local = _local || {});
    const s = es[MODULE] = es[MODULE] || {};
    for (const k of Object.keys(DEFAULTS)) if (s[k] === undefined) s[k] = DEFAULTS[k];
    s.enabled = !!s.enabled;
    s.centerName = !!s.centerName;
    s.size = Math.min(MAX, Math.max(MIN, Math.round(Number(s.size)) || DEFAULTS.size));
    if (!SHAPES.includes(s.shape)) s.shape = DEFAULTS.shape;
    if (!TARGETS.includes(s.target)) s.target = DEFAULTS.target;
    return s;
}
const save = () => { try { ctx().saveSettingsDebounced(); } catch (e) { /* ignore */ } };

/* ---------------- 生成样式 ---------------- */
function buildCss(s) {
    if (!s.enabled) return '';
    const tgt = s.target === 'char' ? '[is_user="false"]' : s.target === 'user' ? '[is_user="true"]' : '';
    // 高优先级：html + body + 2 个 :not + #chat + .mes + 属性
    const M = `html body:not(.documentstyle):not(.hideChatAvatars) #chat .mes${tgt}:not(.smallSysMes)`;
    const W = `${M} > .mesAvatarWrapper`;
    const A = `${W} > .avatar`;
    const I = `${A} img`;
    const size = `${s.size}px`;
    let radius = '';
    if (s.shape === 'circle') radius = '50%';
    else if (s.shape === 'rounded') radius = `${Math.round(s.size * 0.16)}px`;
    // 原样：不动圆角；大头像模式下保持酒馆原本的竖长比例
    const h = s.shape === 'original'
        ? `var(--ba-h, ${size})`
        : size;
    const r = radius ? `border-radius: ${radius} !important;` : '';
    const imp = (k, v) => `${k}: ${v} !important;`;

    let css = `
/* 大头像适配 ${VERSION} */
${M} {
    ${imp('display', 'flex')}
    ${imp('flex-flow', 'row wrap')}
    ${imp('align-items', 'flex-start')}
    ${imp('justify-content', 'center')}
    --ba-size: ${size};
}
html body.big-avatars:not(.documentstyle):not(.hideChatAvatars) #chat .mes${tgt}:not(.smallSysMes) {
    --ba-h: calc(${size} * var(--big-avatar-height-factor, 1.8) / var(--big-avatar-width-factor, 1.2));
}
${W} {
    ${imp('position', 'relative')}
    ${imp('inset', 'auto')}
    ${imp('transform', 'none')}
    ${imp('float', 'none')}
    ${imp('order', '0')}
    ${imp('flex', '0 0 100%')}
    ${imp('width', '100%')}
    ${imp('max-width', '100%')}
    ${imp('min-width', '0')}
    ${imp('height', 'auto')}
    ${imp('min-height', '0')}
    ${imp('margin', '0 0 6px 0')}
    ${imp('padding', '4px 0 0 0')}
    ${imp('display', 'flex')}
    ${imp('flex-flow', 'row wrap')}
    ${imp('justify-content', 'center')}
    ${imp('align-items', 'center')}
    ${imp('column-gap', '8px')}
    ${imp('row-gap', '2px')}
    ${imp('text-align', 'center')}
    ${imp('box-sizing', 'border-box')}
    ${imp('overflow', 'visible')}
}
${A} {
    ${imp('position', 'relative')}
    ${imp('inset', 'auto')}
    ${imp('transform', 'none')}
    ${imp('float', 'none')}
    ${imp('display', 'flex')}
    ${imp('align-items', 'center')}
    ${imp('justify-content', 'center')}
    ${imp('flex', '0 0 auto')}
    ${imp('width', size)}
    ${imp('min-width', size)}
    ${imp('max-width', size)}
    ${imp('height', h)}
    ${imp('min-height', h)}
    ${imp('max-height', h)}
    ${imp('margin', `0 calc(50% - ${s.size / 2}px)`)}
    ${imp('padding', '0')}
    ${imp('overflow', 'hidden')}
    ${imp('box-sizing', 'border-box')}
    ${r}
}
${I} {
    ${imp('position', 'static')}
    ${imp('transform', 'none')}
    ${imp('display', 'block')}
    ${imp('width', '100%')}
    ${imp('height', '100%')}
    ${imp('min-width', '0')}
    ${imp('min-height', '0')}
    ${imp('max-width', 'none')}
    ${imp('max-height', 'none')}
    ${imp('margin', '0')}
    ${imp('object-fit', 'cover')}
    ${imp('object-position', 'center top')}
    ${imp('aspect-ratio', 'auto')}
    ${imp('box-sizing', 'border-box')}
    ${r}
}
${W} > .mesIDDisplay,
${W} > .mes_timer,
${W} > .tokenCounterDisplay {
    ${imp('position', 'static')}
    ${imp('transform', 'none')}
    ${imp('flex', '0 0 auto')}
    ${imp('margin', '0')}
    ${imp('padding', '0')}
    ${imp('width', 'auto')}
    ${imp('text-align', 'center')}
    ${imp('font-size', '0.75em')}
    ${imp('line-height', '1.4')}
}
${M} > .mes_block {
    ${imp('position', 'relative')}
    ${imp('inset', 'auto')}
    ${imp('transform', 'none')}
    ${imp('order', '1')}
    ${imp('flex', '1 1 100%')}
    ${imp('width', '100%')}
    ${imp('max-width', '100%')}
    ${imp('min-width', '0')}
    ${imp('margin-left', '0')}
    ${imp('margin-right', '0')}
    ${imp('box-sizing', 'border-box')}
}
${M} > .swipeRightBlock { ${imp('order', '2')} }
${M}.last_mes > .mesAvatarWrapper { ${imp('padding-bottom', '0')} }
${M}.last_mes > .mes_block { ${imp('padding-bottom', 'calc(var(--swipeCounterHeight, 15px) + var(--swipeCounterMargin, 5px) + 12px)')} }
`;
    if (s.centerName) {
        const C = `${M} > .mes_block > .ch_name`;
        css += `
${C} {
    ${imp('display', 'grid')}
    ${imp('grid-template-columns', '1fr auto 1fr')}
    ${imp('align-items', 'center')}
    ${imp('column-gap', '6px')}
    ${imp('width', '100%')}
    ${imp('text-align', 'center')}
}
${C} > :first-child {
    ${imp('grid-column', '2')}
    ${imp('grid-row', '1')}
    ${imp('justify-content', 'center')}
    ${imp('min-width', '0')}
    ${imp('max-width', '100%')}
    ${imp('margin-left', '0')}
    ${imp('margin-right', '0')}
}
${C} > :first-child > .flex-container { ${imp('justify-content', 'center')} ${imp('flex-wrap', 'wrap')} }
${C} > .mes_buttons,
${C} > .mes_edit_buttons {
    ${imp('grid-column', '3')}
    ${imp('grid-row', '1')}
    ${imp('justify-self', 'end')}
}
/* 编辑中 / 展开更多按钮时，按钮变宽，名字行退回普通排布，避免重叠 */
${M}:is(:has(.edit_textarea), :has(.extraMesButtons.visible)) > .mes_block > .ch_name { ${imp('display', 'flex')} }
${M}:is(:has(.edit_textarea), :has(.extraMesButtons.visible)) > .mes_block > .ch_name > :first-child { ${imp('justify-content', 'flex-start')} }
`;
    }
    return css;
}

function styleEl() {
    let st = document.getElementById(STYLE_ID);
    if (!st) { st = document.createElement('style'); st.id = STYLE_ID; }
    if (st.parentNode !== document.head || document.head.lastElementChild !== st) document.head.appendChild(st);
    return st;
}
function apply() {
    const s = settings();
    styleEl().textContent = buildCss(s);
    document.body.classList.toggle('ba-on', s.enabled);
}

// 主题的自定义 CSS 后加进来时，把本扩展的样式挪回最后，避免同优先级被盖掉
let keepLastTimer = 0;
function keepLast() {
    const mo = new MutationObserver(() => {
        const st = document.getElementById(STYLE_ID);
        if (!st || document.head.lastElementChild === st) return;
        clearTimeout(keepLastTimer);
        keepLastTimer = setTimeout(() => document.head.appendChild(st), 50);
    });
    mo.observe(document.head, { childList: true });
}

/* ---------------- 设置面板 ---------------- */
function ui() {
    if (document.getElementById('ba-settings')) return;
    const host = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
    if (!host) return;
    const s = settings();
    const box = document.createElement('div');
    box.id = 'ba-settings';
    box.className = 'inline-drawer';
    box.innerHTML = `
<div class="inline-drawer-toggle inline-drawer-header"><b>大头像适配</b><div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div></div>
<div class="inline-drawer-content">
  <div class="ba-card">
    <label class="ba-row ba-switch-row"><span>启用</span><input type="checkbox" class="ba-switch" data-k="enabled"></label>
    <div class="ba-row ba-col">
      <div class="ba-line"><span>头像大小</span><b class="ba-val"></b></div>
      <input type="range" class="ba-range" data-k="size" min="${MIN}" max="${MAX}" step="1">
    </div>
    <div class="ba-row ba-col">
      <span>形状</span>
      <div class="ba-seg" data-k="shape">
        <button type="button" data-v="circle">圆形</button><button type="button" data-v="rounded">圆角方形</button><button type="button" data-v="original">原样</button>
      </div>
    </div>
    <div class="ba-row ba-col">
      <span>作用于</span>
      <div class="ba-seg" data-k="target">
        <button type="button" data-v="char">角色</button><button type="button" data-v="user">用户</button><button type="button" data-v="both">两者</button>
      </div>
    </div>
    <label class="ba-row ba-switch-row"><span>名字也居中</span><input type="checkbox" class="ba-switch" data-k="centerName"></label>
    <div class="ba-foot">v${VERSION}</div>
  </div>
</div>`;
    host.appendChild(box);

    const sync = () => {
        const v = settings();
        box.querySelectorAll('.ba-switch').forEach(i => { i.checked = !!v[i.dataset.k]; });
        const r = box.querySelector('.ba-range'); r.value = v.size;
        box.querySelector('.ba-val').textContent = v.size + 'px';
        box.querySelectorAll('.ba-seg').forEach(g => g.querySelectorAll('button').forEach(b => b.classList.toggle('ba-on', b.dataset.v === v[g.dataset.k])));
        box.querySelector('.ba-card').classList.toggle('ba-off', !v.enabled);
    };
    const set = (k, v) => { settings()[k] = v; settings(); apply(); sync(); save(); };
    box.querySelectorAll('.ba-switch').forEach(i => i.addEventListener('change', () => set(i.dataset.k, i.checked)));
    const r = box.querySelector('.ba-range');
    r.addEventListener('input', () => set('size', Number(r.value)));
    box.querySelectorAll('.ba-seg').forEach(g => g.addEventListener('click', e => {
        const b = e.target.closest('button'); if (b) set(g.dataset.k, b.dataset.v);
    }));
    sync();
}

/* ---------------- 启动 ---------------- */
function init() {
    apply();
    keepLast();
    ui();
    try {
        const { eventSource, eventTypes: E } = ctx();
        if (eventSource && E && E.APP_READY) eventSource.on(E.APP_READY, () => { ui(); apply(); });
    } catch (e) { /* ignore */ }
    window.BigAvatar = { version: VERSION, apply, settings, buildCss };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
