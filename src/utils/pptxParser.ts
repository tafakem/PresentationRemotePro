import JSZip from 'jszip';
import type { SlideAsset } from '../types/presentation';
import { canvasToSlideUrls } from './slideImageHelper';

type ThemeColors = Record<string, string>;

const DEFAULT_THEME_COLORS: ThemeColors = {
  dk1: '#000000',
  lt1: '#FFFFFF',
  dk2: '#1F497D',
  lt2: '#EEECE1',
  tx1: '#000000',
  bg1: '#FFFFFF',
  tx2: '#1F497D',
  bg2: '#EEECE1',
  accent1: '#4F81BD',
  accent2: '#C0504D',
  accent3: '#9BBB59',
  accent4: '#8064A2',
  accent5: '#4BACC6',
  accent6: '#F79646',
  hlink: '#0000FF',
  folHlink: '#800080',
};

function parseXml(xmlStr: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(xmlStr, 'application/xml');
}

function getElementsByLocalName(root: Element | Document, localName: string): Element[] {
  const result: Element[] = [];
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) {
      result.push(all[i]);
    }
  }
  return result;
}

function getDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
  const result: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.localName === localName) {
      result.push(child);
    }
  }
  return result;
}

function getFirstDescendant(parent: Element | Document, localName: string): Element | null {
  const all = parent.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) {
      return all[i];
    }
  }
  return null;
}

function resolveZipPath(baseFile: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = baseFile.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') {
      parts.pop();
    } else if (seg && seg !== '.') {
      parts.push(seg);
    }
  }
  return parts.join('/');
}

async function readZipText(zip: JSZip, filePath: string): Promise<string | null> {
  const file = zip.file(filePath);
  if (!file) return null;
  return file.async('string');
}

