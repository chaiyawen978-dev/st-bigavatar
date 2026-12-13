// 大头像适配 · SillyTavern 扩展
// 把每条消息的角色/用户头像挪到消息正中、放大显示，叠在任意美化主题之上。
(function () {
'use strict';

const VERSION = '1.2.1';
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
// 扩展目录：ST 以 <script type="module"> 加载本文件，用 import.meta.url 算出真实目录（不写死文件夹名）
const baseCandidates = () => {
    const out = [];
    try { out.push(new URL('.', import.meta.url).href.replace(/\/$/, '')); } catch (e) { /* ignore */ }
    try { throw new Error(); } catch (e) {
        const m = String(e.stack || '').match(/((?:https?|file):\/\/[^\s()]+?)\/index\.js/);
        if (m) out.push(m[1]);
    }
    for (const x of document.querySelectorAll('script[src*="third-party"]')) if (/\/index\.js/.test(x.src) && /bigavatar|大头像/i.test(decodeURIComponent(x.src))) out.push(x.src.replace(/\/index\.js.*$/, ''));
    out.push(location.origin + '/scripts/extensions/third-party/st-bigavatar');
    return [...new Set(out.filter(Boolean))];
};
let BASE = baseCandidates()[0] || '';
// 启动时探测一下素材能否加载，不能就换下一个候选目录
function probeBase(done) {
    const list = baseCandidates();
    let i = 0;
    const next = () => {
        if (i >= list.length) { console.warn('[大头像适配] 找不到头像框素材目录', list); return; }
        const b = list[i++], img = new Image();
        img.onload = () => { if (BASE !== b) { BASE = b; done && done(); } };
        img.onerror = next;
        img.src = `${b}/assets/frame01.webp`;
    };
    next();
}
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
// v1.2.1：框不再画在 .avatar::after 上（主题常给头像加 clip-path / mask / overflow:hidden / 隐藏伪元素，会把框整块裁掉）。
// 改成每条消息里一个独立的 <ba-frame> 元素，挂在 .mes 上、按头像实际位置绝对定位，样式全部 inline !important。
function buildFrameCss() { return ''; }
const FRAME_TAG = 'ba-frame';
let frameRaf = 0;
function scheduleFrames() { if (!frameRaf) frameRaf = requestAnimationFrame(() => { frameRaf = 0; layoutFrames(); }); }
function frameStyle(left, top, w, url) {
    const u = String(url).replace(/["\\\n]/g, m => encodeURIComponent(m));
    return [
        'position:absolute', `left:${left.toFixed(1)}px`, `top:${top.toFixed(1)}px`, 'right:auto', 'bottom:auto',
        `width:${w.toFixed(1)}px`, `height:${w.toFixed(1)}px`, 'min-width:0', 'min-height:0', 'max-width:none', 'max-height:none',
        'margin:0', 'padding:0', 'border:0', 'border-radius:0', 'outline:0', 'box-shadow:none', 'box-sizing:border-box',
        `background:url("${u}") center / contain no-repeat transparent`, 'transform:none', 'translate:none', 'rotate:none', 'scale:none',
        'clip-path:none', '-webkit-mask:none', 'mask:none', 'filter:none', 'opacity:1', 'visibility:visible', 'display:block',
        'pointer-events:none', 'z-index:60', 'overflow:visible', 'float:none', 'flex:none', 'order:99', 'content:normal',
    ].map(d => d + ' !important').join(';');
}
function layoutFrames() {
    const chat = document.getElementById('chat');
    if (!chat) return;
    const s = settings(), f = s.frame, bc = document.body.classList;
    const off = !s.enabled || bc.contains('documentstyle') || bc.contains('hideChatAvatars');
    for (const mes of chat.querySelectorAll('.mes')) {
        let ov = null;
        for (const c of mes.children) if (c.tagName === 'BA-FRAME') { ov = c; break; }
        const isUser = mes.getAttribute('is_user') === 'true';
        const role = isUser ? 'user' : 'char';
        const tOk = s.target === 'both' || (s.target === 'user') === isUser;
        const info = (!off && tOk && !mes.classList.contains('smallSysMes')) ? frameInfo(f[role]) : null;
        const av = info && mes.querySelector(':scope > .mesAvatarWrapper > .avatar');
        const r = av && av.getBoundingClientRect();
        if (!r || r.width < 4 || r.height < 4 || getComputedStyle(av).visibility === 'hidden') { if (ov) ov.remove(); continue; }
        if (getComputedStyle(mes).position === 'static') mes.style.setProperty('position', 'relative', 'important');
        const mr = mes.getBoundingClientRect();
        const w = (r.width / (2 * info.hole)) * f.scale / 100;
        const cx = r.left + r.width / 2 - mr.left - mes.clientLeft;
        const cy = r.top + r.width / 2 - mr.top - mes.clientTop; // 竖长头像（原样）时框对齐上方的正方形区域
        const css = frameStyle(cx - w / 2 + f.x, cy - w / 2 + f.y, w, info.url);
        if (!ov) { ov = document.createElement(FRAME_TAG); ov.setAttribute('aria-hidden', 'true'); mes.appendChild(ov); }
        if (ov.__ba !== css) { ov.__ba = css; ov.style.cssText = css; }
    }
}
function watchFrames() {
    const chat = document.getElementById('chat');
    if (!chat || chat.__baWatch) return;
    chat.__baWatch = true;
    new MutationObserver(list => {
        for (const m of list) {
            for (const n of [...m.addedNodes, ...m.removedNodes]) if (n.nodeType === 1 && n.tagName !== 'BA-FRAME') { scheduleFrames(); return; }
        }
    }).observe(chat, { childList: true, subtree: true });
    try { new ResizeObserver(scheduleFrames).observe(chat); } catch (e) { /* ignore */ }
    chat.addEventListener('load', scheduleFrames, true); // 头像图片加载完尺寸会变
    chat.addEventListener('transitionend', scheduleFrames, true);
    window.addEventListener('resize', scheduleFrames);
    new MutationObserver(scheduleFrames).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    setInterval(() => { if (!document.hidden) scheduleFrames(); }, 1500); // 兜底：主题动画 / 其它扩展改了布局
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
    scheduleFrames();
}

// 主题的自定义 CSS 后加进来时，把本扩展的样式挪回最后，避免同优先级被盖掉
let keepLastTimer = 0;
function keepLast() {
    const mo = new MutationObserver(() => {
        const st = document.getElementById(STYLE_ID);
        if (!st || document.head.lastElementChild === st) return;
        clearTimeout(keepLastTimer);
        keepLastTimer = setTimeout(() => { document.head.appendChild(st); scheduleFrames(); }, 50);
    });
    mo.observe(document.head, { childList: true });
}


/* ---------------- 拖动调整 ---------------- */
let dragOn = false;
const syncers = new Set();
const syncUi = () => syncers.forEach(fn => { try { fn(); } catch (e) { console.warn('[大头像适配]', e); } });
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


/* ---------------- 头像框编辑器（设置面板和魔棒弹窗共用） ---------------- */
// 当前角色 / 用户头像，用来做实时预览
function previewAvatar(role) {
    const sel = role === 'user' ? 'true' : 'false';
    const all = document.querySelectorAll(`#chat .mes[is_user="${sel}"]:not(.smallSysMes) .avatar img`);
    for (let i = all.length - 1; i >= 0; i--) if (all[i].getAttribute('src')) return all[i].src;
    try {
        if (role === 'user') {
            const u = document.querySelector('#user_avatar_block .selected img, #user_avatar_block .avatar-container.selected img');
            if (u && u.src) return u.src;
        } else {
            const c = ctx(), ch = c.characters && c.characters[c.characterId];
            if (ch && ch.avatar) return `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar)}`;
        }
    } catch (e) { /* ignore */ }
    return '';
}
function frameEditor(host) {
    if (!host) return;
    host.innerHTML = `
<div class="ba-fe">
  <div class="ba-pv"><div class="ba-pv-stage"><div class="ba-pv-av"><img alt="" class="ba-pv-img"></div><div class="ba-pv-fr"></div></div></div>
  <div class="ba-seg ba-frole"><button type="button" data-r="char" class="ba-on">角色</button><button type="button" data-r="user">用户</button></div>
  <div class="ba-fgrid"></div>
  <label class="ba-fup"><input type="file" accept="image/png,image/webp,image/gif" hidden><i class="fa-solid fa-upload"></i> 上传自己的头像框（透明 PNG）</label>
  <div class="ba-part">
    <div class="ba-line"><span class="ba-pname">框大小</span><b class="ba-fsv"></b></div>
    <div class="ba-axis"><span>大小</span><input type="range" class="ba-fo ba-fs" min="${FRAME_SCALE[0]}" max="${FRAME_SCALE[1]}" step="1"><input type="number" class="ba-fn ba-fsn" min="${FRAME_SCALE[0]}" max="${FRAME_SCALE[1]}" step="1"></div>
    <div class="ba-axis"><span>左右</span><input type="range" class="ba-fo" data-a="x" min="-${OFF}" max="${OFF}" step="1"><input type="number" class="ba-fn" data-a="x" min="-${OFF}" max="${OFF}" step="1"></div>
    <div class="ba-axis"><span>上下</span><input type="range" class="ba-fo" data-a="y" min="-${OFF}" max="${OFF}" step="1"><input type="number" class="ba-fn" data-a="y" min="-${OFF}" max="${OFF}" step="1"></div>
    <button type="button" class="ba-reset ba-freset">重置大小位置</button>
  </div>
</div>`;
    const $ = q => host.querySelector(q);
    let role = 'char', gridKey = '';
    const fgrid = $('.ba-fgrid');
    const preview = () => {
        const v = settings(), f = v.frame, info = frameInfo(f[role]);
        const size = v.size, PV = Math.max(80, ($('.ba-pv').clientHeight || 190) - 20);
        const img = $('.ba-pv-img'), src = previewAvatar(role);
        if (src && img.getAttribute('src') !== src) img.src = src;
        img.style.display = src ? '' : 'none';
        const av = $('.ba-pv-av');
        const rad = v.shape === 'circle' ? '50%' : v.shape === 'rounded' ? `${Math.round(size * 0.16)}px` : '6px';
        av.style.cssText = `width:${size}px;height:${size}px;left:${-size / 2}px;top:${-size / 2}px;border-radius:${rad};`;
        const fr = $('.ba-pv-fr');
        let w = 0;
        if (info) {
            w = (size / (2 * info.hole)) * f.scale / 100;
            fr.style.cssText = frameStyle(-w / 2 + f.x, -w / 2 + f.y, w, info.url);
        } else fr.style.cssText = 'display:none !important';
        const need = Math.max(size, w + 2 * Math.max(Math.abs(f.x), Math.abs(f.y)));
        $('.ba-pv-stage').style.transform = `scale(${Math.min(1, PV / need).toFixed(3)})`;
    };
    const sync = () => {
        if (!host.isConnected) { syncers.delete(sync); return; }
        const v = settings(), f = v.frame, list = allFrames();
        const key = list.map(x => x.id).join('|');
        if (key !== gridKey) {
            gridKey = key;
            const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            fgrid.innerHTML = `<button type="button" class="ba-fitem ba-fnone" data-id="none" title="无"><span>无</span></button>` +
                list.map(x => `<button type="button" class="ba-fitem" data-id="${esc(x.id)}" title="${esc(x.name)}"><img loading="lazy" alt="" src="${esc(x.url)}">${x.custom ? '<i class="ba-fdel" title="删除">×</i>' : ''}<small>${esc(x.name)}</small></button>`).join('');
        }
        host.querySelectorAll('.ba-frole button').forEach(b => b.classList.toggle('ba-on', b.dataset.r === role));
        fgrid.querySelectorAll('.ba-fitem').forEach(b => b.classList.toggle('ba-on', b.dataset.id === f[role]));
        $('.ba-fs').value = f.scale;
        if (document.activeElement !== $('.ba-fsn')) $('.ba-fsn').value = f.scale;
        $('.ba-fsv').textContent = f.scale + '%';
        host.querySelectorAll('.ba-fo[data-a]').forEach(i => { i.value = f[i.dataset.a]; });
        host.querySelectorAll('.ba-fn[data-a]').forEach(i => { if (document.activeElement !== i) i.value = f[i.dataset.a]; });
        preview();
    };
    syncers.add(sync);
    const fset = fn => { fn(settings().frame); settings(); apply(); syncUi(); save(); };
    $('.ba-frole').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { role = b.dataset.r; sync(); } });
    fgrid.addEventListener('click', e => {
        const b = e.target.closest('.ba-fitem'); if (!b) return;
        if (e.target.closest('.ba-fdel')) {
            const v = settings(), id = b.dataset.id;
            v.customFrames = v.customFrames.filter(x => x.id !== id);
            for (const r of ['char', 'user']) if (v.frame[r] === id) v.frame[r] = 'none';
            apply(); syncUi(); save(); return;
        }
        fset(f => { f[role] = b.dataset.id; });
    });
    const fin = $('.ba-fup input');
    fin.addEventListener('change', async () => {
        const file = fin.files && fin.files[0]; fin.value = '';
        if (!file) return;
        try {
            const data = await readFrameFile(file);
            const v = settings(), id = 'custom:' + Date.now().toString(36);
            v.customFrames.push({ id, name: (file.name || '我的框').replace(/\.[^.]+$/, '').slice(0, 20), data, hole: CUSTOM_HOLE });
            v.frame[role] = id;
            apply(); syncUi(); save();
        } catch (err) { try { toastr.error('头像框上传失败：' + err.message); } catch (e) { /* ignore */ } }
    });
    const clampScale = v => Math.min(FRAME_SCALE[1], Math.max(FRAME_SCALE[0], Math.round(Number(v)) || 100));
    $('.ba-fs').addEventListener('input', e => fset(f => { f.scale = clampScale(e.target.value); }));
    $('.ba-fsn').addEventListener('change', e => fset(f => { f.scale = clampScale(e.target.value); }));
    host.querySelectorAll('.ba-fo[data-a]').forEach(i => i.addEventListener('input', () => fset(f => { f[i.dataset.a] = clampOff(i.value); })));
    host.querySelectorAll('.ba-fn[data-a]').forEach(i => i.addEventListener('change', () => fset(f => { f[i.dataset.a] = clampOff(i.value); })));
    $('.ba-freset').addEventListener('click', () => fset(f => { f.scale = 100; f.x = 0; f.y = 0; }));
    const pimg = $('.ba-pv-img');
    pimg.addEventListener('error', () => { pimg.style.display = 'none'; });
    sync();
}

/* ---------------- 魔棒菜单 + 弹窗 ---------------- */
function openPopup() {
    let pop = document.getElementById('ba-pop');
    if (pop) { pop.remove(); }
    pop = document.createElement('div');
    pop.id = 'ba-pop';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = `<div class="ba-pop-head"><b>头像框</b><button type="button" class="ba-pop-x" title="关闭" aria-label="关闭">×</button></div><div class="ba-pop-body"></div>`;
    document.body.appendChild(pop);
    pop.querySelector('.ba-pop-x').addEventListener('click', () => pop.remove());
    frameEditor(pop.querySelector('.ba-pop-body'));
}
function addWandItem() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu) return false;
    if (document.getElementById('ba-wand')) return true;
    const it = document.createElement('div');
    it.id = 'ba-wand';
    it.className = 'list-group-item flex-container flexGap5';
    it.title = '头像框';
    it.innerHTML = '<div class="fa-solid fa-circle-user extensionsMenuExtensionButton"></div><span>头像框</span>';
    it.addEventListener('click', () => { openPopup(); try { menu.style.display = 'none'; } catch (e) { /* ignore */ } });
    menu.appendChild(it);
    return true;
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
    <label class="ba-row ba-switch-row"><span>启用</span><input type="checkbox" class="ba-switch" data-k="enabled"><span class="ba-tog" aria-hidden="true"><span class="ba-knob"></span></span></label>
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
    <label class="ba-row ba-switch-row"><span>名字也居中</span><input type="checkbox" class="ba-switch" data-k="centerName"><span class="ba-tog" aria-hidden="true"><span class="ba-knob"></span></span></label>
    <details class="ba-row ba-group ba-frame-group">
      <summary><span>头像框</span><i class="fa-solid fa-chevron-down ba-chev"></i></summary>
      <div class="ba-group-body ba-fe-host"></div>
    </details>
    <details class="ba-row ba-group">
      <summary><span>位置微调</span><i class="fa-solid fa-chevron-down ba-chev"></i></summary>
      <div class="ba-group-body">
        <label class="ba-switch-row ba-drag-row"><span>拖动调整<small>开启后直接拖最新一条消息里的元素</small></span><input type="checkbox" class="ba-switch ba-dragsw"><span class="ba-tog" aria-hidden="true"><span class="ba-knob"></span></span></label>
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
        box.querySelectorAll('.ba-seg[data-k]').forEach(g => g.querySelectorAll('button').forEach(b => b.classList.toggle('ba-on', b.dataset.v === v[g.dataset.k])));
        box.querySelector('.ba-card').classList.toggle('ba-dis', !v.enabled);
        box.querySelectorAll('input.ba-off, .ba-num').forEach(i => {
            if (document.activeElement === i && i.classList.contains('ba-num')) return;
            i.value = v.offsets[i.dataset.p][i.dataset.a];
        });
        box.querySelectorAll('.ba-part[data-p]').forEach(d => {
            const o = v.offsets[d.dataset.p];
            d.classList.toggle('ba-moved', !!(o.x || o.y));
        });
        box.querySelector('.ba-dragsw').checked = dragOn;
    };
    syncers.add(sync);
    frameEditor(box.querySelector('.ba-fe-host'));
    const set = (k, v) => { settings()[k] = v; settings(); apply(); sync(); save(); };
    box.querySelectorAll('.ba-switch[data-k]').forEach(i => i.addEventListener('change', () => set(i.dataset.k, i.checked)));
    const r = box.querySelector('.ba-range');
    r.addEventListener('input', () => set('size', Number(r.value)));
    box.querySelectorAll('.ba-seg[data-k]').forEach(g => g.addEventListener('click', e => {
        const b = e.target.closest('button'); if (b) set(g.dataset.k, b.dataset.v);
    }));
    const setOff = (p, a, v) => { const o = settings().offsets[p]; o[a] = clampOff(v); apply(); sync(); save(); };
    box.querySelectorAll('input.ba-off').forEach(i => i.addEventListener('input', () => setOff(i.dataset.p, i.dataset.a, i.value)));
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
    sync();
}

/* ---------------- 启动 ---------------- */
function init() {
    apply();
    keepLast();
    ui();
    watchFrames();
    probeBase(() => { apply(); syncUi(); });
    let tries = 0;
    const wand = () => { if (!addWandItem() && ++tries < 40) setTimeout(wand, 500); };
    wand();
    try {
        const { eventSource, eventTypes: E } = ctx();
        if (eventSource && E && E.APP_READY) eventSource.on(E.APP_READY, () => { ui(); watchFrames(); addWandItem(); apply(); });
        // 消息渲染后重新检测一次主题的行内元素，让位置微调对伪元素也生效
        let t = 0;
        const again = () => { clearTimeout(t); t = setTimeout(() => { apply(); syncUi(); }, 120); };
        for (const n of ['CHAT_CHANGED', 'CHARACTER_MESSAGE_RENDERED', 'USER_MESSAGE_RENDERED', 'MORE_MESSAGES_LOADED']) if (E && E[n]) eventSource.on(E[n], again);
    } catch (e) { /* ignore */ }
    window.BigAvatar = { version: VERSION, apply, settings, buildCss, setDrag, layoutFrames, openPopup };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
