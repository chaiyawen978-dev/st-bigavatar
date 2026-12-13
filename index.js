// 大头像适配 · SillyTavern 扩展
// 把每条消息的角色/用户头像挪到消息正中、放大显示，叠在任意美化主题之上。
(function () {
'use strict';

const VERSION = '1.2.0';
const MODULE = 'bigAvatar';
const STYLE_ID = 'ba-style';
const DEFAULTS = { enabled: true, size: 110, shape: 'circle', target: 'both', centerName: true };
const SHAPES = ['circle', 'rounded', 'original'];
const TARGETS = ['both', 'char', 'user'];
const MIN = 60, MAX = 200;
const OFF = 200; // 位置微调范围 ±200px
// 可微调位置的部件：key、名称、拖动时的叫法
const PARTS = [
    ['avatar', '头像'],
    ['avatarDeco', '头像两侧装饰'],
    ['name', '名字'],
    ['deco', '名字装饰 / 主题附加文字'],
    ['time', '时间'],
    ['meta', '楼层·计时·字数（一起）'],
    ['mesid', '楼层号'],
    ['timer', '计时'],
    ['tokens', '字数'],
    ['text', '消息正文'],
    ['header', '整个头部'],
];
const PART_KEYS = PARTS.map(p => p[0]);
const PART_NAME = Object.fromEntries(PARTS);
// 头像框：内置素材（hole = 中间圆洞半径 / 框图宽度，用来对齐头像）
const FRAMES = [
    ['frame01', '笨蛋', 0.2952], ['frame02', '坏坏小猫咪', 0.2721], ['frame03', '气死爸爸', 0.259], ['frame04', '乐乐', 0.2897],
    ['frame05', '让我来', 0.2735], ['frame06', '妈妈生气了', 0.2674], ['frame07', '宠爱一辈子', 0.2701], ['frame08', '叫妈妈', 0.2806],
    ['frame09', '天使用户', 0.3169], ['frame10', '家夫善醋', 0.3061], ['frame11', '艰难学习', 0.2512], ['frame13', '恶魔白玫瑰', 0.3087],
    ['frame14', '恶魔用户', 0.3178], ['frame15', '恶魔用户·银翼', 0.2369], ['frame16', '天使用户·银翼', 0.2405], ['frame17', '魔法研究所-时间幻境', 0.3219],
    ['frame18', '伪证档案', 0.3102], ['frame19', '哥特永昼蝴蝶', 0.3177], ['frame20', 'pipi猫', 0.2514], ['frame22', '小魔仙贝贝', 0.2769],
];
const CUSTOM_HOLE = 0.33;
const FRAME_SCALE = [80, 200];
const BASE = (() => {
    try { throw new Error(); } catch (e) {
        const m = String(e.stack || '').match(/((?:https?|file):\/\/[^\s()]+?)\/index\.js/);
        if (m) return m[1];
    }
    const sc = [...document.querySelectorAll('script[src*="third-party"]')].find(x => /index\.js/.test(x.src) && /bigavatar|大头像/i.test(decodeURIComponent(x.src)));
    return sc ? sc.src.replace(/\/index\.js.*$/, '') : '';
})();
const clampOff = v => Math.min(OFF, Math.max(-OFF, Math.round(Number(v)) || 0));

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
    if (!s.offsets || typeof s.offsets !== 'object') s.offsets = {};
    for (const k of PART_KEYS) {
        const o = s.offsets[k] = (s.offsets[k] && typeof s.offsets[k] === 'object') ? s.offsets[k] : {};
        o.x = clampOff(o.x); o.y = clampOff(o.y);
    }
    const f = s.frame = (s.frame && typeof s.frame === 'object') ? s.frame : {};
    if (typeof f.char !== 'string') f.char = 'none';
    if (typeof f.user !== 'string') f.user = 'none';
    f.scale = Math.min(FRAME_SCALE[1], Math.max(FRAME_SCALE[0], Math.round(Number(f.scale)) || 100));
    f.x = clampOff(f.x); f.y = clampOff(f.y);
    if (!Array.isArray(s.customFrames)) s.customFrames = [];
    return s;
}
// 头像框 id -> { url, hole, name }
function frameInfo(id) {
    if (!id || id === 'none') return null;
    if (id.startsWith('custom:')) {
        const c = settings().customFrames.find(x => x.id === id);
        return c ? { url: c.data, hole: c.hole || CUSTOM_HOLE, name: c.name } : null;
    }
    const b = FRAMES.find(x => x[0] === id);
    return b ? { url: `${BASE}/assets/${b[0]}.webp`, hole: b[2], name: b[1] } : null;
}
function allFrames() {
    return [...FRAMES.map(([id, name]) => ({ id, name, url: `${BASE}/assets/${id}.webp` })),
        ...settings().customFrames.map(c => ({ id: c.id, name: c.name, url: c.data, custom: true }))];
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
    css += buildFrameCss(s, tgt);
    css += buildOffsetCss(s, M);
    return css;
}

/* ---------------- 头像框 ---------------- */
// 框画在 .avatar::after 上，跟着头像大小、头像位置微调一起动；不挡点击
function buildFrameCss(s, tgt) {
    const f = s.frame;
    let css = '';
    for (const [role, attr] of [['char', 'false'], ['user', 'true']]) {
        if (tgt && tgt !== `[is_user="${attr}"]`) continue;
        const info = frameInfo(f[role]);
        if (!info) continue;
        const A = `html body:not(.documentstyle):not(.hideChatAvatars) #chat .mes[is_user="${attr}"]:not(.smallSysMes) > .mesAvatarWrapper > .avatar`;
        const w = (s.size / (2 * info.hole)) * f.scale / 100;
        const url = String(info.url).replace(/["\\\n]/g, m => encodeURIComponent(m));
        css += `
/* 头像框 ${role} */
${A} { overflow: visible !important; }
${A}::after {
    content: '' !important;
    position: absolute !important;
    left: 50% !important; top: 50% !important;
    width: ${w.toFixed(1)}px !important; height: ${w.toFixed(1)}px !important;
    margin: 0 !important; padding: 0 !important; border: 0 !important;
    transform: translate(calc(-50% + ${f.x}px), calc(-50% + ${f.y}px)) !important;
    background: url("${url}") center / contain no-repeat !important;
    pointer-events: none !important;
    z-index: 3 !important;
    display: block !important;
    opacity: 1 !important;
}
`;
    }
    return css;
}
// 上传的框缩小成 ≤640px 的 webp，存在扩展设置里
function readFrameFile(file) {
    return new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onerror = () => rej(fr.error);
        fr.onload = () => {
            const img = new Image();
            img.onerror = () => rej(new Error('图片读取失败'));
            img.onload = () => {
                const side = Math.max(img.width, img.height), k = Math.min(1, 640 / side);
                const c = document.createElement('canvas');
                c.width = c.height = Math.round(side * k);
                const g = c.getContext('2d');
                g.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
                let d = c.toDataURL('image/webp', 0.9);
                if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/png');
                res(d);
            };
            img.src = fr.result;
        };
        fr.readAsDataURL(file);
    });
}

/* ---------------- 位置微调 ---------------- */
// 每个部件对应的选择器（相对于 .mes）。伪元素单独列出。
function partSelectors() {
    const CH = '> .mes_block > .ch_name';
    const NB = `${CH} > :first-child > .flex-container`;
    const W = '> .mesAvatarWrapper';
    return {
        header: { el: [W, CH] },
        avatar: { el: [`${W} > .avatar`] },
        avatarDeco: {
            el: [`${W} > :not(.avatar):not(.mesIDDisplay):not(.mes_timer):not(.tokenCounterDisplay)`],
            ps: [W],
        },
        name: { el: [`${NB} > .name_text`] },
        deco: {
            el: [`${NB} > :not(.name_text):not(.timestamp):not(.mes_ghost)`, `${CH} > :not(:first-child):not(.mes_buttons):not(.mes_edit_buttons)`],
            ps: [CH, `${CH} > :first-child`, NB, `${NB} > .name_text`],
        },
        time: { el: [`${NB} > .timestamp`] },
        mesid: { el: [`${W} > .mesIDDisplay`] },
        timer: { el: [`${W} > .mes_timer`] },
        tokens: { el: [`${W} > .tokenCounterDisplay`] },
        text: { el: ['> .mes_block > .mes_text'] },
    };
}
const joinSel = (M, sub) => `${M} ${sub}`;
// 行内元素（含伪元素）不吃 translate，需要时改成 inline-block
const inlineSeen = new Set(); // 记住原本是行内的，避免加了 inline-block 之后又判断回去
function isInline(host, sub, pseudo) {
    const key = sub + (pseudo || '');
    if (inlineSeen.has(key)) return true;
    try {
        const cs = getComputedStyle(host, pseudo || null);
        if (pseudo && (cs.content === 'none' || cs.content === 'normal')) return false;
        if (cs.display === 'inline') { inlineSeen.add(key); return true; }
        return false;
    } catch (e) { return false; }
}
function buildOffsetCss(s, M) {
    const O = s.offsets;
    const SEL = partSelectors();
    const val = k => {
        let x = O[k].x, y = O[k].y;
        if (k === 'mesid' || k === 'timer' || k === 'tokens') { x += O.meta.x; y += O.meta.y; }
        return { x, y };
    };
    const chat = document.getElementById('chat');
    let css = '\n/* 位置微调 */\n';
    for (const k of Object.keys(SEL)) {
        const { x, y } = val(k);
        if (!x && !y) continue;
        const t = `translate: ${x}px ${y}px !important;`;
        const def = SEL[k];
        const els = (def.el || []).map(sub => joinSel(M, sub));
        if (els.length) {
            css += `${els.join(',\n')} { ${t} }\n`;
            for (const sub of def.el) {
                let host = null;
                try { host = chat && chat.querySelector(`.mes:not(.smallSysMes) ${sub}`); } catch (e) { /* ignore */ }
                if (host && isInline(host, sub)) css += `${joinSel(M, sub)} { display: inline-block !important; }\n`;
            }
        }
        for (const sub of def.ps || []) {
            const base = joinSel(M, sub);
            css += `${base}::before, ${base}::after { ${t} }\n`;
            let host = null;
            try { host = chat && chat.querySelector(`.mes:not(.smallSysMes) ${sub}`); } catch (e) { /* ignore */ }
            if (host) for (const pe of ['::before', '::after']) if (isInline(host, sub, pe)) css += `${base}${pe} { display: inline-block !important; }\n`;
        }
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


/* ---------------- 拖动调整 ---------------- */
let dragOn = false;
let syncUi = () => {};
let pill = null, dragMes = null, drag = null, chatMo = null, rafId = 0;

// 最新一条（且是本扩展作用对象的）消息
function latestMes() {
    const s = settings();
    const sel = s.target === 'char' ? '[is_user="false"]' : s.target === 'user' ? '[is_user="true"]' : '';
    const all = document.querySelectorAll(`#chat .mes${sel}:not(.smallSysMes)`);
    return all[all.length - 1] || null;
}
function markMes() {
    const m = latestMes();
    if (m === dragMes) return;
    if (dragMes) dragMes.classList.remove('ba-drag-mes');
    dragMes = m;
    if (dragMes) dragMes.classList.add('ba-drag-mes');
}
const inRect = (r, x, y, pad = 1) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
// 点是否落在元素自己的文字/子元素上（落在空白处就当作点到了它的 ::before / ::after）
function overOwnContent(el, x, y) {
    for (const n of el.childNodes) {
        let rects = [];
        if (n.nodeType === 3) { if (!n.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(n); rects = r.getClientRects(); }
        else if (n.nodeType === 1) rects = n.getClientRects();
        for (const r of rects) if (inRect(r, x, y)) return true;
    }
    return false;
}
function hitPart(t, x, y) {
    if (!t || !t.closest) return null;
    if (t.closest('.mes_buttons, .mes_edit_buttons, .swipe_left, .swipe_right, .swipeRightBlock, .del_checkbox')) return null;
    let e;
    if (t.closest('.avatar')) return { k: 'avatar', el: t.closest('.avatar') };
    if ((e = t.closest('.mesIDDisplay'))) return { k: 'mesid', el: e };
    if ((e = t.closest('.mes_timer'))) return { k: 'timer', el: e };
    if ((e = t.closest('.tokenCounterDisplay'))) return { k: 'tokens', el: e };
    if ((e = t.closest('.ch_name .timestamp'))) return { k: 'time', el: e };
    if ((e = t.closest('.ch_name .name_text'))) return { k: overOwnContent(e, x, y) ? 'name' : 'deco', el: e };
    if ((e = t.closest('.mes_block > .mes_text'))) return { k: 'text', el: e };
    if ((e = t.closest('.ch_name'))) return { k: 'deco', el: t };
    if ((e = t.closest('.mesAvatarWrapper'))) return { k: 'avatarDeco', el: e };
    return { k: 'header', el: t.closest('.mes_block') || t };
}
function showPill(text) {
    if (!pill) return;
    pill.querySelector('.ba-pill-tip').textContent = text || '拖动元素调整位置';
}
function onDown(ev) {
    if (!dragOn || drag) return;
    if (ev.target.closest && ev.target.closest('#ba-pill')) return;
    markMes();
    if (!dragMes || !dragMes.contains(ev.target)) return;
    ev.preventDefault(); ev.stopPropagation();
    const h = hitPart(ev.target, ev.clientX, ev.clientY);
    if (!h) return;
    const o = settings().offsets[h.k];
    drag = { id: ev.pointerId, k: h.k, el: h.el, sx: ev.clientX, sy: ev.clientY, ox: o.x, oy: o.y };
    h.el.classList.add('ba-drag-hl');
    showPill(`${PART_NAME[h.k]}  ${o.x}, ${o.y}`);
}
function onMove(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    ev.preventDefault(); ev.stopPropagation();
    const o = settings().offsets[drag.k];
    o.x = clampOff(drag.ox + ev.clientX - drag.sx);
    o.y = clampOff(drag.oy + ev.clientY - drag.sy);
    showPill(`${PART_NAME[drag.k]}  ${o.x}, ${o.y}`);
    if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; apply(); });
}
function onUp(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    ev.preventDefault(); ev.stopPropagation();
    drag.el.classList.remove('ba-drag-hl');
    drag = null;
    apply(); save(); syncUi();
}
// 拖动模式下，最新消息里的点击 / 触摸不交给酒馆（避免误触按钮、放大头像、滑动翻页）
function swallow(ev) {
    if (!dragOn || !dragMes || !dragMes.contains(ev.target)) return;
    if (ev.target.closest && ev.target.closest('#ba-pill')) return;
    if (ev.type === 'click' || ev.type === 'touchmove' || ev.type === 'dblclick') ev.preventDefault();
    ev.stopPropagation();
}
const SWALLOW = ['click', 'dblclick', 'mousedown', 'mouseup', 'touchstart', 'touchmove', 'touchend', 'contextmenu'];
function setDrag(on) {
    on = !!on;
    if (on === dragOn) { syncUi(); return; }
    dragOn = on;
    document.body.classList.toggle('ba-drag', on);
    if (on) {
        markMes();
        document.addEventListener('pointerdown', onDown, true);
        document.addEventListener('pointermove', onMove, true);
        document.addEventListener('pointerup', onUp, true);
        document.addEventListener('pointercancel', onUp, true);
        SWALLOW.forEach(t => document.addEventListener(t, swallow, { capture: true, passive: false }));
        pill = document.createElement('div');
        pill.id = 'ba-pill';
        pill.innerHTML = '<span class="ba-pill-tip"></span><button type="button">完成</button>';
        pill.querySelector('button').addEventListener('click', () => setDrag(false));
        document.body.appendChild(pill);
        showPill();
        const chat = document.getElementById('chat');
        if (chat) {
            chatMo = new MutationObserver(markMes);
            chatMo.observe(chat, { childList: true });
        }
        // 关掉盖住聊天的扩展抽屉，滚到最新消息
        const host = document.getElementById('ba-settings');
        const drawer = host && host.closest('.drawer-content.openDrawer');
        if (drawer) {
            const tg = drawer.parentElement && drawer.parentElement.querySelector('.drawer-toggle');
            if (tg) tg.click();
        }
        if (dragMes) setTimeout(() => dragMes && dragMes.scrollIntoView({ block: 'center' }), 50);
    } else {
        document.removeEventListener('pointerdown', onDown, true);
        document.removeEventListener('pointermove', onMove, true);
        document.removeEventListener('pointerup', onUp, true);
        document.removeEventListener('pointercancel', onUp, true);
        SWALLOW.forEach(t => document.removeEventListener(t, swallow, { capture: true }));
        if (drag) { drag.el.classList.remove('ba-drag-hl'); drag = null; }
        if (pill) { pill.remove(); pill = null; }
        if (chatMo) { chatMo.disconnect(); chatMo = null; }
        if (dragMes) { dragMes.classList.remove('ba-drag-mes'); dragMes = null; }
        save();
    }
    syncUi();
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
    <details class="ba-row ba-group ba-frame-group">
      <summary><span>头像框</span><i class="fa-solid fa-chevron-down ba-chev"></i></summary>
      <div class="ba-group-body">
        <div class="ba-seg ba-frole"><button type="button" data-r="char" class="ba-on">角色的框</button><button type="button" data-r="user">用户的框</button></div>
        <div class="ba-fgrid"></div>
        <label class="ba-fup"><input type="file" accept="image/png,image/webp,image/gif" hidden><i class="fa-solid fa-upload"></i> 上传自己的头像框（透明 PNG）</label>
        <div class="ba-part">
          <div class="ba-line"><span class="ba-pname">框大小</span><b class="ba-fsv"></b></div>
          <input type="range" class="ba-range ba-fs" min="${FRAME_SCALE[0]}" max="${FRAME_SCALE[1]}" step="1">
          <div class="ba-axis"><span>左右</span><input type="range" class="ba-fo" data-a="x" min="-${OFF}" max="${OFF}" step="1"><input type="number" class="ba-fn" data-a="x" min="-${OFF}" max="${OFF}" step="1"></div>
          <div class="ba-axis"><span>上下</span><input type="range" class="ba-fo" data-a="y" min="-${OFF}" max="${OFF}" step="1"><input type="number" class="ba-fn" data-a="y" min="-${OFF}" max="${OFF}" step="1"></div>
          <button type="button" class="ba-reset ba-freset">重置大小位置</button>
        </div>
      </div>
    </details>
    <details class="ba-row ba-group">
      <summary><span>位置微调</span><i class="fa-solid fa-chevron-down ba-chev"></i></summary>
      <div class="ba-group-body">
        <label class="ba-switch-row ba-drag-row"><span>拖动调整<small>开启后直接拖最新一条消息里的元素</small></span><input type="checkbox" class="ba-switch ba-dragsw"></label>
        ${PARTS.map(([k, n]) => `
        <div class="ba-part" data-p="${k}">
          <div class="ba-line"><span class="ba-pname">${n}</span><button type="button" class="ba-reset" data-p="${k}">重置</button></div>
          <div class="ba-axis"><span>左右</span><input type="range" class="ba-off" data-p="${k}" data-a="x" min="-${OFF}" max="${OFF}" step="1"><input type="number" class="ba-num" data-p="${k}" data-a="x" min="-${OFF}" max="${OFF}" step="1"></div>
          <div class="ba-axis"><span>上下</span><input type="range" class="ba-off" data-p="${k}" data-a="y" min="-${OFF}" max="${OFF}" step="1"><input type="number" class="ba-num" data-p="${k}" data-a="y" min="-${OFF}" max="${OFF}" step="1"></div>
        </div>`).join('')}
        <button type="button" class="ba-reset-all">全部重置</button>
      </div>
    </details>
    <div class="ba-foot">v${VERSION}</div>
  </div>
</div>`;
    host.appendChild(box);

    const sync = () => {
        const v = settings();
        box.querySelectorAll('.ba-switch[data-k]').forEach(i => { i.checked = !!v[i.dataset.k]; });
        const r = box.querySelector('.ba-range'); r.value = v.size;
        box.querySelector('.ba-val').textContent = v.size + 'px';
        box.querySelectorAll('.ba-seg').forEach(g => g.querySelectorAll('button').forEach(b => b.classList.toggle('ba-on', b.dataset.v === v[g.dataset.k])));
        box.querySelector('.ba-card').classList.toggle('ba-off', !v.enabled);
        box.querySelectorAll('.ba-off, .ba-num').forEach(i => {
            if (document.activeElement === i && i.classList.contains('ba-num')) return;
            i.value = v.offsets[i.dataset.p][i.dataset.a];
        });
        box.querySelectorAll('.ba-part[data-p]').forEach(d => {
            const o = v.offsets[d.dataset.p];
            d.classList.toggle('ba-moved', !!(o.x || o.y));
        });
        box.querySelector('.ba-dragsw').checked = dragOn;
        syncFrames();
    };
    let frole = 'char';
    const fgrid = box.querySelector('.ba-fgrid');
    let gridKey = '';
    const syncFrames = () => {
        const v = settings(), f = v.frame, list = allFrames();
        const key = list.map(x => x.id).join('|');
        if (key !== gridKey) {
            gridKey = key;
            fgrid.innerHTML = `<button type="button" class="ba-fitem ba-fnone" data-id="none" title="无"><span>无</span></button>` +
                list.map(x => `<button type="button" class="ba-fitem" data-id="${x.id}" title="${x.name}"><img loading="lazy" alt="" src="${x.url}">${x.custom ? '<i class="ba-fdel" title="删除">×</i>' : ''}<small>${x.name}</small></button>`).join('');
        }
        box.querySelectorAll('.ba-frole button').forEach(b => b.classList.toggle('ba-on', b.dataset.r === frole));
        fgrid.querySelectorAll('.ba-fitem').forEach(b => b.classList.toggle('ba-on', b.dataset.id === f[frole]));
        box.querySelector('.ba-fs').value = f.scale;
        box.querySelector('.ba-fsv').textContent = f.scale + '%';
        box.querySelectorAll('.ba-fo').forEach(i => { i.value = f[i.dataset.a]; });
        box.querySelectorAll('.ba-fn').forEach(i => { if (document.activeElement !== i) i.value = f[i.dataset.a]; });
    };
    syncUi = sync;
    const set = (k, v) => { settings()[k] = v; settings(); apply(); sync(); save(); };
    box.querySelectorAll('.ba-switch[data-k]').forEach(i => i.addEventListener('change', () => set(i.dataset.k, i.checked)));
    const r = box.querySelector('.ba-range');
    r.addEventListener('input', () => set('size', Number(r.value)));
    box.querySelectorAll('.ba-seg').forEach(g => g.addEventListener('click', e => {
        const b = e.target.closest('button'); if (b) set(g.dataset.k, b.dataset.v);
    }));
    const setOff = (p, a, v) => { const o = settings().offsets[p]; o[a] = clampOff(v); apply(); sync(); save(); };
    box.querySelectorAll('.ba-off').forEach(i => i.addEventListener('input', () => setOff(i.dataset.p, i.dataset.a, i.value)));
    box.querySelectorAll('.ba-num').forEach(i => {
        i.addEventListener('input', () => { if (i.value !== '' && i.value !== '-') setOff(i.dataset.p, i.dataset.a, i.value); });
        i.addEventListener('change', () => { setOff(i.dataset.p, i.dataset.a, i.value); i.value = settings().offsets[i.dataset.p][i.dataset.a]; });
    });
    box.querySelectorAll('.ba-reset').forEach(b => b.addEventListener('click', () => {
        settings().offsets[b.dataset.p] = { x: 0, y: 0 }; settings(); apply(); sync(); save();
    }));
    box.querySelector('.ba-reset-all').addEventListener('click', () => {
        const v = settings(); for (const k of PART_KEYS) v.offsets[k] = { x: 0, y: 0 }; apply(); sync(); save();
    });
    box.querySelector('.ba-dragsw').addEventListener('change', e => setDrag(e.target.checked));
    // 头像框
    const fset = (fn) => { fn(settings().frame); settings(); apply(); sync(); save(); };
    box.querySelector('.ba-frole').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { frole = b.dataset.r; sync(); } });
    fgrid.addEventListener('click', e => {
        const del = e.target.closest('.ba-fdel');
        const b = e.target.closest('.ba-fitem'); if (!b) return;
        if (del) {
            const v = settings(), id = b.dataset.id;
            v.customFrames = v.customFrames.filter(x => x.id !== id);
            for (const r of ['char', 'user']) if (v.frame[r] === id) v.frame[r] = 'none';
            apply(); sync(); save(); return;
        }
        fset(f => { f[frole] = b.dataset.id; });
    });
    const fin = box.querySelector('.ba-fup input');
    fin.addEventListener('change', async () => {
        const file = fin.files && fin.files[0]; fin.value = '';
        if (!file) return;
        try {
            const data = await readFrameFile(file);
            const v = settings(), id = 'custom:' + Date.now().toString(36);
            v.customFrames.push({ id, name: (file.name || '我的框').replace(/\.[^.]+$/, '').slice(0, 20), data, hole: CUSTOM_HOLE });
            v.frame[frole] = id;
            apply(); sync(); save();
        } catch (err) { try { toastr.error('头像框上传失败：' + err.message); } catch (e) { /* ignore */ } }
    });
    const fs = box.querySelector('.ba-fs');
    fs.addEventListener('input', () => fset(f => { f.scale = Number(fs.value); }));
    box.querySelectorAll('.ba-fo').forEach(i => i.addEventListener('input', () => fset(f => { f[i.dataset.a] = clampOff(i.value); })));
    box.querySelectorAll('.ba-fn').forEach(i => i.addEventListener('change', () => fset(f => { f[i.dataset.a] = clampOff(i.value); })));
    box.querySelector('.ba-freset').addEventListener('click', () => fset(f => { f.scale = 100; f.x = 0; f.y = 0; }));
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
        // 消息渲染后重新检测一次主题的行内元素，让位置微调对伪元素也生效
        let t = 0;
        const again = () => { clearTimeout(t); t = setTimeout(apply, 120); };
        for (const n of ['CHAT_CHANGED', 'CHARACTER_MESSAGE_RENDERED', 'USER_MESSAGE_RENDERED', 'MORE_MESSAGES_LOADED']) if (E && E[n]) eventSource.on(E[n], again);
    } catch (e) { /* ignore */ }
    window.BigAvatar = { version: VERSION, apply, settings, buildCss, setDrag };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