async function parseRels(zip: JSZip, ownerPath: string): Promise<Map<string, { target: string; type: string }>> {
  const map = new Map<string, { target: string; type: string }>();
  const idx = ownerPath.lastIndexOf('/');
  const dir = idx >= 0 ? ownerPath.slice(0, idx + 1) : '';
  const name = idx >= 0 ? ownerPath.slice(idx + 1) : ownerPath;
  const relsPath = `${dir}_rels/${name}.rels`;
  const xml = await readZipText(zip, relsPath);
  if (!xml) return map;
  const doc = parseXml(xml);
  const rels = getElementsByLocalName(doc, 'Relationship');
  for (const rel of rels) {
    const id = rel.getAttribute('Id') || '';
    const target = rel.getAttribute('Target') || '';
    const type = rel.getAttribute('Type') || '';
    if (id && target) {
      map.set(id, {
        target: resolveZipPath(ownerPath, target),
        type,
      });
    }
  }
  return map;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function applyColorModifiers(hex: string, colorEl: Element): string {
  let [r, g, b] = hexToRgb(hex);
  let alpha = 1;

  for (let i = 0; i < colorEl.children.length; i++) {
    const mod = colorEl.children[i];
    const valAttr = mod.getAttribute('val');
    const val = valAttr ? Number(valAttr) / 100000 : 0;

    switch (mod.localName) {
      case 'alpha':
        alpha = Math.max(0, Math.min(1, val));
        break;
      case 'lumMod':
        r *= val;
        g *= val;
        b *= val;
        break;
      case 'lumOff':
        r += 255 * val;
        g += 255 * val;
        b += 255 * val;
        break;
      case 'tint':
        r = r + (255 - r) * (1 - val);
        g = g + (255 - g) * (1 - val);
        b = b + (255 - b) * (1 - val);
        break;
      case 'shade':
        r *= val;
        g *= val;
        b *= val;
        break;
    }
  }

  if (alpha < 1) {
    return `rgba(${Math.max(0, Math.min(255, Math.round(r)))}, ${Math.max(0, Math.min(255, Math.round(g)))}, ${Math.max(0, Math.min(255, Math.round(b)))}, ${alpha})`;
  }
  return rgbToHex(r, g, b);
}

function resolveColorElement(parent: Element | null, theme: ThemeColors): string | null {
  if (!parent) return null;
  const srgb = getFirstDescendant(parent, 'srgbClr');
  if (srgb) {
    const val = srgb.getAttribute('val');
    if (val) return applyColorModifiers(`#${val}`, srgb);
  }
  const scheme = getFirstDescendant(parent, 'schemeClr');
  if (scheme) {
    const val = scheme.getAttribute('val') || '';
    const mapped = theme[val];
    if (mapped) return applyColorModifiers(mapped, scheme);
  }
  const prst = getFirstDescendant(parent, 'prstClr');
  if (prst) {
    const val = prst.getAttribute('val');
    if (val === 'white') return '#FFFFFF';
    if (val === 'black') return '#000000';
  }
  return null;
}

async function parseTheme(zip: JSZip): Promise<ThemeColors> {
  const colors: ThemeColors = { ...DEFAULT_THEME_COLORS };
  const themeFile = zip.file('ppt/theme/theme1.xml');
  if (!themeFile) return colors;
  const xml = await themeFile.async('string');
  const doc = parseXml(xml);
  const clrScheme = getFirstDescendant(doc, 'clrScheme');
  if (!clrScheme) return colors;

  for (let i = 0; i < clrScheme.children.length; i++) {
    const child = clrScheme.children[i];
    const name = child.localName;
    const srgb = getFirstDescendant(child, 'srgbClr');
    const sys = getFirstDescendant(child, 'sysClr');
    if (srgb?.getAttribute('val')) {
      colors[name] = `#${srgb.getAttribute('val')}`;
    } else if (sys?.getAttribute('lastClr')) {
      colors[name] = `#${sys.getAttribute('lastClr')}`;
    }
  }
  colors.tx1 = colors.dk1;
  colors.bg1 = colors.lt1;
  colors.tx2 = colors.dk2;
  colors.bg2 = colors.lt2;
  return colors;
}

interface BoxTransform {
  x: number;
  y: number;
  w: number;
  h: number;
  rotDeg: number;
  flipH: boolean;
  flipV: boolean;
}

function parseTransform(spPr: Element | null, scaleX: number, scaleY: number): BoxTransform | null {
  if (!spPr) return null;
  const xfrm = getDirectChildrenByLocalName(spPr, 'xfrm')[0] || getFirstDescendant(spPr, 'xfrm');
  if (!xfrm) return null;
  const off = getDirectChildrenByLocalName(xfrm, 'off')[0];
  const ext = getDirectChildrenByLocalName(xfrm, 'ext')[0];
  if (!off || !ext) return null;

  const x = Number(off.getAttribute('x') || 0) * scaleX;
  const y = Number(off.getAttribute('y') || 0) * scaleY;
  const w = Number(ext.getAttribute('cx') || 0) * scaleX;
  const h = Number(ext.getAttribute('cy') || 0) * scaleY;
  const rotRaw = Number(xfrm.getAttribute('rot') || 0);
  const rotDeg = rotRaw / 60000;
  const flipH = xfrm.getAttribute('flipH') === '1';
  const flipV = xfrm.getAttribute('flipV') === '1';

  return { x, y, w, h, rotDeg, flipH, flipV };
}

async function loadImageFromZip(
  zip: JSZip,
  mediaPath: string,
  cache: Map<string, HTMLImageElement | null>
): Promise<HTMLImageElement | null> {
  if (cache.has(mediaPath)) return cache.get(mediaPath) || null;
  const file = zip.file(mediaPath);
  if (!file) {
    cache.set(mediaPath, null);
    return null;
  }
  try {
    const ext = mediaPath.split('.').pop()?.toLowerCase() || 'png';
    const mime =
      ext === 'jpg' || ext === 'jpeg'
        ? 'image/jpeg'
        : ext === 'svg'
          ? 'image/svg+xml'
          : ext === 'webp'
            ? 'image/webp'
            : ext === 'gif'
              ? 'image/gif'
              : 'image/png';
    const base64 = await file.async('base64');
    const img = await new Promise<HTMLImageElement | null>((resolve) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => resolve(null);
      el.src = `data:${mime};base64,${base64}`;
    });
    cache.set(mediaPath, img);
    return img;
  } catch {
    cache.set(mediaPath, null);
    return null;
  }
}

async function renderFill(
  ctx: CanvasRenderingContext2D,
  container: Element,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: ThemeColors,
  rels: Map<string, { target: string; type: string }>,
  zip: JSZip,
  imgCache: Map<string, HTMLImageElement | null>
): Promise<boolean> {
  const noFill = getDirectChildrenByLocalName(container, 'noFill')[0];
  if (noFill) return false;

  const solidFill = getDirectChildrenByLocalName(container, 'solidFill')[0];
  if (solidFill) {
    const color = resolveColorElement(solidFill, theme);
    if (color) {
      ctx.fillStyle = color;
      return true;
    }
  }

  const gradFill = getDirectChildrenByLocalName(container, 'gradFill')[0];
  if (gradFill) {
    const gsLst = getFirstDescendant(gradFill, 'gsLst');
    const lin = getFirstDescendant(gradFill, 'lin');
    const angRaw = Number(lin?.getAttribute('ang') || 0) / 60000;
    const rad = (angRaw * Math.PI) / 180;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const len = Math.max(w, h) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len
    );
    if (gsLst) {
      const stops = getDirectChildrenByLocalName(gsLst, 'gs');
      for (const stop of stops) {
        const pos = Math.max(0, Math.min(1, Number(stop.getAttribute('pos') || 0) / 100000));
        const col = resolveColorElement(stop, theme);
        if (col) grad.addColorStop(pos, col);
      }
      ctx.fillStyle = grad;
      return true;
    }
  }

  const blipFill = getDirectChildrenByLocalName(container, 'blipFill')[0];
  if (blipFill) {
    const blip = getFirstDescendant(blipFill, 'blip');
    const rId = blip?.getAttribute('r:embed') || blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
    if (rId && rels.has(rId)) {
      const img = await loadImageFromZip(zip, rels.get(rId)!.target, imgCache);
      if (img) {
        ctx.drawImage(img, x, y, w, h);
        return false; // Already drawn directly
      }
    }
  }

  return false;
}

function drawShapePath(
  ctx: CanvasRenderingContext2D,
  prst: string,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.beginPath();
  if (prst === 'ellipse') {
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
  } else if (prst === 'roundRect') {
    const r = Math.min(w, h) * 0.12;
    ctx.roundRect(x, y, w, h, r);
  } else if (prst === 'triangle') {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'rtTriangle') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
  } else if (prst === 'diamond') {
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w / 2, y + h);
    ctx.lineTo(x, y + h / 2);
    ctx.closePath();
  } else if (prst === 'rightArrow') {
    const headW = Math.min(w * 0.35, h * 0.7);
    const bodyH = h * 0.5;
    const topY = y + (h - bodyH) / 2;
    ctx.moveTo(x, topY);
    ctx.lineTo(x + w - headW, topY);
    ctx.lineTo(x + w - headW, y);
    ctx.lineTo(x + w, y + h / 2);
    ctx.lineTo(x + w - headW, y + h);
    ctx.lineTo(x + w - headW, topY + bodyH);
    ctx.lineTo(x, topY + bodyH);
    ctx.closePath();
  } else {
    ctx.rect(x, y, w, h);
  }
}

interface TextSegment {
  text: string;
  font: string;
  fontSizePx: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

function renderTextBody(
  ctx: CanvasRenderingContext2D,
  txBody: Element,
  box: { x: number; y: number; w: number; h: number },
  theme: ThemeColors,
  scaleX: number,
  defaultColor: string,
  defaultFontSizePt = 18
) {
  const bodyPr = getDirectChildrenByLocalName(txBody, 'bodyPr')[0];
  const lIns = bodyPr?.getAttribute('lIns') ? Number(bodyPr.getAttribute('lIns')) * scaleX : 8;
  const rIns = bodyPr?.getAttribute('rIns') ? Number(bodyPr.getAttribute('rIns')) * scaleX : 8;
  const tIns = bodyPr?.getAttribute('tIns') ? Number(bodyPr.getAttribute('tIns')) * scaleX : 5;
  const bIns = bodyPr?.getAttribute('bIns') ? Number(bodyPr.getAttribute('bIns')) * scaleX : 5;
  const anchor = bodyPr?.getAttribute('anchor') || 't';

  const contentX = box.x + lIns;
  const contentW = Math.max(20, box.w - lIns - rIns);
  const contentY = box.y + tIns;
  const contentH = Math.max(10, box.h - tIns - bIns);

  const paragraphs = getDirectChildrenByLocalName(txBody, 'p');
  if (paragraphs.length === 0) return;

  // Build wrapped lines per paragraph
  interface RenderedLine {
    segments: Array<TextSegment & { width: number }>;
    align: string;
    lineHeight: number;
    maxFontSize: number;
  }

  const lines: RenderedLine[] = [];

  for (const p of paragraphs) {
    const pPr = getDirectChildrenByLocalName(p, 'pPr')[0];
    const align = pPr?.getAttribute('algn') || 'l';
    const hasBullet =
      Boolean(pPr && getFirstDescendant(pPr, 'buChar')) ||
      Boolean(pPr && getFirstDescendant(pPr, 'buAutoNum'));
    const buChar = pPr ? getFirstDescendant(pPr, 'buChar')?.getAttribute('char') || '•' : '•';

    const runs = getDirectChildrenByLocalName(p, 'r');
    const brs = getDirectChildrenByLocalName(p, 'br');
    const segments: TextSegment[] = [];

    if (hasBullet && runs.length > 0) {
      const firstRPr = getDirectChildrenByLocalName(runs[0], 'rPr')[0];
      const pt = firstRPr?.getAttribute('sz') ? Number(firstRPr.getAttribute('sz')) / 100 : defaultFontSizePt;
      const fontSizePx = Math.max(10, pt * (96 / 72) * (scaleX * 12700));
      const color = resolveColorElement(firstRPr || null, theme) || defaultColor;
      segments.push({
        text: `${buChar} `,
        font: `${Math.round(fontSizePx)}px "Plus Jakarta Sans", Arial, sans-serif`,
        fontSizePx,
        color,
        bold: false,
        italic: false,
        underline: false,
      });
    }

    for (let i = 0; i < p.children.length; i++) {
      const child = p.children[i];
      if (child.localName === 'br') {
        segments.push({
          text: '\n',
          font: '16px sans-serif',
          fontSizePx: 16,
          color: defaultColor,
          bold: false,
          italic: false,
          underline: false,
        });
        continue;
      }
      if (child.localName !== 'r' && child.localName !== 'fld') continue;
      const tEl = getDirectChildrenByLocalName(child, 't')[0];
      const text = tEl?.textContent || '';
      if (!text) continue;

      const rPr = getDirectChildrenByLocalName(child, 'rPr')[0];
      const defRPr = pPr ? getFirstDescendant(pPr, 'defRPr') : null;
      const szRaw = rPr?.getAttribute('sz') || defRPr?.getAttribute('sz');
      const pt = szRaw ? Number(szRaw) / 100 : defaultFontSizePt;
      // Convert pt to canvas px proportional to 1600px width vs standard 960pt/10in slide
      const fontSizePx = Math.max(10, pt * (96 / 72) * (scaleX * 12700));

      const bold = rPr?.getAttribute('b') === '1';
      const italic = rPr?.getAttribute('i') === '1';
      const underline = rPr?.getAttribute('u') && rPr.getAttribute('u') !== 'none';
      const latin = (rPr && getFirstDescendant(rPr, 'latin')) || (defRPr && getFirstDescendant(defRPr, 'latin'));
      const typeface = latin?.getAttribute('typeface') || 'Plus Jakarta Sans, Arial, sans-serif';
      const cleanFamily = typeface.startsWith('+') ? '"Plus Jakarta Sans", Arial, sans-serif' : `"${typeface}", "Plus Jakarta Sans", Arial, sans-serif`;

      const fillCol = resolveColorElement(rPr ? getDirectChildrenByLocalName(rPr, 'solidFill')[0] || rPr : null, theme);
      const color = fillCol || defaultColor;
      const fontStyle = `${italic ? 'italic ' : ''}${bold ? '700 ' : '400 '}${fontSizePx.toFixed(1)}px ${cleanFamily}`;

      segments.push({
        text,
        font: fontStyle,
        fontSizePx,
        color,
        bold,
        italic,
        underline: Boolean(underline),
      });
    }

    if (segments.length === 0 && brs.length === 0) {
      // Empty paragraph line spacing
      const emptyPx = Math.max(12, defaultFontSizePt * (96 / 72) * (scaleX * 12700));
      lines.push({
        segments: [],
        align,
        lineHeight: emptyPx * 1.25,
        maxFontSize: emptyPx,
      });
      continue;
    }

    // Word-wrap segments into lines
    let currentLine: Array<TextSegment & { width: number }> = [];
    let currentLineWidth = 0;

    const pushCurrentLine = () => {
      const maxFs = currentLine.reduce((m, s) => Math.max(m, s.fontSizePx), 14);
      lines.push({
        segments: currentLine,
        align,
        lineHeight: maxFs * 1.26,
        maxFontSize: maxFs,
      });
      currentLine = [];
      currentLineWidth = 0;
    };

    for (const seg of segments) {
      if (seg.text === '\n') {
        pushCurrentLine();
        continue;
      }
      ctx.font = seg.font;
      const tokens = seg.text.split(/(\s+)/);
      for (const token of tokens) {
        if (!token) continue;
        const w = ctx.measureText(token).width;
        if (currentLineWidth + w > contentW && currentLine.length > 0 && token.trim() !== '') {
          pushCurrentLine();
          const trimmed = token.replace(/^\s+/, '');
          if (trimmed) {
            const tw = ctx.measureText(trimmed).width;
            currentLine.push({ ...seg, text: trimmed, width: tw });
            currentLineWidth += tw;
          }
        } else {
          currentLine.push({ ...seg, text: token, width: w });
          currentLineWidth += w;
        }
      }
    }
    if (currentLine.length > 0) {
      pushCurrentLine();
    }
  }

  const totalTextHeight = lines.reduce((sum, l) => sum + l.lineHeight, 0);
  let cursorY = contentY;
  if (anchor === 'ctr') {
    cursorY = contentY + Math.max(0, (contentH - totalTextHeight) / 2);
  } else if (anchor === 'b') {
    cursorY = contentY + Math.max(0, contentH - totalTextHeight);
  }

  ctx.textBaseline = 'alphabetic';

  for (const line of lines) {
    const totalLineWidth = line.segments.reduce((sum, s) => sum + s.width, 0);
    let cursorX = contentX;
    if (line.align === 'ctr') {
      cursorX = contentX + (contentW - totalLineWidth) / 2;
    } else if (line.align === 'r') {
      cursorX = contentX + contentW - totalLineWidth;
    }

    const baselineY = cursorY + line.maxFontSize * 0.88;
    for (const seg of line.segments) {
      ctx.font = seg.font;
      ctx.fillStyle = seg.color;
      ctx.fillText(seg.text, cursorX, baselineY);
      if (seg.underline && seg.text.trim()) {
        ctx.fillRect(cursorX, baselineY + 2, seg.width, Math.max(1, seg.fontSizePx * 0.06));
      }
      cursorX += seg.width;
    }
    cursorY += line.lineHeight;
  }
}

async function renderShapeTree(
  ctx: CanvasRenderingContext2D,
  spTree: Element,
  theme: ThemeColors,
  rels: Map<string, { target: string; type: string }>,
  zip: JSZip,
  imgCache: Map<string, HTMLImageElement | null>,
  scaleX: number,
  scaleY: number,
  skipPlaceholders = false
) {
  for (let i = 0; i < spTree.children.length; i++) {
    const node = spTree.children[i];
    const tag = node.localName;

    if (tag === 'grpSp') {
      await renderShapeTree(ctx, node, theme, rels, zip, imgCache, scaleX, scaleY, skipPlaceholders);
      continue;
    }

    if (tag === 'sp' || tag === 'cxnSp') {
      if (skipPlaceholders) {
        const ph = getFirstDescendant(node, 'ph');
        if (ph) continue;
      }

      const spPr = getDirectChildrenByLocalName(node, 'spPr')[0];
      const box = parseTransform(spPr, scaleX, scaleY);
      if (!box || box.w <= 0 || box.h <= 0) continue;

      ctx.save();
      if (box.rotDeg !== 0 || box.flipH || box.flipV) {
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        ctx.translate(cx, cy);
        if (box.rotDeg) ctx.rotate((box.rotDeg * Math.PI) / 180);
        ctx.scale(box.flipH ? -1 : 1, box.flipV ? -1 : 1);
        ctx.translate(-cx, -cy);
      }

      const prstGeom = getFirstDescendant(spPr, 'prstGeom');
      const prst = prstGeom?.getAttribute('prst') || 'rect';

      if (tag === 'cxnSp' || prst === 'line') {
        const ln = getDirectChildrenByLocalName(spPr, 'ln')[0];
        const strokeColor = resolveColorElement(ln || null, theme) || '#64748B';
        const lineW = ln?.getAttribute('w') ? Math.max(1, Number(ln.getAttribute('w')) * scaleX) : 2;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = lineW;
        ctx.beginPath();
        ctx.moveTo(box.x, box.y);
        ctx.lineTo(box.x + box.w, box.y + box.h);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      const hasFill = await renderFill(ctx, spPr, box.x, box.y, box.w, box.h, theme, rels, zip, imgCache);
      if (hasFill) {
        drawShapePath(ctx, prst, box.x, box.y, box.w, box.h);
        ctx.fill();
      } else {
        // Check style fillRef if spPr didn't define fill
        const styleEl = getDirectChildrenByLocalName(node, 'style')[0];
        const fillRef = styleEl ? getDirectChildrenByLocalName(styleEl, 'fillRef')[0] : null;
        if (fillRef && fillRef.getAttribute('idx') !== '0') {
          const styleColor = resolveColorElement(fillRef, theme);
          if (styleColor) {
            ctx.fillStyle = styleColor;
            drawShapePath(ctx, prst, box.x, box.y, box.w, box.h);
            ctx.fill();
          }
        }
      }

      const ln = getDirectChildrenByLocalName(spPr, 'ln')[0];
      if (ln && !getDirectChildrenByLocalName(ln, 'noFill')[0]) {
        const strokeCol = resolveColorElement(ln, theme);
        if (strokeCol) {
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = ln.getAttribute('w') ? Math.max(1, Number(ln.getAttribute('w')) * scaleX) : 1.5;
          drawShapePath(ctx, prst, box.x, box.y, box.w, box.h);
          ctx.stroke();
        }
      }

      const txBody = getDirectChildrenByLocalName(node, 'txBody')[0];
      if (txBody) {
        const ph = getFirstDescendant(node, 'ph');
        const phType = ph?.getAttribute('type') || '';
        const defaultSize =
          phType === 'ctrTitle' || phType === 'title' ? 32 : phType === 'subTitle' ? 20 : 18;
        renderTextBody(ctx, txBody, box, theme, scaleX, theme.tx1 || '#111827', defaultSize);
      }

      ctx.restore();
    } else if (tag === 'pic') {
      const spPr = getDirectChildrenByLocalName(node, 'spPr')[0];
      const box = parseTransform(spPr, scaleX, scaleY);
      if (!box || box.w <= 0 || box.h <= 0) continue;

      const blipFill = getDirectChildrenByLocalName(node, 'blipFill')[0];
      const blip = blipFill ? getFirstDescendant(blipFill, 'blip') : null;
      const rId =
        blip?.getAttribute('r:embed') ||
        blip?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
      if (rId && rels.has(rId)) {
        const img = await loadImageFromZip(zip, rels.get(rId)!.target, imgCache);
        if (img) {
          ctx.save();
          if (box.rotDeg !== 0 || box.flipH || box.flipV) {
            const cx = box.x + box.w / 2;
            const cy = box.y + box.h / 2;
            ctx.translate(cx, cy);
            if (box.rotDeg) ctx.rotate((box.rotDeg * Math.PI) / 180);
            ctx.scale(box.flipH ? -1 : 1, box.flipV ? -1 : 1);
            ctx.translate(-cx, -cy);
          }
          ctx.drawImage(img, box.x, box.y, box.w, box.h);
          ctx.restore();
        }
      }
    } else if (tag === 'graphicFrame') {
      const xfrm = getDirectChildrenByLocalName(node, 'xfrm')[0] || getFirstDescendant(node, 'xfrm');
      const off = xfrm ? getDirectChildrenByLocalName(xfrm, 'off')[0] : null;
      const ext = xfrm ? getDirectChildrenByLocalName(xfrm, 'ext')[0] : null;
      if (!off || !ext) continue;

      const frameX = Number(off.getAttribute('x') || 0) * scaleX;
      const frameY = Number(off.getAttribute('y') || 0) * scaleY;
      const frameW = Number(ext.getAttribute('cx') || 0) * scaleX;

      const tbl = getFirstDescendant(node, 'tbl');
      if (tbl) {
        const gridCols = getElementsByLocalName(tbl, 'gridCol');
        const colWidths = gridCols.map((c) => Number(c.getAttribute('w') || 0) * scaleX);
        const totalColW = colWidths.reduce((a, b) => a + b, 0) || frameW;
        const rows = getDirectChildrenByLocalName(tbl, 'tr');
        let curY = frameY;

        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
          const row = rows[rIdx];
          const rowH = Math.max(24, Number(row.getAttribute('h') || 370840) * scaleY);
          const cells = getDirectChildrenByLocalName(row, 'tc');
          let curX = frameX;

          for (let cIdx = 0; cIdx < cells.length; cIdx++) {
            const cell = cells[cIdx];
            const cellW = colWidths[cIdx] || totalColW / Math.max(1, cells.length);
            const tcPr = getDirectChildrenByLocalName(cell, 'tcPr')[0];

            let filled = false;
            if (tcPr) {
              filled = await renderFill(ctx, tcPr, curX, curY, cellW, rowH, theme, rels, zip, imgCache);
            }
            if (filled) {
              ctx.fillRect(curX, curY, cellW, rowH);
            } else {
              ctx.fillStyle = rIdx === 0 ? theme.accent1 || '#1E293B' : rIdx % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
              ctx.fillRect(curX, curY, cellW, rowH);
            }

            ctx.strokeStyle = 'rgba(100,116,139,0.35)';
            ctx.lineWidth = 1;
            ctx.strokeRect(curX, curY, cellW, rowH);

            const txBody = getDirectChildrenByLocalName(cell, 'txBody')[0];
            if (txBody) {
              renderTextBody(
                ctx,
                txBody,
                { x: curX, y: curY, w: cellW, h: rowH },
                theme,
                scaleX,
                rIdx === 0 && !filled ? '#FFFFFF' : theme.tx1 || '#111827',
                14
              );
            }
            curX += cellW;
          }
          curY += rowH;
        }
      }
    }
  }
}

async function renderSlideBackground(
  ctx: CanvasRenderingContext2D,
  doc: Document,
  w: number,
  h: number,
  theme: ThemeColors,
  rels: Map<string, { target: string; type: string }>,
  zip: JSZip,
  imgCache: Map<string, HTMLImageElement | null>
): Promise<boolean> {
  const cSld = getFirstDescendant(doc, 'cSld');
  const bg = cSld ? getDirectChildrenByLocalName(cSld, 'bg')[0] : null;
  if (!bg) return false;

  const bgPr = getDirectChildrenByLocalName(bg, 'bgPr')[0];
  if (bgPr) {
    const hasFill = await renderFill(ctx, bgPr, 0, 0, w, h, theme, rels, zip, imgCache);
    if (hasFill) {
      ctx.fillRect(0, 0, w, h);
    }
    return true;
  }

  const bgRef = getDirectChildrenByLocalName(bg, 'bgRef')[0];
  if (bgRef) {
    const col = resolveColorElement(bgRef, theme);
    if (col) {
      ctx.fillStyle = col;
      ctx.fillRect(0, 0, w, h);
      return true;
    }
  }

  return false;
}

export async function parsePptxFile(
  file: File,
  onProgress?: (current: number, total: number, label: string) => void
): Promise<{ slides: SlideAsset[]; aspectRatio: number }> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const presXml = await readZipText(zip, 'ppt/presentation.xml');
  if (!presXml) {
    throw new Error('El archivo no es un documento PowerPoint (.pptx) válido.');
  }

  const presDoc = parseXml(presXml);
  const presRels = await parseRels(zip, 'ppt/presentation.xml');
  const theme = await parseTheme(zip);

  // Extract slide dimensions in EMUs (default 16:9 widescreen)
  const sldSz = getFirstDescendant(presDoc, 'sldSz');
  const emuW = Number(sldSz?.getAttribute('cx') || 12192000);
  const emuH = Number(sldSz?.getAttribute('cy') || 6858000);
  const aspectRatio = emuW > 0 && emuH > 0 ? emuW / emuH : 16 / 9;

  const canvasW = 1600;
  const canvasH = Math.round(canvasW / aspectRatio);
  const scaleX = canvasW / emuW;
  const scaleY = canvasH / emuH;

  // Ordered slide IDs
  const sldIds = getElementsByLocalName(presDoc, 'sldId');
  const slidePaths: string[] = [];
  for (const sldId of sldIds) {
    const rId =
      sldId.getAttribute('r:id') ||
      sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    if (rId && presRels.has(rId)) {
      slidePaths.push(presRels.get(rId)!.target);
    }
  }

  // Fallback if sldIdLst resolution missed slides
  if (slidePaths.length === 0) {
    const keys = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    slidePaths.push(...keys);
  }

  if (slidePaths.length === 0) {
    throw new Error('No se encontraron diapositivas en el archivo PPTX.');
  }

  const imgCache = new Map<string, HTMLImageElement | null>();
  const slides: SlideAsset[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    onProgress?.(i, slidePaths.length, `Procesando diapositiva ${i + 1} de ${slidePaths.length}...`);

    const slideXml = await readZipText(zip, slidePath);
    if (!slideXml) continue;

    const slideDoc = parseXml(slideXml);
    const slideRels = await parseRels(zip, slidePath);

    // Find linked layout & master for inherited background & decorative elements
    let layoutPath: string | null = null;
    for (const rel of slideRels.values()) {
      if (rel.type.includes('slideLayout')) {
        layoutPath = rel.target;
        break;
      }
    }

    let layoutDoc: Document | null = null;
    let layoutRels = new Map<string, { target: string; type: string }>();
    let masterDoc: Document | null = null;
    let masterRels = new Map<string, { target: string; type: string }>();

    if (layoutPath) {
      const lXml = await readZipText(zip, layoutPath);
      if (lXml) {
        layoutDoc = parseXml(lXml);
        layoutRels = await parseRels(zip, layoutPath);
        for (const rel of layoutRels.values()) {
          if (rel.type.includes('slideMaster')) {
            const mXml = await readZipText(zip, rel.target);
            if (mXml) {
              masterDoc = parseXml(mXml);
              masterRels = await parseRels(zip, rel.target);
            }
            break;
          }
        }
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    // Base neutral white background
    ctx.fillStyle = theme.bg1 || '#FFFFFF';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // 1. Background resolution: slide -> layout -> master
    const hasSlideBg = await renderSlideBackground(ctx, slideDoc, canvasW, canvasH, theme, slideRels, zip, imgCache);
    if (!hasSlideBg && layoutDoc) {
      const hasLayoutBg = await renderSlideBackground(ctx, layoutDoc, canvasW, canvasH, theme, layoutRels, zip, imgCache);
      if (!hasLayoutBg && masterDoc) {
        await renderSlideBackground(ctx, masterDoc, canvasW, canvasH, theme, masterRels, zip, imgCache);
      }
    }

    // 2. Non-placeholder decorative elements from master & layout
    const showMasterSp = slideDoc.documentElement.getAttribute('showMasterSp') !== '0';
    if (showMasterSp && masterDoc) {
      const mTree = getFirstDescendant(masterDoc, 'spTree');
      if (mTree) {
        await renderShapeTree(ctx, mTree, theme, masterRels, zip, imgCache, scaleX, scaleY, true);
      }
    }
    if (showMasterSp && layoutDoc) {
      const lTree = getFirstDescendant(layoutDoc, 'spTree');
      if (lTree) {
        await renderShapeTree(ctx, lTree, theme, layoutRels, zip, imgCache, scaleX, scaleY, true);
      }
    }

    // 3. Slide elements
    const sTree = getFirstDescendant(slideDoc, 'spTree');
    if (sTree) {
      await renderShapeTree(ctx, sTree, theme, slideRels, zip, imgCache, scaleX, scaleY, false);
    }

    const { dataUrl, thumbDataUrl, width, height } = canvasToSlideUrls(canvas);
    slides.push({
      index: slides.length,
      dataUrl,
      thumbDataUrl,
      width,
      height,
    });

    onProgress?.(i + 1, slidePaths.length, `Procesando diapositiva ${i + 1} de ${slidePaths.length}...`);
  }

  return { slides, aspectRatio };
}
