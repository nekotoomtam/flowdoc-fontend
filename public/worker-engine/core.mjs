// src/layout/tableWindow.ts
function windowEligible(d, partial) {
  const section = d.sections?.[0];
  if (d.sections?.length !== 1 || !section || section.header || section.footer || section.endingArea || d.formatInstances?.length || section.role === "cover") return false;
  const table = d.nodes[section.rootIds[0] ?? ""];
  if (table?.type !== "table" || table.props.headerRowCount || table.props.repeatHeaderRows || table.rowGroups?.length || table.rowIds.length < (partial ? 1 : 100)) return false;
  for (const id in d.nodes) {
    const n = d.nodes[id];
    if (n.type === "text-block") {
      if (n.props.anchorId || n.props.toc || n.props.keepTogether || n.props.pageFieldLayout || n.children.some((i) => i.type !== "text" && i.type !== "line-break")) return false;
    } else if (n.type === "table-cell") {
      if (n.childIds.length !== 1 || (n.props.rowSpan ?? 1) !== 1 || (n.props.colSpan ?? 1) !== 1 || d.nodes[n.childIds[0]]?.type !== "text-block") return false;
    } else if (n !== table && n.type !== "table-row") return false;
  }
  return true;
}

// src/composition/tableSuffix.ts
function rowsForItems(d, id, count) {
  const table = id && d.nodes[id];
  if (!table || table.type !== "table") return;
  const groups = table.rowGroups ?? [];
  const starts = new Set(groups.map((g) => g.rowIds[0]));
  const totals = new Set(groups.map((g) => g.summaryRowId));
  let first;
  for (let i = table.rowIds.length - 1; i >= table.props.headerRowCount; i--) {
    const row = table.rowIds[i], origin = d.sourceMap[row];
    if (!starts.has(row) && (origin?.groupId !== void 0 || origin?.itemIndex === void 0 || totals.has(row))) continue;
    first = i;
    if (--count === 0) break;
  }
  return first === void 0 ? Math.min(count, table.rowIds.length - table.props.headerRowCount) : table.rowIds.length - first;
}

// src/composition/resolvedDocument.ts
function validTableOffset(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}
function toPt(length) {
  return length.unit === "mm" ? length.value * 72 / 25.4 : length.value;
}

// src/composition/paperSize.ts
var dimensions = { A4: [210 * 72 / 25.4, 297 * 72 / 25.4], Letter: [612, 792] };
var isPaperSize = (value) => typeof value === "string" && Object.hasOwn(dimensions, value);
function paperSizePt({ size, orientation }) {
  const [short, long] = dimensions[size];
  return orientation === "landscape" ? [long, short] : [short, long];
}

// src/template/checks.ts
var object = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
var keys = (v, allowed) => Object.keys(v).every((k) => allowed.includes(k));
var name = (v) => typeof v === "string" && v.trim().length > 0;
var text = (v) => typeof v === "string" && v.isWellFormed() && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(v);
var own = (v, k) => Object.hasOwn(v, k);
var issue = (code, path, message = "Invalid or unsupported value") => ({ code, path, message });
function freeze(v) {
  if (v && typeof v === "object") {
    for (const x of Object.values(v)) freeze(x);
    Object.freeze(v);
  }
  return v;
}
function isJson(input) {
  const ancestors = /* @__PURE__ */ new Set();
  const pending = [{ value: input }];
  while (pending.length) {
    const { value: v, leave } = pending.pop();
    if (leave) {
      ancestors.delete(v);
      continue;
    }
    if (v === null || typeof v === "boolean" || typeof v === "string") continue;
    if (typeof v === "number") {
      if (!Number.isFinite(v)) return false;
      continue;
    }
    if (typeof v !== "object" || !Array.isArray(v) && !object(v) || ancestors.has(v)) return false;
    const array = Array.isArray(v), names = Reflect.ownKeys(v);
    if (array && names.length !== v.length + 1) return false;
    ancestors.add(v);
    pending.push({ value: v, leave: true });
    for (const k of names) {
      if (typeof k !== "string") return false;
      if (array) {
        if (k === "length") continue;
        const index = Number(k);
        if (!Number.isSafeInteger(index) || index < 0 || index >= v.length || String(index) !== k) return false;
      }
      const d = Object.getOwnPropertyDescriptor(v, k);
      if (!d?.enumerable || !("value" in d)) return false;
      pending.push({ value: d.value });
    }
  }
  return true;
}

// src/composition/linkContract.ts
function validateExternalUrl(value) {
  if (typeof value !== "string" || !/^https?:\/\//i.test(value) || /[\s\x00-\x1f\x7f]/u.test(value) || value.includes("\\")) return false;
  try {
    const u = new URL(value);
    return !!u.hostname && !u.username && !u.password && ["http:", "https:"].includes(u.protocol);
  } catch {
    return false;
  }
}
function validateLink(value) {
  if (!object(value)) return false;
  if (value.type === "url") return keys(value, ["type", "value"]) && validateExternalUrl(value.value);
  if (!text(value.text) || !value.text.trim()) return false;
  if (value.type === "link") return keys(value, ["type", "text", "url"]) && validateExternalUrl(value.url);
  return value.type === "reference" && keys(value, ["type", "text", "target"]) && typeof value.target === "string" && !!value.target.trim() && !/[\x00-\x1f\x7f]/.test(value.target);
}
var linkLabel = (value) => value.type === "url" ? value.value : value.text;
function validateDestinations(document) {
  const issues = [], anchors = /* @__PURE__ */ new Set();
  const fail = (nodeId, path) => issues.push({ code: "INVALID_DATA", nodeId, path, message: "Missing or duplicate document destination", ...document.sourceMap[nodeId] });
  for (const n of Object.values(document.nodes)) if (n.type === "text-block" && n.props.anchorId !== void 0) {
    if (anchors.has(n.props.anchorId)) fail(n.id, "nodes." + n.id + ".props.anchorId");
    anchors.add(n.props.anchorId);
  }
  for (const n of [...Object.values(document.nodes), ...(document.sections ?? []).flatMap((s) => [...Object.values(s.header?.nodes ?? {}), ...Object.values(s.footer?.nodes ?? {})])]) if (n.type === "text-block") {
    for (const c of n.children) if (c.type === "reference" && !anchors.has(c.target)) fail(c.id, "nodes." + n.id + ".children." + c.id + ".target");
  }
  return issues;
}

// src/fonts/types.ts
var FontError = class extends Error {
  constructor(code, path = "/font") {
    super("Requested font could not be used");
    this.code = code;
    this.path = path;
  }
  code;
  path;
};

// src/fonts/selection.ts
function fontIdForStyle(style, runtime) {
  if (runtime?.fontId) return runtime.fontId(style);
  if ("font" in style) throw new FontError(style.font.kind === "unselected" ? "FONT_NOT_SELECTED" : "FONT_FACE_UNAVAILABLE");
  return style.fontWeight === "bold" ? style.fontStyle === "italic" ? "font-bold-italic" : "font-bold" : style.fontStyle === "italic" ? "font-italic" : "font-regular";
}
function selectFont(style, fonts) {
  if (!("font" in style)) {
    const found = fonts.find((f) => f.id === fontIdForStyle(style));
    if (!found) throw new FontError("FONT_FACE_UNAVAILABLE");
    return found;
  }
  const selection = style.font;
  if (selection.kind === "unselected") throw new FontError("FONT_NOT_SELECTED");
  const matches = fonts.filter((f) => f.selection?.releaseId === selection.releaseId && f.selection.weight === selection.weight && f.selection.style === selection.style);
  if (matches.length !== 1) throw new FontError("FONT_FACE_UNAVAILABLE");
  return matches[0];
}

// src/runtime/prefixFit.ts
var owners = /* @__PURE__ */ new WeakMap();
var bits = new DataView(new ArrayBuffer(8));
function up(n) {
  if (!Number.isFinite(n) || n < 0) return Infinity;
  if (n === 0) return Number.MIN_VALUE;
  bits.setFloat64(0, n);
  bits.setBigUint64(0, bits.getBigUint64(0) + 1n);
  return bits.getFloat64(0);
}
async function tryPrefixFit(runtime, text2, fontId, size, frame, epsilon2) {
  const v = owners.get(runtime);
  if (!v) return false;
  const { owner: o, charge } = v;
  o.check();
  const c = o.certificates.get(fontId);
  if (o.invalid || runtime.spacingProbe || !c || !Number.isFinite(frame) || frame <= 0 || !Number.isFinite(epsilon2) || epsilon2 < 0 || !Number.isFinite(size) || size <= 0 || size > 512 || !Number.isInteger(size * 2) || text2.length < 1 || text2.length > 4096 || o.queries >= 8192) return false;
  if (!charge(2 * text2.length + 8)) return false;
  o.queries++;
  for (let i = 0; i < text2.length; i++) if (c.allowed[text2.charCodeAt(i)] !== 1) return false;
  const scale = size / c.unitsPerEm, a = up(c.maxAdvanceUnits * scale), ink = up((c.maxAbsXPlacementUnits + Math.max(0, c.maxInkRightUnits)) * scale), left = up((c.maxAbsXPlacementUnits + Math.max(0, -c.minInkLeftUnits)) * scale);
  let cursor = 0, prior = 0;
  for (let i = 0; i < text2.length; i++) {
    prior = cursor;
    cursor = up(cursor + a);
  }
  const upper = up(Math.max(cursor, up(prior + ink)) + left);
  return Number.isFinite(upper) && upper <= frame + epsilon2;
}

// src/layout/wrapParagraph.ts
var thaiRun = /^(?:(?=\p{Script_Extensions=Thai})[\p{Letter}\p{Mark}])+/u;
async function wrapParagraph(paragraph, opportunities, fits, emit, allowThaiContinuation = true) {
  const breaks = [.../* @__PURE__ */ new Set([...opportunities, paragraph.length])].sort((a, b) => a - b);
  let graphemes;
  let start = 0, firstBreak = 0, continueUntil = 0;
  async function fitGraphemes(limit) {
    graphemes ??= new Intl.Segmenter("th", { granularity: "grapheme" });
    let end = start;
    for (const part of graphemes.segment(paragraph.slice(start, limit))) {
      const candidate = start + part.index + part.segment.length;
      if (!await fits(start, candidate)) break;
      end = candidate;
    }
    return end;
  }
  while (start < paragraph.length) {
    let end = start;
    while (breaks[firstBreak] <= start) firstBreak++;
    let candidate = firstBreak;
    if (start < continueUntil) {
      end = await fitGraphemes(continueUntil);
      if (end < continueUntil) {
        if (end === start) return false;
        await emit(start, end);
        start = end;
        continue;
      }
      while (breaks[candidate] <= end) candidate++;
    }
    for (; candidate < breaks.length; candidate++) {
      const boundary = breaks[candidate];
      if (!await fits(start, boundary)) break;
      end = boundary;
    }
    if (end === start) {
      const limit = breaks[candidate];
      if (allowThaiContinuation) {
        const run = thaiRun.exec(paragraph.slice(start));
        if (run && start + run[0].length >= limit) continueUntil = start + run[0].length;
      }
      end = await fitGraphemes(Math.max(limit, continueUntil));
    }
    if (end === start) return false;
    await emit(start, end);
    start = end;
  }
  return true;
}

// src/layout/measureText.ts
async function measureText(node, style, available, runtime, firstLineWidth = available) {
  let lineWidth = firstLineWidth;
  let raw = "", rawSpans = [];
  for (const c of node.children) {
    const start = raw.length;
    raw += c.type === "system-page-field" ? "" : c.type === "text" ? c.text : c.type === "line-break" ? "\n" : linkLabel(c);
    if (c.type === "url" || c.type === "link" || c.type === "reference") rawSpans.push({ id: c.id, start, end: raw.length, link: c });
  }
  const normalizedOffset = (offset) => raw.slice(0, offset).replace(/\r\n?/g, "\n").length;
  const spans = rawSpans.map((s) => ({ ...s, start: normalizedOffset(s.start), end: normalizedOffset(s.end) }));
  const id = node.id, epsilon2 = 1e-6, size = style.fontSize.value, lineHeight = style.lineHeightPt;
  const probe = runtime.spacingProbe?.lineBox?.(id, style);
  if (probe && (!Number.isFinite(probe.heightPt) || probe.heightPt <= 0 || !Number.isFinite(probe.baselineOffsetPt) || probe.baselineOffsetPt < 0 || probe.baselineOffsetPt > probe.heightPt)) throw new LayoutError(id, "Invalid spacing probe line box");
  const fontId = fontIdForStyle(style, runtime);
  if (available <= 0) throw new LayoutError(id, "No content width");
  const cache = /* @__PURE__ */ new Map();
  const sizes = runtime.spacingProbe ? void 0 : runtime.browserCache;
  async function measure(text3) {
    const cached = cache.get(text3);
    if (cached) return cached;
    const native = await runtime.shape(text3, fontId, size);
    const shaped = runtime.spacingProbe?.shapedText?.(id, text3, fontId, size, native) ?? native;
    const advance = shaped.glyphs.reduce((sum, g) => sum + g.advancePt, 0);
    const extent = Math.max(advance, shaped.inkRightPt ?? 0) - Math.min(0, shaped.inkLeftPt ?? 0);
    const result = { shaped, advance, extent };
    cache.set(text3, result);
    sizes?.rememberTextWidth(fontId, size, text3, extent);
    return result;
  }
  const lines = [];
  const emit = async (text3, sourceStart = 0) => {
    if (!text3) {
      lines.push({ heightPt: Math.max(lineHeight, probe?.heightPt ?? 0) });
      lineWidth = available;
      return;
    }
    const { shaped, advance, extent } = await measure(text3);
    if (extent > lineWidth + epsilon2) throw new LayoutError(id, "Text ink does not fit the configured line");
    const actualHeight = Math.max(lineHeight, shaped.ascentPt + shaped.descentPt, probe?.heightPt ?? 0);
    const baseline = runtime.spacingProbe?.baselineOffsetPt?.(id, style, actualHeight, shaped);
    if (baseline !== void 0 && (!Number.isFinite(baseline) || baseline < 0 || baseline > actualHeight)) throw new LayoutError(id, "Invalid spacing probe baseline");
    lines.push({ heightPt: actualHeight, occupiedWidthPt: extent, run: { nodeId: id, kind: "glyph-run", text: text3, fontId, fontSizePt: size, lineHeightPt: actualHeight, baselineOffsetPt: baseline ?? probe?.baselineOffsetPt ?? shaped.ascentPt + (actualHeight - shaped.ascentPt - shaped.descentPt) / 2, color: style.color?.toUpperCase() ?? "000000", ...style.underline ? { underline: true } : {}, bounds: { xPt: -Math.min(0, shaped.inkLeftPt ?? 0), yPt: 0, widthPt: advance, heightPt: actualHeight }, glyphs: shaped.glyphs, ...spans.length ? { sourceStart, ...shaped.glyphInkBoundsPt ? { glyphInkBoundsPt: shaped.glyphInkBoundsPt } : {}, links: spans.filter((s) => s.start < sourceStart + text3.length && s.end > sourceStart) } : {} } });
    lineWidth = available;
  };
  const text2 = raw.replace(/\r\n?/g, "\n").replace(/\t/g, " ");
  let paragraphStart = 0;
  for (const paragraph of text2.split("\n")) {
    if (!paragraph) {
      await emit("");
      paragraphStart++;
      continue;
    }
    const wrapped = await wrapParagraph(paragraph, await runtime.breaks(paragraph), async (start, end) => {
      const part = paragraph.slice(start, end);
      const known = cache.get(part)?.extent ?? sizes?.textWidth(fontId, size, part);
      if (known !== void 0 && sizes) return known <= lineWidth + epsilon2;
      return await tryPrefixFit(runtime, part, fontId, size, lineWidth, epsilon2) || (await measure(part)).extent <= lineWidth + epsilon2;
    }, (start, end) => emit(paragraph.slice(start, end), paragraphStart + start), firstLineWidth === available);
    if (!wrapped) throw new LayoutError(id, "A whole grapheme cannot fit the content width");
    paragraphStart += paragraph.length + 1;
  }
  return lines;
}

// src/layout/textFlow.ts
var LayoutError = class extends Error {
  constructor(nodeId, message, sectionId, path) {
    super(message);
    this.nodeId = nodeId;
    this.sectionId = sectionId;
    this.path = path;
  }
  nodeId;
  sectionId;
  path;
  warnings;
  reason;
};

// src/composition/strokeStyle.ts
var STROKE_KINDS = ["single", "none", "dashed", "dotted", "double", "dashSmallGap", "thickThinWideGap"];
var TABLE_BORDER_SIDES = ["top", "right", "bottom", "left", "insideHorizontal", "insideVertical", "headerBottom"];
var own2 = (o, k) => Object.hasOwn(o, k);
var object2 = (x) => !!x && typeof x === "object" && !Array.isArray(x);
var widthPt = (l) => l.unit === "mm" ? l.value * 72 / 25.4 : l.value;
var strokeEnvelope = (s) => s.widthPt * (s.style === "double" ? 3 : 1);
var strokePaintProps = (s) => ({ widthPt: s.widthPt, color: s.color, ...s.style === "single" ? {} : { style: s.style } });
function portableStrokeWidth(raw, kind) {
  if (!object2(raw) || Object.keys(raw).some((k) => !["value", "unit"].includes(k)) || !["pt", "mm"].includes(raw.unit) || typeof raw.value !== "number" || !Number.isFinite(raw.value)) return false;
  const p = widthPt(raw), scale = kind === "thickThinWideGap" || kind === "none" ? 12700 : 8;
  return p >= 0.25 && p <= 12 && Math.abs(p * scale - Math.round(p * scale)) < 1e-6;
}
function tableStrokeErrors(p) {
  const errors = [];
  if (own2(p, "borderStyle") && !STROKE_KINDS.includes(p.borderStyle)) errors.push("borderStyle");
  if (own2(p, "borderWidth") && !portableStrokeWidth(p.borderWidth, p.borderStyle)) errors.push("borderWidth");
  if (own2(p, "borders")) {
    if (!object2(p.borders) || Object.keys(p.borders).some((k) => !TABLE_BORDER_SIDES.includes(k))) errors.push("borders");
    else for (const [side, s] of Object.entries(p.borders)) {
      if (!object2(s) || Object.keys(s).some((k) => !["style", "width", "color"].includes(k))) {
        errors.push("borders." + side);
        continue;
      }
      if (own2(s, "style") && !STROKE_KINDS.includes(s.style)) errors.push("borders." + side + ".style");
      if (own2(s, "width") ? !portableStrokeWidth(s.width, s.style ?? p.borderStyle) : p.borderWidth !== void 0 && !portableStrokeWidth(p.borderWidth, s.style ?? p.borderStyle)) errors.push("borders." + side + ".width");
      if (own2(s, "color") && (typeof s.color !== "string" || !/^[a-f\d]{6}$/i.test(s.color))) errors.push("borders." + side + ".color");
    }
  }
  return errors;
}
function lineStrokeErrors(p) {
  if (!own2(p, "lineStyle")) return [];
  if (p.lineStyle === "thickThinWideGap") return ["lineStyle"];
  if (!STROKE_KINDS.includes(p.lineStyle)) return ["lineStyle"];
  return p.lineStyle !== "single" && p.thickness !== void 0 && !portableStrokeWidth(p.thickness) ? ["thickness"] : [];
}
function resolveLineStroke(n) {
  return { style: n.props.lineStyle ?? "single", widthPt: n.props.thickness ? widthPt(n.props.thickness) : 0.5, color: n.props.color ?? "000000" };
}
function resolveTableStroke(t, side) {
  const p = t.props, s = p.borders?.[side] ?? (side === "headerBottom" ? p.borders?.insideHorizontal : void 0);
  return { style: s?.style ?? p.borderStyle ?? "single", widthPt: s?.width ? widthPt(s.width) : p.borderWidth ? widthPt(p.borderWidth) : 0.5, color: s?.color ?? p.borderColor ?? "000000" };
}
function legacyTableStrokeGeometry(t) {
  return !t.props.borders && [void 0, "single", "none"].includes(t.props.borderStyle) && Math.abs((t.props.borderWidth ? widthPt(t.props.borderWidth) : 0.5) - 0.5) < 1e-8;
}
function tableStrokeEnvelope(t) {
  const active = TABLE_BORDER_SIDES.filter((side) => side === "headerBottom" ? t.props.headerRowCount > 0 && t.rowIds.length > t.props.headerRowCount : side === "insideHorizontal" ? t.rowIds.length > t.props.headerRowCount + 1 : side === "insideVertical" ? t.columns.length > 1 : true);
  return Math.max(0, ...active.map((side) => resolveTableStroke(t, side)).filter((s) => s.style !== "none").map(strokeEnvelope));
}

// src/layout/line.ts
function measureRule(n, available) {
  const width = n.props.width ? toPt(n.props.width) : available, thickness = n.props.thickness ? toPt(n.props.thickness) : 0.5, before = n.props.spaceBefore ? toPt(n.props.spaceBefore) : 0, after = n.props.spaceAfter ? toPt(n.props.spaceAfter) : 0;
  if (![width, thickness, before, after].every(Number.isFinite) || width <= 0 || thickness <= 0 || before < 0 || after < 0 || width > available + 1e-6) throw new LayoutError(n.id, "Invalid horizontal line geometry");
  const stroke = resolveLineStroke(n), envelope = strokeEnvelope(stroke);
  return { offset: n.props.align === "right" ? available - width : n.props.align === "center" ? (available - width) / 2 : 0, width, thickness: envelope, before, height: before + envelope + after, color: stroke.color, stroke };
}
function ruleBorder(nodeId, rule, left, top) {
  if (rule.stroke.style === "none") return;
  const inset = rule.stroke.style === "dotted" ? rule.stroke.widthPt / 2 : 0;
  if (inset && rule.width <= 2 * inset) throw new LayoutError(nodeId, "Stroke exceeds line width");
  const y = top + rule.before + rule.thickness / 2;
  return { nodeId, x1Pt: left + rule.offset + inset, x2Pt: left + rule.offset + rule.width - inset, y1Pt: y, y2Pt: y, ...strokePaintProps(rule.stroke) };
}

// src/composition/columnRules.ts
function columnRuleTable(section, document) {
  const table = document.nodes[section.rootIds[0]];
  return table?.type === "table" && table.props.extendVerticalBordersToBodyEnd ? table : void 0;
}
function validColumnRuleScope(section, document) {
  const enabled = section.rootIds.filter((id) => {
    const node = document.nodes[id];
    return node?.type === "table" && node.props.extendVerticalBordersToBodyEnd;
  });
  if (!enabled.length) return true;
  const table = columnRuleTable(section, document);
  const footer = section.footer;
  const footerTable = footer?.nodes[footer.rootIds[0]];
  if (!table || enabled.length !== 1 || section.role !== "body" || !footer || footerTable?.type !== "table" || section.footerMode !== "all" || footer.firstPageOnly?.length || footer.placement || footer.sizing?.mode === "fixed" || footer.gap && toPt(footer.gap) > 0 || section.header && (section.headerMode !== "all" || section.header.firstPageOnly?.length) || section.rootIds.length !== 1 + (section.endingArea?.rootIds.length ?? 0) || document.formatInstances?.some((instance) => instance.sectionId === section.sectionId && instance.sizing.mode === "fixed") || table.columns.length < 2 || !table.rowIds.length || resolveTableStroke(table, "insideVertical").style !== "single") return false;
  const hasNoColumnMerges = (node) => node.rowIds.every((id) => {
    const row = document.nodes[id];
    return row?.type === "table-row" && row.cellIds.every((cid) => {
      const cell = document.nodes[cid];
      return cell?.type === "table-cell" && (cell.props.colSpan ?? 1) === 1;
    });
  });
  return hasNoColumnMerges(table) && (section.endingArea?.rootIds ?? []).every((id) => {
    const summary = document.nodes[id];
    return summary?.type === "table" && summary.columns.length === table.columns.length && summary.columns.every((column, i) => Math.abs(toPt(column.width) - toPt(table.columns[i].width)) < 1e-6) && hasNoColumnMerges(summary);
  });
}

// src/layout/formatLayout.ts
var FormatStop = class extends Error {
  constructor(reason, pending, completedNodeIds = []) {
    super(reason);
    this.reason = reason;
    this.pending = pending;
    this.completedNodeIds = completedNodeIds;
  }
  reason;
  pending;
  completedNodeIds;
};
function formatCursor(d, nodeId, kind, extra = {}) {
  const s = d.sourceMap[nodeId];
  return { kind, nodeId, sourceNodeId: s?.sourceId ?? nodeId, ...s?.groupId ? { groupId: s.groupId, groupIndex: s.groupIndex } : {}, ...s?.itemIndex === void 0 ? {} : { itemIndex: s.itemIndex }, ...s?.repeatId ? { repeatId: s.repeatId } : {}, ...extra };
}
function formatIdentity(f) {
  return { version: 1, areaId: f.areaId, areaEntryIndex: f.areaEntryIndex, areaFormatId: f.areaFormatId, format: f.format };
}
function formatWarning(f, code, details) {
  const base = { code, path: `areaFormats.${f.areaFormatId}.sizing`, sectionId: f.sectionId, action: "skipped" };
  const key = code === "FORMAT_CONTENT_OMITTED" ? "formatOmission" : code === "FORMAT_FRAME_NOT_SHOWN" ? "formatFrameOmission" : "formatImageOmission";
  const message = code === "FORMAT_CONTENT_OMITTED" ? "Format instance exceeded its fixed frame; remaining content was not shown" : code === "FORMAT_FRAME_NOT_SHOWN" ? "Format instance frame did not fit the current page and was not shown" : "Image frame exceeded printable page height and was not shown";
  return { ...base, message, [key]: { ...formatIdentity(f), ...details } };
}
function instanceForNode(d, id) {
  const s = d.sourceMap[id];
  return s?.areaId === void 0 ? void 0 : d.formatInstances?.find((f) => f.sectionId === s.sectionId && f.areaId === s.areaId && f.areaEntryIndex === s.areaEntryIndex && f.areaFormatId === s.areaFormatId);
}

// src/data/prepareAreas.ts
function prepareAreaValue(index, areaId, value, path, issues, warnings, missing, mode = "request") {
  const out = { kind: "area", originalCount: 0, entries: [], skippedIndices: [] }, a = index.byId.get(areaId);
  const fail = (p = path) => issues.push(issue("INVALID_DATA", p));
  if (!a) {
    fail();
    return out;
  }
  if (mode === "prepared") {
    if (!object(value) || !keys(value, ["kind", "originalCount", "entries", "skippedIndices"]) || value.kind !== "area" || !Number.isSafeInteger(value.originalCount) || value.originalCount < 0 || !Array.isArray(value.entries) || !Array.isArray(value.skippedIndices)) {
      fail();
      return out;
    }
    const count = value.originalCount, used = /* @__PURE__ */ new Set();
    let prev = -1;
    const valid = (n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n < count;
    for (const e of value.entries) {
      if (!object(e) || !keys(e, ["originalIndex", "format", "formatId", "data"]) || !valid(e.originalIndex) || e.originalIndex <= prev || used.has(e.originalIndex) || typeof e.format !== "string") {
        fail();
        continue;
      }
      prev = e.originalIndex;
      used.add(prev);
      const sf = a.formatsByKey.get(e.format);
      if (!sf || e.formatId !== sf.id) {
        fail();
        continue;
      }
      validateValues(sf.format.inputSchema, e.data, `${path}[${e.originalIndex}].data`, issues, [], "prepared");
    }
    prev = -1;
    for (const i of value.skippedIndices) {
      if (!valid(i) || i <= prev || used.has(i)) fail();
      else used.add(i);
      prev = i;
    }
    if (value.skippedIndices.length) fail(path + ".skippedIndices");
    if (used.size !== value.originalCount) fail();
    return value;
  }
  if (missing) {
    if (a.field.required) {
      issues.push(issue("MISSING_REQUIRED", path));
      return out;
    }
    value = own(a.field, "default") ? structuredClone(a.field.default) : [];
  }
  if (!Array.isArray(value)) {
    issues.push({ ...issue("TYPE_MISMATCH", path), expectedType: "array", actualType: typeof value });
    return out;
  }
  out.originalCount = value.length;
  for (const [i, e] of value.entries()) {
    const p = `${path}[${i}]`, errors = [], warn = [];
    if (!object(e) || !keys(e, ["format", "data"]) || typeof e.format !== "string" || !own(e, "data") || !object(e.data)) errors.push(issue("INVALID_DATA", p));
    const sf = object(e) && typeof e.format === "string" ? a.formatsByKey.get(e.format) : void 0;
    if (!errors.length && !sf) errors.push(issue("UNKNOWN_FORMAT", p + ".format"));
    const data = !errors.length && sf ? validateValues(sf.format.inputSchema, e.data, p + ".data", errors, warn) : {};
    if (errors.length) {
      issues.push(...errors);
    } else {
      out.entries.push({ originalIndex: i, format: e.format, formatId: sf.id, data });
      warnings.push(...warn);
    }
  }
  return out;
}

// src/data/numericValues.ts
var validNumber = (value) => typeof value === "number" && Number.isFinite(value) && Number.isSafeInteger(Math.trunc(value));
function formulaSource(value, schema, index) {
  if (!object(value) || !keys(value, ["operation", "source", "lookup"]) || value.operation !== "sum") return;
  const source = value.source;
  if (object(source) && own(source, "groupField")) {
    if (own(value, "lookup") || !keys(source, ["groupField", "arrayField", "valueField"])) return;
    const { groupField, arrayField: arrayField2, valueField: valueField2 } = source;
    if (!name(groupField) || !name(arrayField2) || !name(valueField2) || !own(schema.fields, groupField)) return;
    const groups = schema.fields[groupField];
    if (groups?.type !== "array" || !object(groups.items?.fields) || !own(groups.items.fields, arrayField2)) return;
    const array2 = groups.items.fields[arrayField2];
    if (array2?.type !== "array" || !object(array2.items?.fields) || !own(array2.items.fields, valueField2)) return;
    const field2 = array2.items.fields[valueField2];
    if (field2?.type === "number" && !field2.formula)
      return { area: { key: groupField, field: groups }, formatKey: void 0, arrayField: arrayField2, valueField: valueField2, array: array2, field: field2, lookup: void 0 };
    return;
  }
  if (!object(source) || !keys(source, ["areaId", "formatKey", "arrayField", "valueField"])) return;
  const { areaId, formatKey, arrayField, valueField } = source;
  if (!name(areaId) || !name(formatKey) || !name(arrayField) || !name(valueField)) return;
  const area = index.byId.get(areaId);
  if (!area || area.scope !== "section" || schema.fields[area.key] !== area.field) return;
  const fields = area.formatsByKey.get(formatKey)?.format.inputSchema?.fields;
  const array = fields && own(fields, arrayField) ? fields[arrayField] : void 0;
  if (array?.type !== "array" || !object(array.items?.fields) || !own(array.items.fields, valueField)) return;
  const field = array.items.fields[valueField];
  const context = { area, formatKey, arrayField, valueField, array };
  if (!own(value, "lookup")) return field?.type === "number" && !field.formula ? { ...context, field, lookup: void 0 } : void 0;
  const lookup = value.lookup;
  if (field?.type !== "string" || field.computed || !object(lookup) || !keys(lookup, ["arrayField", "keyField", "valueField"])) return;
  const { arrayField: tableKey, keyField: nameKey, valueField: numberKey } = lookup;
  if (!name(tableKey) || !name(nameKey) || !name(numberKey) || !own(schema.fields, tableKey)) return;
  const table = schema.fields[tableKey];
  if (table?.type !== "array" || !object(table.items?.fields) || !own(table.items.fields, nameKey) || !own(table.items.fields, numberKey)) return;
  const key = table.items.fields[nameKey], number2 = table.items.fields[numberKey];
  if (key?.type !== "string" || key.computed || number2?.type !== "number" || number2.formula) return;
  return { ...context, field, lookup: { tableKey, nameKey, numberKey, table, key, number: number2 } };
}
var ExactLookup = class {
  values = /* @__PURE__ */ new Map();
  add(key, value) {
    if (typeof key !== "string" || !key.trim()) return "Lookup name is empty";
    if (!validNumber(value)) return "Lookup value must be a Number";
    if (this.values.has(key)) return "Duplicate Lookup name: " + key;
    this.values.set(key, value);
  }
  get(key) {
    return typeof key === "string" ? this.values.get(key) : void 0;
  }
};
function numberParts(value) {
  const [mantissa, exponent = "0"] = Math.abs(value).toString().split("e");
  const [integer = "", fraction = ""] = mantissa.split(".");
  const digits = integer + fraction, point = integer.length + Number(exponent);
  const whole = point <= 0 ? "0" : digits.slice(0, point).padEnd(point, "0");
  const decimal = (point <= 0 ? "0".repeat(-point) + digits : digits.slice(point)).replace(/0+$/, "");
  return { whole, decimal };
}
var NumericSum = class {
  total = 0n;
  scale = 0;
  add(value) {
    const { whole, decimal } = numberParts(value);
    const scale = Math.max(this.scale, decimal.length);
    this.total *= 10n ** BigInt(scale - this.scale);
    const units = BigInt(whole + decimal.padEnd(scale, "0"));
    this.total += value < 0 ? -units : units;
    this.scale = scale;
  }
  value() {
    return Number(this.total.toString() + "e-" + this.scale);
  }
};

// src/data/computedValues.ts
function isComputedText(value, schema) {
  if (!object(value) || !object(value.inputs) || !keys(value.inputs, ["quantity", "unit"])) return false;
  if (value.calculation === "packageTotalInWords") {
    if (own(value, "format") && value.format !== "rectangularTank" && value.format !== "cylindricalTank") return false;
    if (!keys(value, ["calculation", "inputs", "arrayField", "format"]) || typeof value.arrayField !== "string" || !own(schema.fields, value.arrayField)) return false;
    const array = schema.fields[value.arrayField];
    if (array?.type !== "array" || !object(array.items) || !object(array.items.fields)) return false;
    schema = array.items;
  } else if (value.calculation !== "packageQuantityInWords" || !keys(value, ["calculation", "inputs"])) return false;
  const { quantity, unit } = value.inputs;
  if (quantity === unit) return false;
  return [quantity, unit].every((key) => typeof key === "string" && own(schema.fields, key) && schema.fields[key]?.type === "string" && !schema.fields[key].computed);
}
var small = ["ZERO", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"];
var tens = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];
var scales = ["", "THOUSAND", "MILLION", "BILLION", "TRILLION", "QUADRILLION"];
function groupWords(group) {
  const parts = [];
  if (group >= 100) parts.push(small[Math.floor(group / 100)], "HUNDRED");
  const rest = group % 100;
  if (rest >= 20) parts.push(tens[Math.floor(rest / 10)]);
  if (rest && rest < 20) parts.push(small[rest]);
  else if (rest % 10) parts.push(small[rest % 10]);
  return parts.join(" ");
}
function calculateComputedText(quantity, unit) {
  if (typeof quantity !== "string" || typeof unit !== "string") return void 0;
  const digits = quantity.trim().replaceAll(",", "").replace(/^0+(?=\d)/, "");
  if (!digits) return quantity.trim() === "" ? "" : void 0;
  if (!/^\d{1,15}$/.test(digits)) return void 0;
  const label = unit.trim().replace(/\s+/g, " ").toUpperCase();
  return "SAY 1 : " + englishInteger(digits) + (label ? " " + label : "") + " ONLY.";
}
function englishInteger(digits) {
  const parts = [];
  for (let end = digits.length, scale = 0; end > 0; end -= 3, scale++) {
    const group = Number(digits.slice(Math.max(0, end - 3), end));
    if (group) parts.unshift([groupWords(group), scales[scale]].filter(Boolean).join(" "));
  }
  return parts.join(" ") || small[0];
}
var PackageTotal = class {
  constructor(format) {
    this.format = format;
  }
  format;
  total = 0;
  unit = "";
  add(quantity, unit) {
    if (typeof quantity !== "string" || typeof unit !== "string") return false;
    const q = quantity.trim(), label = unit.trim().replace(/\s+/g, " ").toUpperCase();
    if (!/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(q) || !label || this.unit && this.unit !== label) return false;
    if (this.format === "rectangularTank" && label !== "TK") return false;
    if (this.format === "cylindricalTank" && label !== "ISO TANK") return false;
    const sum = this.total + Number(q.replaceAll(",", ""));
    if (!Number.isSafeInteger(sum) || sum >= 1e15) return false;
    this.total = sum;
    this.unit = label;
    return true;
  }
  text() {
    const words = englishInteger(String(this.total)).replace(/\b(TWENTY|THIRTY|FORTY|FIFTY|SIXTY|SEVENTY|EIGHTY|NINETY) (ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE)\b/g, "$1-$2");
    if (this.format === "cylindricalTank")
      return "( TOTAL : " + words + " TANK" + (this.total === 1 ? "" : "S") + ", CYLINDRICAL ONLY )";
    if (this.format === "rectangularTank" && this.unit)
      return "SAY " + this.total + " : " + words + " TANK" + (this.total === 1 ? "" : "S") + ", RECTANGULAR ONLY.";
    return this.unit ? "SAY : " + words + " " + this.unit + " ONLY." : "";
  }
};

// src/data/dateValues.ts
var DEFAULT_REPORT_TIME_ZONE = "Asia/Bangkok";
var dayPattern = /^(\d{4})-(\d{2})-(\d{2})$/;
var timestampPattern = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;
var zonePattern = /^(?:UTC|[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+)$/;
var formatters = /* @__PURE__ */ new Map();
function formatterFor(timeZone) {
  if (typeof timeZone !== "string" || timeZone.trim() !== timeZone || !zonePattern.test(timeZone)) return;
  const key = timeZone.toLowerCase();
  const cached = formatters.get(key);
  if (cached) return cached;
  try {
    const formatter = new Intl.DateTimeFormat("en-US-u-ca-gregory-nu-latn", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      era: "short"
    });
    formatters.set(key, formatter);
    return formatter;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return void 0;
  }
}
function validReportTimeZone(timeZone) {
  return formatterFor(timeZone) !== void 0;
}
function validCalendarDate(value) {
  if (value.length !== 10) return false;
  const match = dayPattern.exec(value);
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}
function normalizeReportDate(value, timeZone = DEFAULT_REPORT_TIME_ZONE) {
  if (validCalendarDate(value)) return value;
  const timestamp = timestampPattern.exec(value);
  if (!timestamp || timestamp[0] !== value || !validCalendarDate(timestamp[1])) return;
  const instant = Date.parse(value);
  const formatter = formatterFor(timeZone);
  if (!Number.isFinite(instant) || !formatter) return;
  const parts = Object.fromEntries(formatter.formatToParts(instant).map((part) => [part.type, part.value]));
  if (parts.era !== "AD" || !parts.year || !parts.month || !parts.day) return;
  const date = parts.year.padStart(4, "0") + "-" + parts.month + "-" + parts.day;
  return validCalendarDate(date) ? date : void 0;
}

// src/data/validateValues.ts
var actualType = (v) => v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "undefined" ? "null" : typeof v;
function validateValues(schema, input, path, issues, warnings, mode = "request", missing = false, areaIndex) {
  const out = mode === "prepared" && object(input) ? input : /* @__PURE__ */ Object.create(null);
  const store = (key, value) => {
    if (mode === "request") out[key] = value;
  };
  if (missing) {
    issues.push(issue("MISSING_REQUIRED", path));
  } else if (!object(input)) {
    issues.push({ ...issue("TYPE_MISMATCH", path), expectedType: "object", actualType: actualType(input) });
    return out;
  }
  const data = missing ? /* @__PURE__ */ Object.create(null) : input;
  for (const key of Object.keys(data)) if (!own(schema.fields, key)) {
    const d = { ...issue("UNKNOWN_VARIABLE", path + "." + key, "Undeclared variable"), action: "ignored" };
    if (mode === "prepared") issues.push(issue("INVALID_DATA", d.path));
    else warnings.push(d);
  }
  for (const [key, field] of Object.entries(schema.fields)) {
    const p = path + "." + key;
    if (field.type === "string" && field.computed || field.type === "number" && field.formula) continue;
    if (field.type === "area") {
      if (!areaIndex) issues.push(issue("INVALID_DATA", p));
      else store(key, prepareAreaValue(areaIndex, field.areaId, data[key], p, issues, warnings, !own(data, key), mode));
      continue;
    }
    if (!own(data, key)) {
      if (mode === "prepared" || field.required) {
        issues.push(issue(mode === "prepared" ? "INVALID_DATA" : "MISSING_REQUIRED", p));
        continue;
      }
      if (own(field, "default")) store(key, validateField(field, structuredClone(field.default), p, issues, warnings, mode));
      else store(key, field.type === "array" ? [] : field.type === "number" ? 0 : "");
    } else store(key, validateField(field, data[key], p, issues, warnings, mode));
  }
  for (const [key, field] of Object.entries(schema.fields)) {
    if (field.type === "number" && field.formula) {
      const p2 = path + "." + key, source = areaIndex && formulaSource(field.formula, schema, areaIndex);
      if (mode === "request" && own(data, key)) {
        issues.push(issue("INVALID_DATA", p2, "Formula variable is read-only"));
        continue;
      }
      const area = source && out[source.area.key];
      const entries = source?.formatKey === void 0 ? area : object(area) && area.kind === "area" ? area.entries : void 0;
      if (!source || !Array.isArray(entries)) {
        issues.push(issue("INVALID_DATA", p2));
        continue;
      }
      const sum = new NumericSum();
      const lookup = source.lookup && new ExactLookup();
      if (source.lookup && lookup) {
        const { tableKey, nameKey, numberKey, number: number2, table } = source.lookup, rows = out[tableKey];
        const original = mode === "request" ? own(data, tableKey) ? data[tableKey] : table.default : rows;
        if (Array.isArray(rows)) for (const [i, row] of rows.entries()) {
          const raw = Array.isArray(original) ? original[i] : void 0;
          if ((!object(raw) || !own(raw, numberKey)) && number2.default === void 0) {
            issues.push(issue("MISSING_REQUIRED", path + "." + tableKey + "[" + i + "]." + numberKey));
            continue;
          }
          const message = lookup.add(row?.[nameKey], row?.[numberKey]);
          if (message) issues.push(issue("INVALID_DATA", path + "." + tableKey + "[" + i + "]." + nameKey, message));
        }
      }
      for (const entry of entries) {
        if (source.formatKey !== void 0 && entry?.format !== source.formatKey) continue;
        const rows = (source.formatKey === void 0 ? entry : entry?.data)?.[source.arrayField];
        if (!Array.isArray(rows)) continue;
        for (const [i, row] of rows.entries()) {
          const raw = row?.[source.valueField], value = lookup ? lookup.get(raw) : raw;
          if (validNumber(value)) sum.add(value);
          else if (lookup) issues.push(issue("INVALID_DATA", path + "." + source.area.key + "[" + entry.originalIndex + "].data." + source.arrayField + "[" + i + "]." + source.valueField, "Lookup name not found"));
        }
      }
      const result2 = sum.value();
      if (!validNumber(result2) || mode === "prepared" && (!own(data, key) || data[key] !== result2)) issues.push(issue("INVALID_DATA", p2));
      else store(key, result2);
      continue;
    }
    if (field.type !== "string" || !field.computed) continue;
    const p = path + "." + key, { quantity, unit } = field.computed.inputs;
    if (mode === "request" && own(data, key)) {
      issues.push(issue("INVALID_DATA", p, "Computed variable is read-only"));
      continue;
    }
    let result;
    if (field.computed.calculation === "packageTotalInWords") {
      const total = new PackageTotal(field.computed.format), rows = out[field.computed.arrayField];
      if (!Array.isArray(rows)) continue;
      let valid = true;
      for (const [i, row] of rows.entries()) {
        if (!object(row) || !total.add(row[quantity], row[unit])) {
          issues.push(issue("INVALID_DATA", path + "." + field.computed.arrayField + "." + i, "Enter a whole package count and use the same unit for all rows"));
          valid = false;
          break;
        }
      }
      if (!valid) continue;
      result = total.text();
    } else result = calculateComputedText(out[quantity], out[unit]);
    if (result === void 0) {
      issues.push(issue("INVALID_DATA", path + "." + quantity, "Enter a non-negative whole package quantity"));
      continue;
    }
    if (mode === "prepared" && (!own(data, key) || data[key] !== result)) issues.push(issue("INVALID_DATA", p));
    else store(key, result);
  }
  return out;
}
function validateField(field, value, path, issues, warnings, mode = "request") {
  if (field.type === "area") {
    issues.push(issue("INVALID_DATA", path));
    return [];
  }
  if (field.type === "link") {
    if (mode === "prepared" && value === "" && !field.required && !own(field, "default")) return "";
    if (!validateLink(value)) {
      issues.push(issue("INVALID_DATA", path));
      return "";
    }
    return mode === "prepared" ? value : structuredClone(value);
  }
  if (field.type === "image") {
    if (typeof value !== "string") {
      issues.push({ ...issue("TYPE_MISMATCH", path), expectedType: "image", actualType: actualType(value) });
      return "";
    }
    if (!(value === "" && !field.required) && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) issues.push(issue("INVALID_DATA", path));
    return value;
  }
  if (field.type === "number") {
    if (!validNumber(value)) {
      issues.push({ ...issue("TYPE_MISMATCH", path), expectedType: "number", actualType: actualType(value) });
      return 0;
    }
    return value;
  }
  if (field.type === "date") {
    if (typeof value !== "string") {
      issues.push({ ...issue("TYPE_MISMATCH", path), expectedType: "date", actualType: actualType(value) });
      return "";
    }
    if (mode === "prepared") {
      if (validCalendarDate(value) || value === "" && !field.required && !own(field, "default")) return value;
    } else {
      const date = normalizeReportDate(value, field.timeZone);
      if (date !== void 0) return date;
    }
    issues.push(issue("INVALID_DATA", path, "Use a valid calendar date or a timestamp with an offset"));
    return "";
  }
  if (field.type === "string") {
    if (typeof value !== "string") {
      issues.push({ ...issue("TYPE_MISMATCH", path), expectedType: "string", actualType: actualType(value) });
      return "";
    }
    const canonicalEmpty = mode === "prepared" && !field.required && !own(field, "default") && value === "";
    if (!text(value) || field.allowEmpty === false && !value.trim() && !canonicalEmpty) issues.push(issue("INVALID_DATA", path));
    return value;
  }
  if (!Array.isArray(value)) {
    issues.push({ ...issue("TYPE_MISMATCH", path), expectedType: "array", actualType: actualType(value) });
    return [];
  }
  if (mode === "prepared") {
    value.forEach((item, index) => validateValues(field.items, item, `${path}[${index}]`, issues, warnings, mode));
    return value;
  }
  return value.map((item, index) => validateValues(field.items, item, `${path}[${index}]`, issues, warnings, mode));
}

// src/template/validateSchemas.ts
function validateSchemas(input, path, issues, item = false, images = false, links = false, itemImages = false, areas = false, maxArrayDepth = 1, arrayDepth = item ? 1 : 0, sectionComputed = false) {
  const start = issues.length, fail = (p) => issues.push(issue("INVALID_TEMPLATE", p));
  if (!object(input) || !keys(input, ["type", "fields"]) || input.type !== "object" || !object(input.fields)) {
    fail(path);
    return false;
  }
  if (item && itemImages && !Object.keys(input.fields).length) fail(path + ".fields");
  for (const [key, f] of Object.entries(input.fields)) {
    const p = path + ".fields." + key, before = issues.length;
    if (!name(key) || key.includes(".") || !object(f)) {
      fail(p);
      continue;
    }
    const common = ["type", "required", "default", "label", "description"];
    const properties = f.type === "area" ? ["areaId"] : f.type === "number" && sectionComputed ? ["formula"] : f.type === "string" ? ["allowEmpty", ...sectionComputed ? ["computed"] : []] : f.type === "date" ? ["timeZone"] : f.type === "array" ? ["items"] : [];
    if (!keys(f, [...common, ...properties])) fail(p);
    for (const k of ["required", "allowEmpty"]) if (own(f, k) && typeof f[k] !== "boolean") fail(p + "." + k);
    for (const k of ["label", "description"]) if (own(f, k) && typeof f[k] !== "string") fail(p + "." + k);
    if (own(f, "formula") && (!sectionComputed || f.type !== "number" || own(f, "required") || own(f, "default"))) fail(p + ".formula");
    if (own(f, "computed") && (!sectionComputed || f.type !== "string" || !isComputedText(f.computed, input) || ["required", "default", "allowEmpty"].some((key2) => own(f, key2)))) fail(p + ".computed");
    if (f.type === "date" && own(f, "timeZone") && !validReportTimeZone(f.timeZone)) fail(p + ".timeZone");
    if (f.type === "area" && areas && !item) {
      if (!name(f.areaId) || f.areaId.includes("~")) fail(p + ".areaId");
    } else if (f.type === "array" && arrayDepth < maxArrayDepth) validateSchemas(f.items, p + ".items", issues, true, images, links, itemImages, false, maxArrayDepth, arrayDepth + 1);
    else if (f.type !== "number" && f.type !== "string" && f.type !== "date" && !(f.type === "image" && images && (!item || itemImages)) && !(f.type === "link" && links)) fail(p + ".type");
    if (f.type !== "area" && issues.length === before && own(f, "default")) {
      const errors = [], warnings = [];
      validateField(f, f.default, p + ".default", errors, warnings);
      issues.push(...[...errors, ...warnings].map((e) => ({ ...e, code: "INVALID_TEMPLATE" })));
    }
  }
  return issues.length === start;
}

// src/template/groupLabels.ts
function validGroupLabel(r, nodes, schema) {
  const label = r.groupLabel;
  if (!object(label) || !keys(label, ["cellTemplateId", "emptyCellTemplateId"]) || !name(label.cellTemplateId) || !name(label.emptyCellTemplateId) || label.cellTemplateId === label.emptyCellTemplateId || r.pagination?.keepStart === false) return false;
  let column, span, key;
  for (const [rowId, cellId] of [[r.memberRepeat.rowTemplateId, label.cellTemplateId], [r.memberRepeat.emptyRowTemplateId, label.emptyCellTemplateId]]) {
    const row = nodes[rowId], cell = nodes[cellId];
    if (row?.type !== "table-row" || !Array.isArray(row.cellIds) || !row.cellIds.includes(cellId) || cell?.type !== "table-cell" || !object(cell.props) || own(cell.props, "rowSpan") || !Number.isSafeInteger(cell.props.columnIndex) || cell.props.columnIndex < 0 || !Array.isArray(cell.childIds) || cell.childIds.length !== 1) return false;
    const text2 = nodes[cell.childIds[0]];
    if (text2?.type !== "text-block" || !object(text2.props) || text2.props.heightMode === "fixed" || own(text2.props, "anchorId") || own(text2.props, "toc") || !Array.isArray(text2.children) || text2.children.length !== 1) return false;
    const ref = text2.children[0];
    if (!object(ref) || ref.type !== "field-ref" || ref.scope !== "group" || !name(ref.key) || !own(schema.fields, ref.key)) return false;
    const field = schema.fields[ref.key];
    if (field?.type !== "string" || field.required !== true || field.allowEmpty !== false) return false;
    const cs = cell.props.colSpan ?? 1;
    if (column !== void 0 && (column !== cell.props.columnIndex || span !== cs || key !== ref.key)) return false;
    column = cell.props.columnIndex;
    span = cs;
    key = ref.key;
  }
  return nodes[r.memberRepeat.emptyRowTemplateId]?.props?.allowBreak === false;
}

// src/template/rowGroups.ts
function validateRowGroups(input, nodes, scopes, repeatRows, cellOwners, declarationIds, path, issues, groupLabelSpans = false) {
  const rows = /* @__PURE__ */ new Map();
  const validId = (v) => name(v) && !v.includes("~");
  const ref = (v) => object(v) && keys(v, ["scope", "key"]) && name(v.key) && !v.key.includes(".");
  if (input === void 0) return rows;
  if (!Array.isArray(input)) {
    issues.push(issue("INVALID_TEMPLATE", path));
    return rows;
  }
  for (const [i, r] of input.entries()) {
    const p = path + `[${i}]`, fail = () => issues.push(issue("INVALID_TEMPLATE", p));
    if (!object(r) || !keys(r, ["id", "tableId", "rowTemplateIds", "source", "memberRepeat", "pagination", ...groupLabelSpans ? ["groupLabel", "summary"] : []]) || !validId(r.id) || declarationIds.has(r.id) || !validId(r.tableId) || !Array.isArray(r.rowTemplateIds) || r.rowTemplateIds.length < (groupLabelSpans && own(r, "groupLabel") ? 2 : 3) || !r.rowTemplateIds.every(validId) || new Set(r.rowTemplateIds).size !== r.rowTemplateIds.length || !ref(r.source) || !["global", "section", "local"].includes(r.source.scope) || !object(r.memberRepeat) || !keys(r.memberRepeat, ["rowTemplateId", "source", "emptyRowTemplateId"]) || !ref(r.memberRepeat.source) || r.memberRepeat.source.scope !== "group" || own(r, "pagination") && (!object(r.pagination) || !keys(r.pagination, ["keepStart"]) || typeof r.pagination.keepStart !== "boolean")) {
      fail();
      continue;
    }
    declarationIds.add(r.id);
    const table = own(nodes, r.tableId) ? nodes[r.tableId] : void 0, schema = scopes[r.source.scope];
    const field = schema && own(schema.fields, r.source.key) ? schema.fields[r.source.key] : void 0;
    if (table?.type !== "table" || !Array.isArray(table.rowIds) || field?.type !== "array") {
      fail();
      continue;
    }
    const inner = own(field.items.fields, r.memberRepeat.source.key) ? field.items.fields[r.memberRepeat.source.key] : void 0;
    const summary = r.summary;
    let totals;
    if (own(r, "summary")) {
      if (!own(r, "groupLabel") || !object(summary) || !keys(summary, ["rowTemplateId", "sumFields"]) || r.rowTemplateIds.length < 3 || summary.rowTemplateId !== r.rowTemplateIds.at(-1) || !Array.isArray(summary.sumFields) || !summary.sumFields.length || summary.sumFields.length > 64 || new Set(summary.sumFields).size !== summary.sumFields.length || inner?.type !== "array" || summary.sumFields.some((key) => !name(key) || !own(inner.items.fields, key) || inner.items.fields[key]?.type !== "number")) {
        issues.push(issue("INVALID_TEMPLATE", p + ".summary"));
        continue;
      }
      totals = { type: "object", fields: Object.fromEntries(summary.sumFields.map((key) => [key, { type: "number" }])) };
    }
    const start = table.rowIds.indexOf(r.rowTemplateIds[0]);
    if (inner?.type !== "array" || start < 0 || start < (table.props?.headerRowCount ?? 0) || r.rowTemplateIds.at(totals ? -3 : -2) !== r.memberRepeat.rowTemplateId || r.rowTemplateIds.at(totals ? -2 : -1) !== r.memberRepeat.emptyRowTemplateId || r.rowTemplateIds.some((id, j) => table.rowIds[start + j] !== id || rows.has(id) || repeatRows.has(id) || nodes[id]?.type !== "table-row" || !Array.isArray(nodes[id]?.cellIds) || nodes[id].cellIds.some((cid) => cellOwners.has(cid) || nodes[cid]?.childIds?.some((child) => nodes[child]?.type === "area")))) {
      fail();
      continue;
    }
    if (own(r, "groupLabel") && !validGroupLabel(r, nodes, field.items)) {
      issues.push(issue("INVALID_TEMPLATE", p + ".groupLabel"));
      continue;
    }
    for (const id of r.rowTemplateIds) rows.set(id, totals && id === summary.rowTemplateId ? { group: { type: "object", fields: {} }, item: totals } : { group: field.items, ...id === r.memberRepeat.rowTemplateId ? { item: inner.items } : {} });
  }
  return rows;
}

// src/composition/contents.ts
var MAX_CONTENTS_LEVEL = 3;
var contentsTitle = (node) => node.children.map((c) => c.type === "system-page-field" ? "" : c.type === "text" ? c.text : c.type === "line-break" ? " " : linkLabel(c)).join("").replace(/\s+/gu, " ").trim();
function collectContents(document, sectionId) {
  const roots = document.sections.filter((s) => s.role !== "cover" && (sectionId === void 0 || s.sectionId === sectionId)).flatMap((s) => s.rootIds);
  const result = [], pending = [...roots].reverse();
  while (pending.length) {
    const id = pending.pop(), node = document.nodes[id];
    if (node.type === "text-block" && node.props.toc) {
      const title = contentsTitle(node);
      if (!title) throw new LayoutError(id, "Contents heading is empty");
      result.push({ nodeId: id, anchorId: node.props.anchorId, level: node.props.toc.level, title });
    } else if (node.type === "columns") pending.push(...node.columns.flatMap((c) => c.childIds).reverse());
    else if (node.type === "table") pending.push(...[...node.rowIds].reverse());
    else if (node.type === "table-row") pending.push(...[...node.cellIds].reverse());
    else if (node.type === "table-cell") pending.push(...[...node.childIds].reverse());
  }
  return result;
}

// src/composition/tableGrid.ts
var TableGridError = class extends Error {
  constructor(nodeId, property) {
    super("Invalid table grid: " + property);
    this.nodeId = nodeId;
    this.property = property;
  }
  nodeId;
  property;
};
function resolveTableGrid(table, nodes) {
  const bad = (id, p) => {
    throw new TableGridError(id, p);
  };
  const cells = [];
  let explicit = false, implicit = false;
  table.rowIds.forEach((rid, row) => {
    const r = nodes[rid];
    if (r?.type !== "table-row") return bad(rid, "row");
    r.cellIds.forEach((id, index) => {
      const c = nodes[id];
      if (c?.type !== "table-cell") return bad(id, "cell");
      const props = c.props;
      const placed = ["columnIndex", "rowSpan", "colSpan"].some((key) => Object.hasOwn(props, key));
      if (placed) explicit = true;
      else implicit = true;
      const column = placed ? props.columnIndex : index, rs = props.rowSpan === void 0 ? 1 : props.rowSpan, cs = props.colSpan === void 0 ? 1 : props.colSpan;
      if (!Number.isSafeInteger(column) || column < 0 || !Number.isSafeInteger(rs) || rs < 1 || !Number.isSafeInteger(cs) || cs < 1) return bad(id, "span");
      if (column + cs > table.columns.length || row + rs > table.rowIds.length) return bad(id, "bounds");
      if (row < table.props.headerRowCount && row + rs > table.props.headerRowCount) return bad(id, "header");
      cells.push({ id, row, column, rowSpan: rs, colSpan: cs });
    });
  });
  if (explicit && implicit) bad(table.id, "mixed placement");
  let active = [];
  const starts = /* @__PURE__ */ new Map();
  for (const c of cells) {
    const list = starts.get(c.row) ?? [];
    list.push(c);
    starts.set(c.row, list);
  }
  for (let row = 0; row < table.rowIds.length; row++) {
    active = active.filter((c) => c.row + c.rowSpan > row);
    active.push(...starts.get(row) ?? []);
    active.sort((a, b) => a.column - b.column);
    let end = 0;
    for (const c of active) {
      if (c.column !== end) bad(c.id, c.column < end ? "overlap" : "hole");
      end = c.column + c.colSpan;
    }
    if (end !== table.columns.length) bad(table.rowIds[row], "coverage");
  }
  return { rowIds: table.rowIds, columnCount: table.columns.length, explicit, cells };
}

// src/binding/dateDisplay.ts
var dateDisplays = ["iso", "dmy", "th-short"];
var thaiMonths = ["\u0E21.\u0E04.", "\u0E01.\u0E1E.", "\u0E21\u0E35.\u0E04.", "\u0E40\u0E21.\u0E22.", "\u0E1E.\u0E04.", "\u0E21\u0E34.\u0E22.", "\u0E01.\u0E04.", "\u0E2A.\u0E04.", "\u0E01.\u0E22.", "\u0E15.\u0E04.", "\u0E1E.\u0E22.", "\u0E18.\u0E04."];
function displayDate(date, display) {
  if (!date || display === "iso") return date;
  const year = date.slice(0, 4);
  const month = date.slice(5, 7);
  const day = date.slice(8, 10);
  if (display === "dmy") return day + "/" + month + "/" + year;
  return Number(day) + " " + thaiMonths[Number(month) - 1] + " " + (Number(year) + 543);
}

// src/template/validateGraph.ts
function validateGraph(input, ctx, path = "fragment") {
  return validateGraphWithIds(input, ctx, path).issues;
}
function validateGraphWithIds(input, ctx, path) {
  let currentNode;
  const issues = [], fail = (p, nodeId = currentNode) => issues.push({ ...issue("INVALID_TEMPLATE", p), ...nodeId === void 0 ? {} : { nodeId } });
  if (!object(input) || !keys(input, ["rootIds", "nodes"]) || !Array.isArray(input.rootIds) || !object(input.nodes)) {
    fail(path);
    return { issues };
  }
  const scopes = ctx.scopeSchemas ?? { global: ctx.globalSchema, local: ctx.localSchema };
  const scopeNames = [...Object.keys(scopes), "item", ...ctx.rowGroups ? ["group"] : []];
  const nodes = input.nodes, ids = /* @__PURE__ */ new Set(), parents = /* @__PURE__ */ new Map(), edges = /* @__PURE__ */ new Map();
  const cellTextIds = /* @__PURE__ */ new Set();
  if (ctx.cellContent) {
    for (const n of Object.values(nodes)) if (object(n) && n.type === "table-cell" && Array.isArray(n.childIds)) {
      for (const id of n.childIds) if (typeof id === "string") cellTextIds.add(id);
    }
  }
  const validId = (id) => name(id) && (ctx.resolved === true || !id.includes("~"));
  const unique = (id, p) => {
    if (!validId(id) || ids.has(id)) fail(p);
    else ids.add(id);
  };
  const refs = (value, p) => {
    if (!Array.isArray(value) || !value.every(validId)) {
      fail(p);
      return [];
    }
    return value;
  };
  const scalarRef = (v) => object(v) && keys(v, ["scope", "key"]) && scopeNames.includes(v.scope) && name(v.key) && !v.key.includes(".");
  const repeatItems = /* @__PURE__ */ new Map();
  for (const [index, r] of ctx.repeats.entries()) {
    const p = path + `.repeats[${index}]`;
    if (!object(r) || !keys(r, ["tableId", "rowTemplateId", "source"]) || !name(r.tableId) || !name(r.rowTemplateId) || !object(r.source) || !keys(r.source, ["scope", "key"]) || !Object.keys(scopes).includes(r.source.scope) || !name(r.source.key)) {
      fail(p);
      continue;
    }
    const table = own(nodes, r.tableId) ? nodes[r.tableId] : null;
    const schema = scopes[r.source.scope];
    const field = schema && own(schema.fields, r.source.key) ? schema.fields[r.source.key] : void 0;
    if (!object(table) || table.type !== "table" || !Array.isArray(table.rowIds) || !table.rowIds.includes(r.rowTemplateId) || table.rowIds.indexOf(r.rowTemplateId) < (table.props?.headerRowCount ?? 0) || repeatItems.has(r.rowTemplateId) || field?.type !== "array") {
      fail(p);
      continue;
    }
    repeatItems.set(r.rowTemplateId, field.items);
  }
  const cellItems = /* @__PURE__ */ new Map(), cellOwners = /* @__PURE__ */ new Set(), repeatIds = /* @__PURE__ */ new Set();
  for (const [index, r] of (ctx.cellRepeats ?? []).entries()) {
    const p = path + `.cellRepeats[${index}]`;
    if (!ctx.itemImages || !object(r) || !keys(r, ["id", "cellId", "childTemplateIds", "source"]) || !validId(r.id) || repeatIds.has(r.id) || !validId(r.cellId) || cellOwners.has(r.cellId) || !Array.isArray(r.childTemplateIds) || !r.childTemplateIds.length || !r.childTemplateIds.every(validId) || new Set(r.childTemplateIds).size !== r.childTemplateIds.length || !object(r.source) || !keys(r.source, ["scope", "key"]) || !Object.keys(scopes).includes(r.source.scope) || !name(r.source.key)) {
      fail(p);
      continue;
    }
    repeatIds.add(r.id);
    cellOwners.add(r.cellId);
    const cell = own(nodes, r.cellId) ? nodes[r.cellId] : void 0;
    const schema = scopes[r.source.scope];
    const field = schema && own(schema.fields, r.source.key) ? schema.fields[r.source.key] : void 0;
    if (!object(cell) || cell.type !== "table-cell" || !Array.isArray(cell.childIds) || field?.type !== "array") {
      fail(p);
      continue;
    }
    const start = cell.childIds.indexOf(r.childTemplateIds[0]);
    if (start < 0 || r.childTemplateIds.some((id, i) => cell.childIds[start + i] !== id || !own(nodes, id) || !["text-block", "image"].includes(nodes[id]?.type))) {
      fail(p);
      continue;
    }
    const forbidden = Object.values(nodes).some((n) => n?.type === "table" && Array.isArray(n.rowIds) && n.rowIds.some((rid, i) => (i < (n.props?.headerRowCount ?? 0) || repeatItems.has(rid)) && Array.isArray(nodes[rid]?.cellIds) && nodes[rid].cellIds.includes(r.cellId)));
    if (forbidden) {
      fail(p);
      continue;
    }
    for (const id of r.childTemplateIds) cellItems.set(id, field.items);
  }
  const groupRows = validateRowGroups(ctx.rowGroups ? ctx.groupDeclarations : void 0, nodes, scopes, repeatItems, cellOwners, repeatIds, path + ".rowGroups", issues, ctx.groupLabelSpans);
  for (const [id, n] of Object.entries(nodes)) {
    currentNode = id;
    const p = path + ".nodes." + id;
    unique(id, p);
    if (!object(n) || n.id !== id) {
      fail(p);
      continue;
    }
    let children = [];
    if (n.type === "page-break" && ctx.pageBreaks) {
      if (!keys(n, ["id", "type"]) || !input.rootIds.includes(id)) fail(p);
    } else if (n.type === "line" && ctx.heightModes) {
      if (!keys(n, ["id", "type", "props"]) || !object(n.props) || !keys(n.props, ["lineStyle", "align", "width", "thickness", "color", "spaceBefore", "spaceAfter"])) {
        fail(p);
        continue;
      }
      for (const key of lineStrokeErrors(n.props)) fail(p + ".props." + key);
      if (own(n.props, "align") && !["left", "center", "right"].includes(n.props.align)) fail(p + ".props.align");
      if (own(n.props, "color") && (typeof n.props.color !== "string" || !/^([0-9a-fA-F]{6})$/.test(n.props.color))) fail(p + ".props.color");
      for (const key of ["width", "thickness", "spaceBefore", "spaceAfter"]) if (own(n.props, key)) {
        const v = n.props[key];
        if (!object(v) || !keys(v, ["value", "unit"]) || !["pt", "mm"].includes(v.unit) || typeof v.value !== "number" || !Number.isFinite(v.value) || v.value < 0 || ["width", "thickness"].includes(key) && v.value === 0 || !Number.isFinite(toPt(v))) fail(p + ".props." + key);
      }
    } else if (n.type === "text-block") {
      const flowingParagraph = (ctx.assembly || ctx.resolved) && !ctx.bandText && object(n.props) && n.props.heightMode !== "fixed";
      const inlineStyleAllowed = !ctx.bandText && (cellTextIds.has(id) || flowingParagraph && Array.isArray(n.children) && n.children.every((child) => ["text", "field-ref", "line-break"].includes(child?.type)));
      if (!keys(n, ["id", "type", "role", "props", "children"]) || !object(n.role) || !keys(n.role, ["role"]) || n.role.role !== "paragraph" || !object(n.props) || !keys(n.props, ctx.links ? ["textStyleId", "sizing", ...ctx.heightModes ? ["heightMode", "height", "verticalAlign"] : [], "anchorId", ...ctx.contents ? ["toc"] : [], ...ctx.bandText || cellTextIds.has(id) || flowingParagraph ? ["textAlign"] : [], ...!ctx.bandText && cellTextIds.has(id) ? ["keepTogether"] : [], ...ctx.bandText ? ["pageFieldLayout"] : [], ...ctx.bandText && cellTextIds.has(id) ? ["outline"] : []] : ["textStyleId", "sizing"]) || !name(n.props.textStyleId) || !own(ctx.styles, n.props.textStyleId) || !Array.isArray(n.children)) {
        fail(p);
        continue;
      }
      if (own(n.props, "keepTogether") && typeof n.props.keepTogether !== "boolean") fail(p + ".props.keepTogether");
      if (own(n.props, "outline") && typeof n.props.outline !== "boolean") fail(p + ".props.outline");
      if (own(n.props, "textAlign") && !["left", "center", "right"].includes(n.props.textAlign)) fail(p + ".props.textAlign");
      if (own(n.props, "pageFieldLayout") && (n.props.pageFieldLayout !== "compact" || !n.children.some((c) => c?.type === "system-page-field"))) fail(p + ".props.pageFieldLayout");
      if (n.children.some((c) => c?.type === "system-page-field") && n.props.textAlign && n.props.textAlign !== "left" && n.props.pageFieldLayout !== "compact") fail(p + ".props.pageFieldLayout");
      if (own(n.props, "heightMode") && !["content", "fixed"].includes(n.props.heightMode)) fail(p + ".props.heightMode");
      if (n.props.heightMode === "fixed") {
        const h = n.props.height;
        if (!ctx.fixedRootIds?.includes(id) || !object(h) || !keys(h, ["value", "unit"]) || !["mm", "pt"].includes(h.unit) || typeof h.value !== "number" || !Number.isFinite(h.value) || h.value <= 0 || !Number.isFinite(toPt(h))) fail(p + ".props.height");
        if (own(n.props, "verticalAlign") && !["top", "center", "bottom"].includes(n.props.verticalAlign)) fail(p + ".props.verticalAlign");
        if (own(n.props, "sizing")) fail(p + ".props.sizing");
      } else if (own(n.props, "height") || own(n.props, "verticalAlign")) fail(p + ".props.height");
      if (own(n.props, "sizing") && (!object(n.props.sizing) || !keys(n.props.sizing, ["mode"]) || n.props.sizing.mode !== "content")) fail(p + ".props.sizing");
      if (own(n.props, "anchorId") && !(typeof n.props.anchorId === "string" ? name(n.props.anchorId) && !/[\x00-\x1f\x7f]/.test(n.props.anchorId) : !ctx.resolved && scalarRef(n.props.anchorId))) fail(p + ".props.anchorId");
      if (own(n.props, "toc") && (!ctx.contents || !object(n.props.toc) || !keys(n.props.toc, ["level"]) || !Number.isInteger(n.props.toc.level) || n.props.toc.level < 1 || n.props.toc.level > MAX_CONTENTS_LEVEL || !own(n.props, "anchorId"))) fail(p + ".props.toc");
      for (const [i, c] of n.children.entries()) {
        const cp = p + `.children[${i}]`;
        if (!object(c)) {
          fail(cp);
          continue;
        }
        unique(c.id, cp + ".id");
        if (own(c, "textStyleId") && (!inlineStyleAllowed || !name(c.textStyleId) || !own(ctx.styles, c.textStyleId))) fail(cp + ".textStyleId");
        if (own(c, "styleOverride")) {
          const override = c.styleOverride;
          const libraryFamily = (id2) => {
            const style = name(id2) && own(ctx.styles, id2) ? ctx.styles[id2] : void 0;
            return object(style) && style.font?.kind === "library";
          };
          if (!inlineStyleAllowed || own(c, "textStyleId") || !object(override) || !keys(override, ["bold", "fontSizePt", "italic", "color", "underline", "familyStyleId"]) || own(override, "familyStyleId") && (!libraryFamily(override.familyStyleId) || !libraryFamily(n.props?.textStyleId)) || ["bold", "italic", "underline"].some((key) => own(override, key) && typeof override[key] !== "boolean") || own(override, "color") && (typeof override.color !== "string" || !/^([0-9a-fA-F]{6})$/.test(override.color)) || own(override, "fontSizePt") && (typeof override.fontSizePt !== "number" || !Number.isFinite(override.fontSizePt) || override.fontSizePt <= 0)) fail(cp + ".styleOverride");
        }
        if (c.type === "text") {
          if (!keys(c, ["id", "type", "text", "textStyleId", "styleOverride"]) || !text(c.text) || !c.text.length) fail(cp);
        } else if (c.type === "system-page-field") {
          if (!ctx.pageFields || !keys(c, ["id", "type", "field", "width"]) || !["current", "total", "sectionTotal"].includes(c.field) || !object(c.width) || !keys(c.width, ["value", "unit"]) || !["mm", "pt"].includes(c.width.unit) || typeof c.width.value !== "number" || !Number.isFinite(c.width.value) || c.width.value <= 0 || !Number.isFinite(toPt(c.width))) fail(cp);
        } else if (c.type === "line-break") {
          if (!keys(c, ["id", "type"])) fail(cp);
        } else if (c.type === "field-ref" && !ctx.resolved) {
          if (!keys(c, ["id", "type", "scope", "key", "numberDisplay", "dateDisplay", "textStyleId", "styleOverride"]) || !scopeNames.includes(c.scope) || !name(c.key) || c.key.includes(".") || own(c, "numberDisplay") && !["digits", "words-th", "words-en"].includes(c.numberDisplay) || own(c, "dateDisplay") && !dateDisplays.includes(c.dateDisplay)) fail(cp);
        } else if (ctx.links && ["url", "link", "reference"].includes(c.type)) {
          const { id: _, targetInstanceKey, ...command } = c;
          if (targetInstanceKey !== void 0 && (!ctx.assembly || c.type !== "reference" || typeof targetInstanceKey !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(targetInstanceKey))) fail(cp + ".targetInstanceKey");
          const candidate = Object.fromEntries(Object.entries(command).map(([key, value]) => [key, !ctx.resolved && key !== "type" && scalarRef(value) ? key === "url" || key === "value" ? "https://example.com" : "bound" : value]));
          if (!validateLink(candidate)) fail(cp);
        } else fail(cp);
      }
      if (ctx.resolved && own(n.props, "toc") && !issues.length && !contentsTitle(n)) fail(p + ".props.toc");
    } else if (n.type === "area" && ctx.areas && !ctx.resolved) {
      if (!keys(n, ["id", "type", "props"]) || !object(n.props) || !keys(n.props, ["areaId", "verticalAlign", "minPreviousRows", "minPreviousItems"]) || own(n.props, "minPreviousRows") && own(n.props, "minPreviousItems") || ["minPreviousRows", "minPreviousItems"].some((key) => own(n.props, key) && (!Number.isSafeInteger(n.props[key]) || n.props[key] < 1)) || !validId(n.props.areaId) || own(n.props, "verticalAlign") && !["top", "bottom"].includes(n.props.verticalAlign)) fail(p);
    } else if (n.type === "table-of-contents" && ctx.contents) {
      if (!keys(n, ["id", "type", "props"]) || !object(n.props) || !keys(n.props, ["textStyleId", ...ctx.scopedContents ? ["scope"] : []]) || !name(n.props.textStyleId) || !own(ctx.styles, n.props.textStyleId)) fail(p);
      if (ctx.scopedContents && (!object(n.props?.scope) || !keys(n.props.scope, ["kind"]) || !["section", "document"].includes(n.props.scope.kind))) fail(p + ".props.scope");
    } else if (n.type === "image" && ctx.images) {
      if (!keys(n, ["id", "type", "props"]) || !object(n.props) || !keys(n.props, ["width", "height", "align", ctx.resolved ? "resourceId" : "source"])) {
        fail(p);
        continue;
      }
      if (own(n.props, "align") && !["left", "center", "right"].includes(n.props.align)) fail(p + ".props.align");
      if (ctx.resolved) {
        if (typeof n.props.resourceId !== "string" || n.props.resourceId.length > 128) fail(p + ".props.resourceId");
      } else {
        const s = n.props.source;
        if (!object(s) || !keys(s, ["scope", "key"]) || ![...Object.keys(scopes), ...ctx.itemImages ? ["item"] : [], ...ctx.rowGroups ? ["group"] : []].includes(s.scope) || !name(s.key) || s.key.includes(".")) fail(p + ".props.source");
      }
      for (const key of ["width", "height"]) {
        const v = n.props[key];
        if (!object(v) || !keys(v, ["value", "unit"]) || !["pt", "mm"].includes(v.unit) || typeof v.value !== "number" || !Number.isFinite(v.value) || v.value <= 0) fail(p + ".props." + key);
      }
    } else if (n.type === "columns" && ctx.bodyColumns) {
      if (!keys(n, ["id", "type", "props", "columns"]) || !object(n.props) || !keys(n.props, ["gap"]) || !Array.isArray(n.columns) || !n.columns.length) {
        fail(p);
        continue;
      }
      if (own(n.props, "gap")) {
        const g = n.props.gap;
        if (!object(g) || !keys(g, ["unit", "value"]) || !["mm", "pt"].includes(g.unit) || typeof g.value !== "number" || g.value < 0 || !Number.isFinite(toPt(g))) fail(p + ".props.gap");
      }
      let total = 0;
      for (const [i, c] of n.columns.entries()) {
        const at = p + ".columns[" + i + "]";
        if (!object(c) || !keys(c, ["weight", "childIds"]) || !Number.isFinite(c.weight) || c.weight <= 0) {
          fail(at);
          continue;
        }
        total += c.weight;
        for (const cid of refs(c.childIds, at + ".childIds")) {
          const child = own(nodes, cid) ? nodes[cid] : void 0;
          if (child?.type === "table" && !ctx.bandText) {
            if (child.props?.extendVerticalBordersToBodyEnd || child.props?.extendVerticalBordersToEnding || child.rowGroups?.length) fail(at + ".childIds");
          } else if (!["text-block", "image", "line"].includes(child?.type)) fail(at + ".childIds");
          children.push(cid);
        }
      }
      if (!Number.isFinite(total)) fail(p + ".columns");
    } else if (n.type === "table") {
      if (!keys(n, ["id", "type", "props", "columns", "rowIds", ...ctx.resolved && ctx.rowGroups ? ["rowGroups"] : []]) || !object(n.props) || !keys(n.props, ["headerRowCount", "repeatHeaderRows", ...ctx.cellContent ? ["headerFillColor", "borderColor", "borderStyle", "borderWidth", "borders", ...!ctx.bandText ? ["extendVerticalBordersToBodyEnd", "extendVerticalBordersToEnding"] : [], ...ctx.bodyColumns ? ["tableOffsetRatio"] : []] : []]) || !Number.isInteger(n.props.headerRowCount) || n.props.headerRowCount < 0 || n.props.headerRowCount > 1 || typeof n.props.repeatHeaderRows !== "boolean" || !Array.isArray(n.columns) || !n.columns.length) {
        fail(p);
        continue;
      }
      if (own(n.props, "tableOffsetRatio") && (!validTableOffset(n.props.tableOffsetRatio) || n.props.extendVerticalBordersToBodyEnd)) fail(p + ".props.tableOffsetRatio");
      if (own(n.props, "extendVerticalBordersToEnding") && (typeof n.props.extendVerticalBordersToEnding !== "boolean" || n.props.extendVerticalBordersToEnding && n.props.extendVerticalBordersToBodyEnd)) fail(p + ".props.extendVerticalBordersToEnding");
      if (own(n.props, "extendVerticalBordersToBodyEnd") && typeof n.props.extendVerticalBordersToBodyEnd !== "boolean") fail(p + ".props.extendVerticalBordersToBodyEnd");
      for (const key of tableStrokeErrors(n.props)) fail(p + ".props." + key);
      for (const k of ["headerFillColor", "borderColor"]) if (own(n.props, k) && (typeof n.props[k] !== "string" || !/^([0-9a-fA-F]{6})$/.test(n.props[k]))) fail(p + ".props." + k);
      for (const c of n.columns) if (!object(c) || !keys(c, ["width"]) || !object(c.width) || !keys(c.width, ["unit", "value"]) || !["mm", "pt"].includes(c.width.unit) || typeof c.width.value !== "number" || !Number.isFinite(c.width.value) || c.width.value <= 0) fail(p + ".columns");
      children = refs(n.rowIds, p + ".rowIds");
      if (n.props.headerRowCount > children.length) fail(p + ".props.headerRowCount");
      for (const rid of children) {
        const row = own(nodes, rid) ? nodes[rid] : null;
        if (!object(row) || row.type !== "table-row" || !Array.isArray(row.cellIds) || !ctx.merged && row.cellIds.length !== n.columns.length) fail(p + ".rowIds");
      }
    } else if (n.type === "table-row") {
      if (!keys(n, ["id", "type", "props", "cellIds"]) || !object(n.props) || !keys(n.props, ["allowBreak"]) || typeof n.props.allowBreak !== "boolean") fail(p);
      children = refs(n.cellIds, p + ".cellIds");
      if (!children.length && !ctx.merged) fail(p + ".cellIds");
      for (const cid of children) if (!own(nodes, cid) || nodes[cid]?.type !== "table-cell") fail(p + ".cellIds");
    } else if (n.type === "table-cell") {
      if (!keys(n, ["id", "type", "props", "childIds"]) || !object(n.props) || !keys(n.props, [...ctx.merged ? ["columnIndex", "rowSpan", "colSpan"] : [], ...ctx.cellContent ? ["padding", "fillColor"] : []])) fail(p);
      if (object(n.props) && own(n.props, "fillColor") && (typeof n.props.fillColor !== "string" || !/^([0-9a-fA-F]{6})$/.test(n.props.fillColor))) fail(p + ".props.fillColor");
      if (object(n.props) && own(n.props, "padding")) {
        const padding = n.props.padding;
        if (!ctx.cellContent || !object(padding) || !keys(padding, ["top", "right", "bottom", "left"])) fail(p + ".props.padding");
        else for (const [side, v] of Object.entries(padding)) if (!object(v) || !keys(v, ["value", "unit"]) || !["pt", "mm"].includes(v.unit) || typeof v.value !== "number" || !Number.isFinite(v.value) || v.value < 0 || !Number.isFinite(toPt(v))) fail(p + ".props.padding." + side);
      }
      children = refs(n.childIds, p + ".childIds");
      for (const cid of children) if (!own(nodes, cid) || !["text-block", ...ctx.cellContent ? ["image", "line"] : [], ...ctx.areas && !ctx.resolved ? ["area"] : [], ...ctx.bandText && children.length === 1 ? ["frame"] : []].includes(nodes[cid]?.type)) fail(p + ".childIds");
    } else if (n.type === "frame") {
      const props = n.props;
      if (!ctx.bandText || !keys(n, ["id", "type", "props", "childIds"]) || !object(props) || !keys(props, ["width", "height", "minHeight", "padding", "border"])) {
        fail(p);
        continue;
      }
      children = refs(n.childIds, p + ".childIds");
      if (children.some((cid) => !own(nodes, cid) || nodes[cid]?.type !== "text-block") || children.length === 0 !== own(props, "height") || own(props, "height") && own(props, "minHeight")) fail(p + ".childIds");
      const length = (v, minimum) => object(v) && keys(v, ["unit", "value"]) && ["pt", "mm"].includes(v.unit) && typeof v.value === "number" && Number.isFinite(toPt(v)) && v.value >= minimum;
      for (const key of ["width", "height", "minHeight"]) if (own(props, key) && (!length(props[key], 0) || props[key].value === 0)) fail(p + ".props." + key);
      if (own(props, "padding") && (!object(props.padding) || !keys(props.padding, ["top", "right", "bottom", "left"]) || Object.values(props.padding).some((value) => !length(value, 0)))) fail(p + ".props.padding");
      if (own(props, "border") && (!object(props.border) || !keys(props.border, ["width", "color"]) || own(props.border, "width") && !portableStrokeWidth(props.border.width, "single") || own(props.border, "color") && (typeof props.border.color !== "string" || !/^[0-9a-fA-F]{6}$/.test(props.border.color)))) fail(p + ".props.border");
    } else fail(p + ".type");
    edges.set(id, children);
    for (const cid of children) {
      if (!own(nodes, cid)) fail(p + ".references");
      parents.set(cid, (parents.get(cid) ?? 0) + 1);
    }
  }
  if (ctx.merged && issues.length === 0) {
    for (const n of Object.values(nodes)) if (n.type === "table") {
      try {
        const grid = resolveTableGrid(n, nodes);
        if (ctx.cellContent) for (const c of grid.cells) {
          const padding = nodes[c.id].props.padding;
          const width = n.columns.slice(c.column, c.column + c.colSpan).reduce((sum, column) => sum + toPt(column.width), 0);
          const left = padding?.left === void 0 ? 4 : toPt(padding.left), right = padding?.right === void 0 ? 4 : toPt(padding.right);
          if (!Number.isFinite(width - left - right) || width - left - right <= 0) fail(path + ".nodes." + c.id + ".props.padding", c.id);
        }
        for (const c of grid.cells) if (c.rowSpan > 1 && grid.rowIds.slice(c.row, c.row + c.rowSpan).some((id) => repeatItems.has(id) || groupRows.has(id))) fail(path + ".nodes." + c.id + ".props.rowSpan", c.id);
      } catch (e) {
        if (e instanceof TableGridError) fail(path + ".nodes." + e.nodeId + "." + e.property, e.nodeId);
        else fail(path + ".nodes." + n.id, n.id);
      }
    }
  }
  if (ctx.contents) {
    const tocs = Object.values(nodes).filter((n) => n?.type === "table-of-contents");
    if (!ctx.scopedContents && tocs.length > 1) fail(path + ".contents");
    else if (ctx.scopedContents && !ctx.resolved) {
      for (const kind of ["section", "document"]) if (tocs.filter((n) => n.props?.scope?.kind === kind).length > 1) fail(path + ".contents");
    }
  }
  currentNode = void 0;
  const roots = refs(input.rootIds, path + ".rootIds");
  if (!roots.length && !ctx.allowEmptyRoots) fail(path + ".rootIds");
  for (const id of roots) {
    parents.set(id, (parents.get(id) ?? 0) + 1);
    if (!own(nodes, id) || !["text-block", "table", ...ctx.bodyColumns ? ["columns"] : [], ...ctx.bandText ? ["frame"] : [], ...ctx.pageBreaks ? ["page-break"] : [], ...ctx.heightModes ? ["line"] : [], ...ctx.images ? ["image"] : [], ...ctx.contents ? ["table-of-contents"] : [], ...ctx.areas && !ctx.resolved ? ["area"] : []].includes(nodes[id]?.type)) fail(path + ".rootIds");
  }
  for (const id of Object.keys(nodes)) if (parents.get(id) !== 1) fail(path + ".nodes." + id + ".parent", id);
  const active = /* @__PURE__ */ new Set(), visited = /* @__PURE__ */ new Set();
  const visit = (root) => {
    const pending = [{ id: root, item: void 0, group: void 0, leave: false }];
    while (pending.length) {
      const step = pending.pop(), id = step.id;
      if (step.leave) {
        active.delete(id);
        continue;
      }
      if (active.has(id)) {
        fail(path + ".nodes." + id + ".cycle", id);
        continue;
      }
      if (visited.has(id)) continue;
      active.add(id);
      visited.add(id);
      const rowGroup = groupRows.get(id), group = rowGroup?.group ?? step.group;
      const item = rowGroup ? rowGroup.item : cellItems.get(id) ?? repeatItems.get(id) ?? step.item, n = nodes[id];
      if (n?.type === "text-block" && Array.isArray(n.children) && !ctx.resolved) {
        const checkRef = (v, link = false) => {
          const schema = v.scope === "item" ? item : v.scope === "group" ? group : scopes[v.scope];
          const type = schema && typeof v.key === "string" && own(schema.fields, v.key) ? schema.fields[v.key]?.type : void 0;
          if (own(v, "numberDisplay") && type !== "number" || own(v, "dateDisplay") && type !== "date" || type !== "string" && !(link && (type === "number" || type === "date" || ctx.links && type === "link"))) fail(path + ".nodes." + id + ".bindings", id);
        };
        if (scalarRef(n.props?.anchorId)) checkRef(n.props.anchorId);
        for (const c of n.children) {
          if (c?.type === "field-ref") checkRef(c, true);
          else if (c && ["url", "link", "reference"].includes(c.type)) {
            for (const v of Object.values(c)) if (scalarRef(v)) checkRef(v);
          }
        }
      }
      if (n?.type === "image" && !ctx.resolved) {
        const s = n.props?.source, schema = s?.scope === "item" ? ctx.itemImages ? item : void 0 : s?.scope === "group" ? group : scopes[s?.scope];
        if (!schema || !own(schema.fields, s?.key) || schema.fields[s.key]?.type !== "image") fail(path + ".nodes." + id + ".props.source", id);
      }
      pending.push({ id, item, group, leave: true });
      for (const cid of [...edges.get(id) ?? []].reverse()) pending.push({ id: cid, item, group, leave: false });
    }
  };
  for (const id of roots) visit(id);
  for (const id of Object.keys(nodes)) if (!visited.has(id)) {
    fail(path + ".nodes." + id + ".orphan");
    visit(id);
  }
  return issues.length ? { issues } : { issues, ids };
}

// src/template/pageBands.ts
var bandLength = (v) => object(v) && keys(v, ["value", "unit"]) && ["mm", "pt"].includes(v.unit) && typeof v.value === "number" && Number.isFinite(v.value) && v.value >= 0;
function flatBandFragment(b) {
  return { rootIds: b.fragment.rootIds.flatMap((id) => {
    const n = b.fragment.nodes[id];
    return n?.type === "columns" ? n.columns.flatMap((c) => c.childIds) : [id];
  }), nodes: Object.fromEntries(Object.entries(b.fragment.nodes).filter(([, n]) => n.type !== "columns")) };
}
var hasBandTables = (band) => band?.rootIds.some((id) => band.nodes[id]?.type === "table") ?? false;
function continuationBand(band) {
  const excluded = new Set(band.firstPageOnly);
  return excluded.size ? { ...band, rootIds: band.rootIds.filter((id) => !excluded.has(id)) } : band;
}
function validatePageBand(b, styles, path, resolved = false, scopeSchemas, sourceSectionId = path, pageFields = false, assembly = false) {
  const issues = [], fail = (p) => issues.push(issue("INVALID_TEMPLATE", p));
  const allowed = resolved ? ["rootIds", "nodes", "sourceMap", "baseTextStyleId", "sizing", "gap", "placement", "firstPageOnly", "finalImageIds", "firstNodeIds", "lastNodeIds"] : ["inputSchema", "fragment", "baseTextStyleId", "sizing", "gap", "placement", "firstPageOnly", "finalImageIds", "firstNodeIds", "lastNodeIds"];
  if (!object(b) || !keys(b, allowed) || !object(styles) || !own(styles, b.baseTextStyleId)) {
    fail(path);
    return issues;
  }
  const minimum = styles[b.baseTextStyleId]?.lineHeightPt;
  if (typeof minimum !== "number" || !Number.isFinite(minimum) || minimum <= 0) {
    fail(path + ".baseTextStyleId");
    return issues;
  }
  if (own(b, "placement")) {
    const p = b.placement;
    if (!object(p) || !keys(p, ["mode", "left", "right", "offset"]) || p.mode !== "page" || !bandLength(p.left) || !bandLength(p.right) || !bandLength(p.offset)) fail(path + ".placement");
  }
  if (own(b, "gap") && !bandLength(b.gap)) fail(path + ".gap");
  if (own(b, "sizing")) {
    const s = b.sizing;
    if (!object(s) || !["content", "fixed"].includes(s.mode)) fail(path + ".sizing");
    else if (s.mode === "fixed") {
      if (!keys(s, ["mode", "height"]) || !bandLength(s.height) || toPt(s.height) < minimum) fail(path + ".sizing.height");
    } else {
      if (!keys(s, ["mode", "minHeight", "maxHeight"])) fail(path + ".sizing");
      for (const k of ["minHeight", "maxHeight"]) if (own(s, k) && (!bandLength(s[k]) || toPt(s[k]) < minimum)) fail(path + ".sizing." + k);
      if (bandLength(s.minHeight) && bandLength(s.maxHeight) && toPt(s.minHeight) > toPt(s.maxHeight)) fail(path + ".sizing");
    }
  }
  const empty = { type: "object", fields: {} };
  if (!resolved) {
    validateSchemas(b.inputSchema, path + ".inputSchema", issues, false, true, true);
    if (object(b.inputSchema?.fields)) {
      for (const [key, f2] of Object.entries(b.inputSchema.fields)) if (!object(f2) || !["string", "number", "date", "image", "link"].includes(f2.type)) fail(path + ".inputSchema.fields." + key);
    }
  }
  const f = resolved ? { rootIds: b.rootIds, nodes: b.nodes } : b.fragment;
  if (!object(f) || !keys(f, ["rootIds", "nodes"]) || !Array.isArray(f.rootIds) || !object(f.nodes)) {
    fail(path + ".fragment");
    return issues;
  }
  if (!validBandRules(b, f.nodes)) fail(path + ".pageVisibility");
  if (own(b, "finalImageIds") && (!path.endsWith(".footer") || !Array.isArray(b.finalImageIds) || new Set(b.finalImageIds).size !== b.finalImageIds.length || b.finalImageIds.some((id) => typeof id !== "string" || !own(f.nodes, id) || f.nodes[id]?.type !== "image"))) fail(path + ".finalImageIds");
  if (own(b, "firstPageOnly") && (!Array.isArray(b.firstPageOnly) || new Set(b.firstPageOnly).size !== b.firstPageOnly.length || b.firstPageOnly.some((id) => typeof id !== "string" || !f.rootIds.includes(id)))) fail(path + ".firstPageOnly");
  const referenced = /* @__PURE__ */ new Set(), cellChildren = /* @__PURE__ */ new Set(), frameChildren = /* @__PURE__ */ new Set();
  for (const n of Object.values(f.nodes)) {
    if (object(n) && Array.isArray(n.childIds)) {
      if (n.type === "table-cell") for (const id of n.childIds) cellChildren.add(id);
      if (n.type === "frame") for (const id of n.childIds) frameChildren.add(id);
    }
  }
  for (const [id, n] of Object.entries(f.nodes)) {
    if (!object(n) || n.id !== id || !name(id)) {
      fail(path + ".nodes." + id);
      continue;
    }
    if (n.type === "columns") {
      if (!f.rootIds.includes(id) || !keys(n, ["id", "type", "props", "columns"]) || !object(n.props) || !keys(n.props, ["gap"]) || own(n.props, "gap") && !bandLength(n.props.gap) || !Array.isArray(n.columns) || !n.columns.length) {
        fail(path + ".nodes." + id);
        continue;
      }
      for (const c of n.columns) {
        if (!object(c) || !keys(c, ["weight", "childIds"]) || typeof c.weight !== "number" || !Number.isFinite(c.weight) || c.weight <= 0 || !Array.isArray(c.childIds)) {
          fail(path + ".nodes." + id);
          continue;
        }
        for (const child of c.childIds) {
          if (!["text-block", "image", "line", "frame"].includes(f.nodes[child]?.type) || referenced.has(child) || f.rootIds.includes(child)) fail(path + ".nodes." + id);
          referenced.add(child);
        }
      }
    } else if (!["text-block", "image", "line", "table", "table-row", "table-cell", "frame"].includes(n.type)) fail(path + ".nodes." + id);
    if (n.type === "text-block" && Array.isArray(n.children) && n.children.some((c) => object(c) && c.type === "system-page-field")) {
      if (frameChildren.has(id) || cellChildren.has(id) && n.props?.pageFieldLayout !== "compact") fail(path + ".nodes." + id + ".children");
    }
    if (n.type === "text-block" && object(n.props) && (own(n.props, "toc") || own(n.props, "anchorId") || n.props.heightMode === "fixed")) fail(path + ".nodes." + id + ".props");
  }
  if (f.rootIds.some((id) => f.nodes[id]?.type === "frame")) fail(path + ".rootIds");
  if (new Set(f.rootIds).size !== f.rootIds.length) fail(path + ".rootIds");
  if (issues.length) return issues;
  const flat = flatBandFragment({ fragment: f });
  issues.push(...validateGraph(flat, { assembly, bandText: true, pageFields, styles, scopeSchemas, globalSchema: resolved ? empty : b.inputSchema, localSchema: empty, repeats: [], allowEmptyRoots: true, heightModes: true, resolved, images: true, links: true, merged: true, cellContent: true }, path + ".fragment"));
  if (!resolved && !scopeSchemas) for (const n of Object.values(flat.nodes)) {
    if (n.type === "image" && n.props.source?.scope !== "global") fail(path + ".nodes." + n.id);
    for (const c of n.children ?? []) {
      if (c.scope !== void 0 && c.scope !== "global") fail(path + ".nodes." + n.id);
      for (const v of Object.values(c)) if (object(v) && own(v, "scope") && v.scope !== "global") fail(path + ".nodes." + n.id);
    }
  }
  if (resolved) {
    if (!object(b.sourceMap)) fail(path + ".sourceMap");
    else {
      const expected = /* @__PURE__ */ new Set();
      for (const n of Object.values(f.nodes)) {
        expected.add(n.id);
        for (const c of n.children ?? []) expected.add(c.id);
      }
      for (const id of expected) {
        const s = b.sourceMap[id];
        if (!object(s) || !keys(s, ["origin", "sectionId", "sourceId"]) || s.origin !== "authored" || s.sectionId !== sourceSectionId || !name(s.sourceId)) fail(path + ".sourceMap." + id);
      }
      for (const id of Object.keys(b.sourceMap)) if (!expected.has(id)) fail(path + ".sourceMap." + id);
    }
  }
  return issues;
}
function validBandRules(b, nodes) {
  const seen = /* @__PURE__ */ new Set();
  for (const field of ["firstNodeIds", "lastNodeIds", "firstPageOnly", "finalImageIds"]) {
    if (!own(b, field)) continue;
    if (!Array.isArray(b[field])) return false;
    for (const id of b[field]) {
      if (typeof id !== "string" || seen.has(id) || !object(nodes) || !own(nodes, id)) return false;
      seen.add(id);
    }
  }
  return true;
}
function bandVisibility(b) {
  const collect = (ids = []) => {
    const result = /* @__PURE__ */ new Set(), pending = [...ids];
    while (pending.length) {
      const id = pending.pop();
      if (result.has(id)) continue;
      result.add(id);
      const node = b?.nodes[id];
      if (!node) continue;
      if (node.type === "columns") {
        for (const col of node.columns) for (const child of col.childIds) pending.push(child);
      } else if (node.type === "table" || node.type === "table-row" || node.type === "table-cell" || node.type === "frame") {
        const children = node.type === "table" ? node.rowIds : node.type === "table-row" ? node.cellIds : node.childIds;
        for (const child of children) pending.push(child);
      }
    }
    return result;
  };
  return { first: collect(b?.firstNodeIds), last: collect(b?.lastNodeIds) };
}

// src/template/pageNumbering.ts
function normalizeNumbering(s) {
  const n = s.numbering ?? { mode: s.role === "cover" ? "exclude" : "continue" };
  return { ...n, visibility: s.role === "cover" ? "hide" : n.visibility ?? "show", ...n.mode === "restart" ? { startAt: n.startAt ?? 1 } : {} };
}
function validateNumbering(s, path) {
  const errors = [], fail = (p) => errors.push(issue("INVALID_TEMPLATE", p)), n = s.numbering;
  if (n !== void 0 && (!object(n) || !keys(n, ["mode", "visibility", ...n.mode === "restart" ? ["startAt"] : []]) || !["continue", "restart", "exclude"].includes(n.mode) || own(n, "visibility") && !["show", "hide"].includes(n.visibility) || own(n, "startAt") && (!Number.isSafeInteger(n.startAt) || n.startAt < 1))) {
    fail(path + ".numbering");
    return errors;
  }
  if (s.role === "cover" && n?.visibility === "show") fail(path + ".numbering");
  if (s.role === "cover" || n?.mode === "exclude") {
    for (const k of ["header", "footer"]) for (const node of Object.values(s[k]?.fragment?.nodes ?? s[k]?.nodes ?? {})) for (const c of node.children ?? []) if (c.type === "system-page-field" && c.field === "current") fail(path + "." + k + ".nodes." + node.id + ".children." + c.id);
  }
  return errors;
}

// src/layout/systemPageCounting.ts
function assignSystemPageNumbers(document, draw) {
  if (![18, 19, 20].includes(document.nodeModelVersion))
    return;
  const sections = new Map(document.sections.map((s) => [s.sectionId, s])), seen = /* @__PURE__ */ new Set();
  let last = 0, total = 0;
  for (const page of draw.pages) {
    const s = sections.get(page.sectionId);
    if (!s)
      throw new LayoutError("page", "Unknown page Section", page.sectionId);
    const n = normalizeNumbering(s), first = !seen.has(s.sectionId);
    seen.add(s.sectionId);
    let current = null;
    if (n.mode !== "exclude") {
      current = first && n.mode === "restart" ? n.startAt : last + 1;
      if (!Number.isSafeInteger(current) || current < 1)
        throw new LayoutError(s.rootIds[0] ?? "page", "Page number exceeds safe integer", s.sectionId, "numbering");
      last = current;
      total++;
    }
    page.pageNumbering = { current, total: 0, visibility: page.pageRole === "cover" || page.pageRole === "blank" ? "hide" : n.visibility };
    page.countedPageNumber = current;
  }
  for (const page of draw.pages)
    page.pageNumbering.total = total;
}

// src/layout/measurePageFieldText.ts
async function measurePageFieldText(node, style, width, runtime) {
  const commands = [], slots = [];
  let x = 0, y = 0, serial = 0, pending = [];
  const newline = () => {
    x = 0;
    y += style.lineHeightPt;
  };
  const flush = async () => {
    if (!pending.length) return;
    const chunk = { ...node, children: pending };
    let lines;
    if (width - x < 1e-6) newline();
    try {
      lines = await measureText(chunk, style, width, runtime, width - x);
    } catch (e) {
      if (x === 0 || !(e instanceof LayoutError) || !/whole grapheme/.test(e.message)) throw e;
      newline();
      lines = await measureText(chunk, style, width, runtime);
    }
    for (const [i, line] of lines.entries()) {
      if (i) newline();
      if (line.run) {
        commands.push({ ...line.run, id: `field-static-${serial++}`, bounds: { ...line.run.bounds, xPt: x + line.run.bounds.xPt, yPt: y } });
        x += line.occupiedWidthPt ?? line.run.bounds.xPt + line.run.bounds.widthPt;
      }
    }
    pending = [];
  };
  for (const c of node.children) {
    if (c.type === "system-page-field") {
      await flush();
      const w = toPt(c.width);
      if (w > width + 1e-6) throw new LayoutError(node.id, "Page field slot exceeds band width", void 0, "children." + c.id);
      if (x + w > width + 1e-6) newline();
      slots.push({ nodeId: node.id, fieldId: c.id, field: c.field, xPt: x, yPt: y, widthPt: w, style });
      x += w;
    } else if (c.type === "line-break") {
      await flush();
      newline();
    } else pending.push(c);
  }
  await flush();
  return { heightPt: y + style.lineHeightPt, commands, slots };
}

// src/composition/resolveInlineStyle.ts
function resolveInlineStyle(base, override, styles) {
  let result = base;
  const family = override?.familyStyleId && styles?.[override.familyStyleId];
  if (family && "font" in base && "font" in family && base.font.kind === "library" && family.font.kind === "library") {
    result = { ...base, font: { ...base.font, releaseId: family.font.releaseId } };
  }
  if (override?.color !== void 0) result = { ...result, color: override.color };
  if (override?.underline !== void 0) result = { ...result, underline: override.underline };
  if (override?.fontSizePt !== void 0) result = { ...result, fontSize: { unit: "pt", value: override.fontSizePt } };
  if (override?.bold === void 0 && override?.italic === void 0) return result;
  if ("font" in result) {
    if (result.font.kind === "unselected") return result;
    return { ...result, font: { ...result.font, weight: override.bold === void 0 ? result.font.weight : override.bold ? 700 : 400, style: override.italic === void 0 ? result.font.style : override.italic ? "italic" : "normal" } };
  }
  return { ...result, fontWeight: override.bold === void 0 ? result.fontWeight : override.bold ? "bold" : "normal", ...override.italic === void 0 ? {} : { fontStyle: override.italic ? "italic" : "normal" } };
}

// src/layout/measureStyledCell.ts
async function measureStyledCell(node, styles, width, runtime) {
  const base = node.props.textStyleId;
  const effectiveStyles = /* @__PURE__ */ new Map();
  const spans = [];
  let text2 = "";
  for (const child of node.children) {
    if (child.type === "line-break") {
      text2 += "\n";
      continue;
    }
    if (child.type !== "text") throw new LayoutError(node.id, "Unsupported inline in styled cell");
    const start = text2.length;
    text2 += child.text.replace(/\r\n?/g, "\n").replace(/\t/g, " ");
    const resolved = resolveInlineStyle(styles[child.textStyleId ?? base], child.styleOverride, styles);
    const style = JSON.stringify(resolved);
    effectiveStyles.set(style, resolved);
    const color = resolved.color?.toUpperCase() ?? "000000";
    const underline = resolved.underline ?? false;
    const last = spans.at(-1);
    if (last?.style === style && last.color === color && last.underline === underline && last.end === start) last.end = text2.length;
    else spans.push({ start, end: text2.length, style, color, underline });
  }
  const boundaries = [...new Intl.Segmenter("th", { granularity: "grapheme" }).segment(text2)].map((g) => g.index);
  boundaries.push(text2.length);
  let index = 0;
  for (const span of spans) {
    while (boundaries[index] < span.start) index++;
    span.start = boundaries[index];
    while (boundaries[index] < span.end) index++;
    span.end = boundaries[index];
  }
  const cache = /* @__PURE__ */ new Map();
  async function line(start, end) {
    let advance = 0, left = 0, right = 0, above = 0, below = 0;
    const runs = [];
    for (const span of spans) {
      const a = Math.max(span.start, start), b = Math.min(span.end, end);
      if (a >= b) continue;
      const key = JSON.stringify([span.style, a, b]);
      let piece = cache.get(key);
      if (!piece) {
        const part = { ...node, children: [{ id: node.id, type: "text", text: text2.slice(a, b) }] };
        [piece] = await measureText(part, effectiveStyles.get(span.style), 1e8, runtime);
        cache.set(key, piece);
      }
      const run = piece.run;
      const shift = run.bounds.xPt;
      left = Math.min(left, advance - shift);
      right = Math.max(right, advance - shift + piece.occupiedWidthPt);
      runs.push({ ...run, color: span.color, ...span.underline ? { underline: true } : {}, bounds: { ...run.bounds, xPt: advance } });
      advance += run.bounds.widthPt;
      const baseline = run.baselineOffsetPt;
      above = Math.max(above, baseline);
      below = Math.max(below, piece.heightPt - baseline);
    }
    const heightPt = runs.length ? above + below : styles[base].lineHeightPt;
    for (const run of runs) {
      run.bounds.xPt -= left;
      run.bounds.heightPt = heightPt;
      run.lineHeightPt = heightPt;
      run.baselineOffsetPt = above;
    }
    return { runs, heightPt, occupiedWidthPt: right - left };
  }
  const result = [];
  let offset = 0;
  for (const paragraph of text2.split("\n")) {
    if (!paragraph) result.push(await line(offset, offset));
    const wrapped = await wrapParagraph(
      paragraph,
      await runtime.breaks(paragraph),
      async (start, end) => (await line(offset + start, offset + end)).occupiedWidthPt <= width + 1e-6,
      async (start, end) => {
        result.push(await line(offset + start, offset + end));
      }
    );
    if (!wrapped) throw new LayoutError(node.id, "A whole grapheme cannot fit the content width");
    offset += paragraph.length + 1;
  }
  return result;
}

// src/composition/frame.ts
function frameBox(frame, availableWidth) {
  const p = frame.props, width = p.width ? toPt(p.width) : availableWidth;
  const stroke = { style: "single", widthPt: p.border?.width ? toPt(p.border.width) : 0.5, color: p.border?.color?.toUpperCase() ?? "000000" };
  const inset = (side) => stroke.widthPt + (p.padding?.[side] ? toPt(p.padding[side]) : 0);
  const left = inset("left"), right = inset("right"), top = inset("top"), bottom = inset("bottom");
  const innerWidth = width - left - right;
  const fixedHeight = p.height ? toPt(p.height) : void 0;
  const minHeight = Math.max(top + bottom, p.minHeight ? toPt(p.minHeight) : 0);
  return {
    width,
    innerWidth,
    left,
    right,
    top,
    bottom,
    stroke,
    fixedHeight,
    minHeight,
    fits: width <= availableWidth + 1e-6 && innerWidth > 0 && (fixedHeight === void 0 || fixedHeight >= minHeight)
  };
}

// src/layout/measureCellContent.ts
function resolveCellPadding(padding) {
  const side = (key) => padding?.[key] === void 0 ? 4 : toPt(padding[key]);
  return { top: side("top"), right: side("right"), bottom: side("bottom"), left: side("left") };
}
async function measureCellContent(d, childIds, contentWidth, runtime, rowId) {
  const items = [];
  for (const id of childIds) {
    const n = d.nodes[id];
    if (n?.type === "text-block") {
      const inset = n.props.outline ? 2 : 0, width = contentWidth - 2 * inset;
      if (inset && width <= 0) throw new LayoutError(id, "Text outline exceeds cell content width");
      const style = d.styles[n.props.textStyleId];
      if (n.props.pageFieldLayout === "compact") {
        items.push({ kind: "text-line", nodeId: id, heightPt: style.lineHeightPt, line: { heightPt: style.lineHeightPt } });
        continue;
      }
      const plain = () => measureText(n, style, width, runtime);
      const styled = n.children.some((c) => c.type === "text" && (c.textStyleId || c.styleOverride));
      const cache = runtime.browserCache;
      const lines = styled ? await measureStyledCell(n, d.styles, width, runtime) : cache && n.children.every((c) => c.type === "text" || c.type === "line-break") ? await cache.measure(n, style, width, fontIdForStyle(style, runtime), plain, rowId) : await plain();
      for (const measured of lines) {
        const remaining = width - (measured.occupiedWidthPt ?? 0), offset = inset + (n.props.textAlign === "center" ? remaining / 2 : n.props.textAlign === "right" ? remaining : 0);
        if (offset && measured.runs) for (const run of measured.runs) run.bounds.xPt += offset;
        const line = offset && measured.run ? { ...measured, run: { ...measured.run, bounds: { ...measured.run.bounds, xPt: measured.run.bounds.xPt + offset } } } : measured;
        items.push({ kind: "text-line", nodeId: id, heightPt: line.heightPt, line });
      }
    } else if (n?.type === "line") {
      const rule = measureRule(n, contentWidth);
      items.push({ kind: "rule", nodeId: id, heightPt: rule.height, rule });
    } else if (n?.type === "image") {
      const frameWidth = toPt(n.props.width), heightPt = toPt(n.props.height);
      if (frameWidth > contentWidth + 1e-6) throw new LayoutError(id, "Image frame exceeds cell content width");
      items.push({ kind: "image-frame", nodeId: id, heightPt, frameWidth, align: n.props.align ?? "left", resourceId: n.props.resourceId });
    } else if (n?.type === "frame") {
      const box = frameBox(n, contentWidth);
      if (!box.fits) throw new LayoutError(id, "Frame exceeds available width or fixed height");
      const children = await measureCellContent(d, n.childIds, box.innerWidth, runtime, rowId);
      const heightPt = box.fixedHeight ?? Math.max(box.minHeight, box.top + box.bottom + children.reduce((sum, line) => sum + line.heightPt, 0));
      items.push({ kind: "frame", nodeId: id, heightPt, box, items: children });
    } else throw new LayoutError(id, "Unsupported cell content");
  }
  return items;
}

// src/layout/nativeTableProbe.ts
function nativeTableProbe(tableId, cell, runtime) {
  const box = runtime.spacingProbe?.nativeTableBox?.(tableId), padding = resolveCellPadding(cell.props.padding);
  if (box && (!Number.isFinite(box.borderPt) || box.borderPt < 0 || box.borderPt > 1)) throw new LayoutError(tableId, "Invalid native table border");
  if (box) {
    padding.top += box.borderPt / 2;
    padding.bottom += box.borderPt / 2;
  }
  const item = (v) => {
    if (!box?.quantizeTextToTwips || v.kind !== "text-line") return v;
    const heightPt = Math.round(v.heightPt * 20) / 20;
    if (heightPt <= 0) throw new LayoutError(v.nodeId, "Invalid native table line height");
    return { ...v, heightPt, line: { ...v.line, heightPt } };
  };
  return { padding, item };
}

// src/layout/cellTableFlow.ts
var eps = 1e-6;
async function cellTableFlow(d, t, runtime, s) {
  for await (const _ of tablePages(d, t, runtime, s)) s.nextPage();
}
async function* tablePages(d, t, runtime, s) {
  const pass = s.pass?.table === t ? s.pass : void 0;
  const grid = pass?.cells ? void 0 : resolveTableGrid(t, d.nodes);
  const widths = t.columns.map((c) => toPt(c.width));
  if (widths.some((w) => w <= 0) || widths.reduce((a, b) => a + b, 0) > s.availableWidth + eps) throw new LayoutError(t.id, "Table columns exceed available content width");
  const xs = [0];
  for (const w of widths) xs.push(xs.at(-1) + w);
  const labelIds = new Set((t.rowGroups ?? []).flatMap((g) => g.groupLabel ? [g.groupLabel.cellId] : []));
  const cells = pass?.cells ?? [];
  const measure = async (c) => {
    if (runtime.checkpoint) await runtime.checkpoint();
    const n = d.nodes[c.id];
    if (n?.type !== "table-cell") throw new LayoutError(c.id, "Expected cell");
    const probe = nativeTableProbe(t.id, n, runtime), padding = probe.padding, contentWidth = xs[c.column + c.colSpan] - xs[c.column] - padding.left - padding.right;
    if (Object.values(padding).some((v) => !Number.isFinite(v) || v < 0)) throw new LayoutError(c.id, "Invalid converted cell padding");
    if (!Number.isFinite(contentWidth) || contentWidth <= 0) throw new LayoutError(c.id, "Cell padding leaves no content width");
    let offset = padding.top;
    const lines = [];
    for (const measured of await measureCellContent(d, n.childIds, contentWidth, runtime, t.rowIds[c.row])) {
      const line = probe.item(measured);
      lines.push({ line, offset, drawn: false });
      offset += line.heightPt;
    }
    const cell = { ...c, padding, contentWidth, lines, fillColor: n.props.fillColor ?? (c.row < t.props.headerRowCount ? t.props.headerFillColor : void 0) };
    if (labelIds.has(c.id)) {
      const text2 = d.nodes[n.childIds[0]];
      if (text2?.type !== "text-block") throw new LayoutError(c.id, "Expected group label text");
      const continued = { ...text2, children: [...text2.children, { id: text2.id + "~group-label-continuation", type: "text", text: " (\u0E15\u0E48\u0E2D)" }] };
      let measured;
      const continuation = async () => measured ?? (measured = await measureCellContent({ ...d, nodes: { ...d.nodes, [text2.id]: continued } }, n.childIds, contentWidth, runtime)), first2 = lines.map((l) => l.line);
      cell.label = { first: first2, continuation, active: first2, shown: false, windowFrom: 0 };
      cell.lines = [];
    }
    return cell;
  };
  const canBatch = runtime.nativeCellBatch && !s.bounded && !runtime.checkpoint && !runtime.browserCache && !runtime.spacingProbe && !t.rowGroups?.length;
  const shortText = (c) => {
    if (c.rowSpan !== 1 || c.colSpan !== 1) return false;
    const n = d.nodes[c.id];
    if (n?.type !== "table-cell" || n.childIds.length !== 1) return false;
    const block = d.nodes[n.childIds[0]];
    if (block?.type !== "text-block" || block.props.pageFieldLayout || block.children.length !== 1) return false;
    const leaf = block.children[0];
    return leaf.type === "text" && !leaf.styleOverride && !leaf.textStyleId && leaf.text.length <= 256;
  };
  const pause = !s.minPreviousRows && grid && s.pauseAfterPage && !pass && !s.bounded && !runtime.browserCache && !runtime.spacingProbe && !t.props.headerRowCount && !t.rowGroups?.length && (s.source || t.rowIds.length >= 100) && grid.cells.every((c) => {
    const cell = d.nodes[c.id];
    if (c.rowSpan !== 1 || c.colSpan !== 1 || cell?.type !== "table-cell" || cell.childIds.length !== 1) return false;
    const block = d.nodes[cell.childIds[0]];
    return block?.type === "text-block" && !block.props.keepTogether && !block.props.pageFieldLayout;
  }) ? s.pauseAfterPage : void 0;
  if (s.source && !pause) throw new LayoutError(t.id, "Unsupported partial table");
  const measureRange = async (start, until, out) => {
    if (grid) for (let i = start; i < until; ) {
      let end = i;
      if (canBatch) while (end < until && end - i < 8 && shortText(grid.cells[end])) end++;
      if (end - i < 2) {
        out.push(await measure(grid.cells[i++]));
        continue;
      }
      for (const item of await Promise.allSettled(grid.cells.slice(i, end).map(measure))) {
        if (item.status === "rejected") throw item.reason;
        out.push(item.value);
      }
      i = end;
    }
  };
  if (grid && !pause) await measureRange(0, grid.cells.length, cells);
  const headerCount = t.props.headerRowCount, headerCells = cells.filter((c) => c.row < headerCount);
  const body = cells.filter((c) => c.row >= headerCount).map((c) => ({ ...c, row: c.row - headerCount }));
  const keptParagraphs = [];
  for (const cell of body) {
    for (let i = 0; i < cell.lines.length; ) {
      const first2 = cell.lines[i++];
      const block = d.nodes[first2.line.nodeId];
      if (block?.type !== "text-block" || !block.props.keepTogether) continue;
      let last = first2;
      while (i < cell.lines.length && cell.lines[i].line.nodeId === block.id) last = cell.lines[i++];
      if (last !== first2) keptParagraphs.push({ cell, first: first2, last });
    }
  }
  const labelsById = new Map(body.filter((c) => c.label).map((c) => [c.id, c]));
  const rowIds = pause ? [] : t.rowIds.slice(headerCount);
  const rowPositions = new Map(rowIds.map((id, i) => [id, i]));
  const starts = (t.rowGroups ?? []).flatMap((group, index) => group.keepStart ? [{ group, index, start: rowPositions.get(group.prefixRowIds[0] ?? group.firstMemberRowId), member: rowPositions.get(group.firstMemberRowId), relaxed: false }] : []);
  const labelHeight = (c) => c.padding.top + c.label.active.reduce((sum, line) => sum + line.heightPt, 0) + c.padding.bottom;
  const cellsByRow = /* @__PURE__ */ new Map();
  for (const c of body) {
    const list = cellsByRow.get(c.row) ?? [];
    list.push(c);
    cellsByRow.set(c.row, list);
  }
  const omitOversizedImages = (list, capacity) => {
    for (const c of list) {
      let offset = c.padding.top;
      const retained = [];
      for (const item of c.lines) {
        if (item.line.kind === "image-frame" && item.line.heightPt + c.padding.top + c.padding.bottom > capacity + eps && s.omitImage?.(item.line.nodeId)) continue;
        retained.push({ ...item, offset });
        offset += item.line.heightPt;
      }
      c.lines = retained;
    }
  };
  omitOversizedImages(headerCells, Math.max(s.bottom - s.top, s.nextCapacity ?? 0));
  const headerHeight = headerCount ? Math.max(0, ...headerCells.map((c) => (c.lines.at(-1)?.offset ?? c.padding.top) + (c.lines.at(-1)?.line.heightPt ?? 0) + c.padding.bottom)) : 0;
  if (headerHeight > Math.max(s.bottom - s.top, s.nextCapacity ?? 0) + eps) {
    if (s.bounded) throw new FormatStop("height-limit", [formatCursor(d, t.id, "node", { nodeType: "table" })]);
    throw new LayoutError(t.id, "Header exceeds page content height");
  }
  const stroke = runtime.spacingProbe?.rowStrokePt?.(t.id) ?? 0;
  if (!Number.isFinite(stroke) || stroke < 0 || stroke > 1) throw new LayoutError(t.id, "Invalid spacing probe row stroke");
  if (stroke && (headerCount || body.some((c) => c.rowSpan !== 1 || c.label))) throw new LayoutError(t.id, "Spacing probe requires ordinary unmerged rows without headers");
  const rowSpace = rowIds.map(() => stroke);
  const simpleRows = !s.bounded && !t.rowGroups?.length && !runtime.spacingProbe && !keptParagraphs.length && body.every((c) => c.rowSpan === 1);
  const planCache = simpleRows && !s.minPreviousRows ? runtime.browserCache : void 0;
  const independent = simpleRows && body.every((c) => c.colSpan === 1);
  if (independent && planCache) pass?.capture?.(cells, xs, s.left);
  const cellHeight = (c) => (c.lines.at(-1)?.offset ?? c.padding.top) + (c.lines.at(-1)?.line.heightPt ?? 0) + c.padding.bottom;
  const fullGeometry = () => {
    const heights = rowIds.map(() => 0), ordered = independent ? body : [...body].sort((a, b) => a.row + a.rowSpan - b.row - b.rowSpan || a.row - b.row || a.column - b.column);
    for (const c of ordered.filter((c2) => !c2.label && c2.rowSpan === 1)) heights[c.row] = Math.max(heights[c.row], cellHeight(c));
    for (const c of ordered.filter((c2) => !c2.label && c2.rowSpan > 1)) {
      const need = (c.lines.at(-1)?.offset ?? c.padding.top) + (c.lines.at(-1)?.line.heightPt ?? 0) + c.padding.bottom, have = heights.slice(c.row, c.row + c.rowSpan).reduce((a, b) => a + b, 0);
      if (need > have) heights[c.row + c.rowSpan - 1] += need - have;
    }
    for (let i = 0; i < heights.length; i++) heights[i] += rowSpace[i];
    for (const c of ordered.filter((c2) => c2.label)) {
      const start = heights.slice(0, c.row).reduce((a, b) => a + b, 0), need = Math.max(0, c.label.windowFrom - start) + labelHeight(c), have = heights.slice(c.row, c.row + c.rowSpan).reduce((a, b) => a + b, 0);
      if (need > have) heights[c.row + c.rowSpan - 1] += need - have;
    }
    const ys = [s.source?.start?.rowY ?? 0];
    for (const h of heights) ys.push(ys.at(-1) + h);
    return { heights, ys };
  };
  let current;
  const shiftedRows = /* @__PURE__ */ new Set();
  const geometry = () => {
    if (!independent) return fullGeometry();
    if (!current) return current = fullGeometry();
    if (!shiftedRows.size) return current;
    const { heights, ys } = current;
    let start = heights.length;
    for (const row of shiftedRows) {
      let height = 0;
      for (const c of cellsByRow.get(row)) height = Math.max(height, cellHeight(c));
      if (height !== heights[row]) {
        heights[row] = height;
        start = Math.min(start, row);
      }
    }
    shiftedRows.clear();
    for (let row = start; row < heights.length; row++) ys[row + 1] = ys[row] + heights[row];
    return current;
  };
  const bodyBound = (ys, y, end) => {
    let lo = 0, hi = body.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2), row = body[mid].row;
      if (end ? ys[row] < y : ys[row + 1] <= y) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const paintedCells = /* @__PURE__ */ new Set();
  const consume = (ys, from2, to) => {
    const end = bodyBound(ys, to, true);
    for (let i = bodyBound(ys, from2, false); i < end; i++) {
      const c = body[i], start = ys[c.row];
      if (Math.min(ys[c.row + 1], to) - Math.max(start, from2) <= eps) continue;
      for (const l of c.lines) {
        const y = start + l.offset;
        if (y >= from2 - eps && y + l.line.heightPt <= to + eps) l.drawn = true;
      }
    }
  };
  const paint = (list, ys, from2, to, at, sharedTop = false, header = false) => {
    const edges = /* @__PURE__ */ new Map();
    const edge = (axis, fixed, a, b) => {
      if (b - a < eps) return;
      const side = axis === "v" ? Math.abs(fixed - s.left) < eps ? "left" : Math.abs(fixed - s.left - xs.at(-1)) < eps ? "right" : "insideVertical" : Math.abs(fixed - at) < eps ? sharedTop ? "headerBottom" : "top" : Math.abs(fixed - (at + to - from2)) < eps ? header && body.length ? "headerBottom" : "bottom" : "insideHorizontal";
      const stroke2 = resolveTableStroke(t, side);
      if (stroke2.style === "none") return;
      const key = axis + ":" + fixed.toFixed(6), e = edges.get(key) ?? { axis, fixed, segments: [], stroke: stroke2 };
      e.segments.push([a, b]);
      edges.set(key, e);
    };
    const windowed = independent && list === body;
    const begin = windowed ? bodyBound(ys, from2, false) : 0, limit = windowed ? bodyBound(ys, to, true) : list.length;
    for (let i = begin; i < limit; i++) {
      const c = list[i], start = ys[c.row], end = ys[c.row + c.rowSpan], lo = Math.max(start, from2), hi = Math.min(end, to);
      if (hi - lo <= eps) continue;
      if (s.bounded) paintedCells.add(c.id);
      const x = s.left + xs[c.column], right = s.left + xs[c.column + c.colSpan], top = at + lo - from2, bottom = at + hi - from2;
      if (c.fillColor) s.fill?.(x, top, right - x, bottom - top, c.fillColor, c.id);
      if (!sharedTop || lo > from2 + eps) edge("h", top, x, right);
      edge("h", bottom, x, right);
      edge("v", x, top, bottom);
      edge("v", right, top, bottom);
      if (c.label) {
        let y = top + c.padding.top;
        for (const line of c.label.active) {
          s.emitItem(line, x + c.padding.left, y, c.contentWidth);
          y += line.heightPt;
        }
        c.label.shown = true;
      }
      for (const l of c.lines) {
        const y = start + l.offset;
        if (!l.drawn && y >= from2 - eps && y + l.line.heightPt <= to + eps) {
          s.emitItem(l.line, x + c.padding.left, at + y - from2, c.contentWidth);
          l.drawn = true;
        }
      }
    }
    for (const e of edges.values()) {
      e.segments.sort((a2, b2) => a2[0] - b2[0]);
      let [a, b] = e.segments[0];
      const emit = () => e.axis === "h" ? s.border(a, e.fixed, b, e.fixed, t.id, e.stroke) : s.border(e.fixed, a, e.fixed, b, t.id, e.stroke);
      for (const [lo, hi] of e.segments.slice(1)) {
        if (lo <= b + eps) b = Math.max(b, hi);
        else {
          emit();
          a = lo;
          b = hi;
        }
      }
      emit();
    }
  };
  const drawHeader = () => {
    for (const c of headerCells) for (const l of c.lines) l.drawn = false;
    paint(headerCells, [0, headerHeight], 0, headerHeight, s.y, false, true);
    s.y += headerHeight;
  };
  const fullBodyHeight = Math.max(s.bottom - s.top, s.nextCapacity ?? 0) - (t.props.repeatHeaderRows ? headerHeight : 0);
  omitOversizedImages(body, fullBodyHeight);
  let from = s.source?.start?.from ?? 0, first = !s.source?.start, pendingLabel;
  const stop = (reason = "height-limit") => {
    const unfinished = body.filter((c) => c.lines.some((l) => !l.drawn)), ys = geometry().ys;
    const row = Math.min(rowIds.length - 1, Math.max(0, ys.findLastIndex((y) => y <= from + eps)));
    const cursors = unfinished.filter((c) => c.row <= row && c.row + c.rowSpan > row).map((c) => {
      const item = c.lines.find((l) => !l.drawn).line, extra = { tableId: t.id, rowId: rowIds[c.row], cellId: c.id };
      return formatCursor(d, item.nodeId, item.kind === "image-frame" ? "image" : item.kind === "rule" ? "node" : "text", { ...extra, ...item.kind === "text-line" ? { lineIndex: c.lines.filter((l) => l.line.nodeId === item.nodeId && l.drawn).length, ...item.line.run?.sourceStart === void 0 ? {} : { sourceOffset: item.line.run.sourceStart } } : {} });
    });
    if (pendingLabel) {
      const c = pendingLabel;
      const n = d.nodes[c.id];
      if (n?.type === "table-cell") cursors.unshift(formatCursor(d, n.childIds[0], "text", { tableId: t.id, rowId: rowIds[c.row], cellId: c.id }));
    }
    const actual = cursors.some((c) => c.kind === "image") ? "image-does-not-fit" : reason;
    const completedNodeIds = [...headerCells, ...body].flatMap((c) => {
      const cell = d.nodes[c.id];
      return cell?.type === "table-cell" && paintedCells.has(c.id) ? cell.childIds.filter((id) => c.lines.filter((l) => l.line.nodeId === id).every((l) => l.drawn)) : [];
    });
    throw new FormatStop(actual, cursors.length ? cursors : [formatCursor(d, t.id, "node", { nodeType: "table" })], completedNodeIds);
  };
  for (const c of body) if (!s.bounded && c.padding.top + c.padding.bottom > fullBodyHeight + eps) throw new LayoutError(c.id, "Cell padding exceeds printable page");
  if (!pause && (!rowIds.length || geometry().ys.at(-1) <= eps)) {
    if (s.y + headerHeight > s.bottom + eps) yield;
    if (headerCount) drawHeader();
    return;
  }
  const metric = (id, row) => JSON.stringify([
    d.nodes[id].props.allowBreak,
    cellsByRow.get(row)?.map((c) => [c.column, c.colSpan, c.padding.top, c.padding.bottom, c.lines.map((l) => l.line.heightPt)])
  ]);
  const prior = planCache?.previous(t.id);
  const changed = pass?.previous?.row;
  const rowMetrics = prior && changed !== void 0 ? prior.rows.slice() : planCache ? rowIds.map(metric) : void 0;
  if (rowMetrics && changed !== void 0) rowMetrics[changed] = metric(rowIds[changed], changed);
  let equalRows = 0;
  if (prior && rowMetrics) while (equalRows < rowMetrics.length && equalRows < prior.rows.length && prior.rows[equalRows] === rowMetrics[equalRows]) equalRows++;
  const nextInk = independent && !pause ? new Int32Array(rowIds.length + 1) : void 0;
  if (nextInk) {
    nextInk[rowIds.length] = -1;
    for (let row = rowIds.length - 1; row >= 0; row--)
      nextInk[row] = cellsByRow.get(row).some((c) => c.lines.length) ? row : nextInk[row + 1];
  }
  const pastRow = (ys, y) => {
    let lo = 0, hi = rowIds.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (ys[mid] <= y) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  let firstPending = 0, checkedCapacity = Infinity, lastShift = -1;
  let suffix = rowIds.length;
  if (independent && prior && rowMetrics && prior.rows.length === rowMetrics.length) {
    while (suffix > equalRows && prior.rows[suffix - 1] === rowMetrics[suffix - 1]) suffix--;
  }
  const cuts = [];
  let canReplay = !!prior;
  let lastInk = -1, released = 0;
  const extend = async (g, edge) => {
    while (rowIds.length < t.rowIds.length && (lastInk < 0 || g.ys[lastInk] <= edge + eps)) {
      const first2 = rowIds.length, until = Math.min(first2 + 8, t.rowIds.length);
      const batch = [];
      await measureRange(first2 * widths.length, until * widths.length, batch);
      for (let row = first2; row < until; row++) {
        const offset = (row - first2) * widths.length;
        const list = batch.slice(offset, offset + widths.length);
        if (row === 0 && s.source?.start) {
          const { lines } = s.source.start;
          if (lines.length !== list.length) throw new LayoutError(t.id, "Changed cursor columns");
          for (const [col, cell] of list.entries()) {
            const saved = lines[col];
            if (saved.length !== cell.lines.length) throw new LayoutError(t.id, "Changed cursor lines");
            for (const [i, line] of cell.lines.entries()) [line.offset, line.drawn] = saved[i];
          }
        }
        let height = 0;
        for (const cell of list) {
          if (cell.padding.top + cell.padding.bottom > fullBodyHeight + eps) throw new LayoutError(cell.id, "Cell padding exceeds printable page");
          if (cell.lines.length) lastInk = row;
          height = Math.max(height, cellHeight(cell));
          body.push(cell);
        }
        cellsByRow.set(row, list);
        rowIds.push(t.rowIds[row]);
        g.heights.push(height);
        g.ys.push(g.ys.at(-1) + height);
      }
    }
    if (s.source?.hasMore && (lastInk < 0 || g.ys[lastInk] <= edge + eps)) s.source.exhausted();
  };
  pages: while (true) {
    if (runtime.checkpoint) await runtime.checkpoint();
    let g = geometry();
    if (pause) await extend(g, from + s.bottom - s.y);
    if (from >= g.ys.at(-1) - eps) break;
    if (!independent) {
      for (const c of body) if (c.label && g.ys[c.row + c.rowSpan] > from + eps) {
        c.label.active = c.label.shown ? await c.label.continuation() : c.label.first;
        c.label.windowFrom = from;
      }
    }
    g = geometry();
    pendingLabel = void 0;
    const hh = first || t.props.repeatHeaderRows ? headerHeight : 0, capacity = s.bottom - s.y - hh;
    const full = Math.max(s.bottom - s.top, s.nextCapacity ?? 0) - (t.props.repeatHeaderRows ? headerHeight : 0);
    if (pause || !independent || full < checkedCapacity) {
      for (const c of body) if (!s.bounded && c.label && g.ys[c.row + c.rowSpan] > from + eps && labelHeight(c) > full + eps) {
        const error = new LayoutError(c.id, "Group label cannot fit a usable page");
        error.reason = "group-label-does-not-fit";
        throw error;
      }
      for (let i = released; i < rowIds.length; i++) {
        const id = rowIds[i], r = d.nodes[id];
        if (!s.bounded && r?.type === "table-row" && !r.props.allowBreak && g.ys[i + 1] > from + eps && g.heights[i] > full + eps) throw new LayoutError(id, "Protected row exceeds page");
      }
      for (const c of body) for (const l of c.lines) if (!s.bounded && !l.drawn && l.line.heightPt + c.padding.top + c.padding.bottom > full + eps) throw new LayoutError(l.line.nodeId, l.line.kind === "image-frame" ? "Image frame cannot fit with table header and padding" : "Next whole line cannot fit with header");
      checkedCapacity = full;
    }
    let restartRow;
    if (independent) {
      while (firstPending < body.length && body[firstPending].lines.every((l) => l.drawn)) firstPending++;
      const row = pastRow(g.ys, from) - 1;
      if (row >= 0 && g.ys[row] === from && lastShift < row && firstPending >= (row - released) * widths.length)
        restartRow = row;
    }
    const saved = prior?.cuts[cuts.length];
    const resume = restartRow !== void 0 && restartRow >= suffix && restartRow === saved?.restartRow;
    if (saved && (canReplay && saved.requiredRows <= equalRows || resume) && saved.from === from && saved.capacity === capacity && saved.header === hh) {
      if (resume && pass?.previous && restartRow > pass.previous.row && s.reusePage?.(cuts.length, true)) {
        pass.recorded = planCache.save(t.id, rowMetrics, cuts.concat(prior.cuts.slice(cuts.length)));
        pass.done = true;
        return;
      }
      if (resume) {
        canReplay = true;
        equalRows = rowIds.length;
      }
      for (const shift of saved.shifts) {
        const cell = body[shift.cell];
        for (const line of cell.lines.slice(shift.line)) line.offset += shift.delta;
        if (independent) {
          shiftedRows.add(cell.row);
          lastShift = Math.max(lastShift, cell.row);
        }
      }
      if (saved.shifts.length) g = geometry();
      if (hh) drawHeader();
      if (pass?.previous && saved.requiredRows <= pass.previous.row && s.reusePage?.(cuts.length, false)) {
        consume(g.ys, from, saved.paintTo);
      } else paint(body, g.ys, from, saved.paintTo, s.y, hh > 0);
      s.y += saved.cut - from;
      from = saved.cut;
      first = false;
      cuts.push(saved);
      planCache.stats.replayedCuts++;
      yield;
      continue;
    }
    canReplay = false;
    const shifts = [];
    const through = independent ? pastRow(g.ys, from + capacity + eps) : rowIds.length;
    const guard = pause ? lastInk >= through ? lastInk : -1 : nextInk ? nextInk[through] : planCache ? rowIds.findIndex((_, row) => g.ys[row] > from + capacity + eps && cellsByRow.get(row)?.some((c) => c.lines.length > 0)) : -1;
    let cut = Math.min(g.ys.at(-1), from + capacity);
    const limit = independent ? (through - released) * widths.length : body.length;
    const candidates = independent ? body.slice(firstPending, limit) : body;
    const later = independent && guard >= 0;
    const pending = candidates.flatMap((c) => c.lines.filter((l) => !l.drawn).map((l) => ({ start: g.ys[c.row] + l.offset, end: g.ys[c.row] + l.offset + l.line.heightPt + c.padding.bottom })));
    if (!later && cut < g.ys.at(-1) - eps && pending.length && pending.every((l) => l.end <= cut + eps)) cut = Math.min(cut, Math.max(...pending.map((l) => l.start)));
    for (const c of labelsById.values()) {
      const lo = Math.max(from, g.ys[c.row]), target = lo + labelHeight(c);
      if (g.ys[c.row + c.rowSpan] <= from + eps || target > cut + eps) continue;
      let row = -1;
      for (let i = c.row; i < c.row + c.rowSpan; i++) if (g.ys[i + 1] > lo + eps && g.ys[i + 1] <= cut + eps) row = i;
      if (row >= 0 && g.ys[row + 1] < target - eps) {
        rowSpace[row] += target - g.ys[row + 1];
        continue pages;
      }
    }
    for (let i = independent ? Math.max(0, pastRow(g.ys, cut) - 1) : 0; i < through; i++) {
      const r = d.nodes[rowIds[i]];
      if (r?.type === "table-row" && !r.props.allowBreak && cut > g.ys[i] + eps && cut < g.ys[i + 1] - eps) cut = g.ys[i];
    }
    if (!s.bounded) for (const { group, member, start } of starts) {
      if (!group.summaryRowId || !group.groupLabel) continue;
      const summary = rowPositions.get(group.summaryRowId);
      if (Math.abs(g.ys[summary] - cut) > eps) continue;
      const last = summary - 1, carry = member === last ? start : last;
      const row = d.nodes[rowIds[last]], total = d.nodes[group.summaryRowId];
      if (g.ys[carry] <= from + eps || row?.type !== "table-row" || row.props.allowBreak || total?.type !== "table-row" || total.props.allowBreak) continue;
      const label = labelsById.get(group.groupLabel.cellId);
      const lines = member === last ? label.label.first : await label.label.continuation();
      const height = label.padding.top + label.padding.bottom + lines.reduce((h, l) => h + l.heightPt, 0);
      const needed = g.ys[last] - g.ys[carry] + Math.max(height, g.heights[last]) + g.heights[summary];
      const available = (s.nextCapacity ?? s.bottom - s.top) - (t.props.repeatHeaderRows ? headerHeight : 0);
      if (needed <= available + eps) cut = g.ys[carry];
      break;
    }
    for (const entry of starts) {
      const start = g.ys[entry.start];
      if (entry.relaxed || start < from - eps || start >= cut - eps) continue;
      const row = d.nodes[rowIds[entry.member]];
      const label = entry.group.groupLabel ? labelsById.get(entry.group.groupLabel.cellId) : void 0;
      const firstHeight = Math.max(label ? labelHeight(label) : 0, row?.type === "table-row" && !row.props.allowBreak ? g.heights[entry.member] : Math.max(0, ...(cellsByRow.get(entry.member) ?? []).map((c) => c.padding.top + (c.lines[0]?.line.heightPt ?? 0) + c.padding.bottom)));
      const end = g.ys[entry.member] + firstHeight;
      if (cut >= end - eps) continue;
      if (s.bounded) {
        cut = start;
        break;
      }
      const nextHeader = t.props.repeatHeaderRows || first && start <= from + eps ? headerHeight : 0;
      const nextSpace = (s.nextCapacity ?? s.bottom - s.top) - nextHeader;
      if (end - start <= nextSpace + eps) {
        cut = start;
        break;
      }
      entry.relaxed = true;
      const source = d.sourceMap[t.id];
      s.warn?.({
        code: "ROW_GROUP_KEEP_START_RELAXED",
        path: `nodes.${t.id}.rowGroups[${entry.index}]`,
        nodeId: t.id,
        groupId: entry.group.groupId,
        groupIndex: entry.group.groupIndex,
        ...source ? { ...source.sectionId ? { sectionId: source.sectionId } : {}, ...source.origin === "authored" ? {} : { contentIndex: source.contentIndex, format: source.format } } : {},
        message: "Group start exceeds usable page capacity; keepStart relaxed for this instance"
      });
    }
    for (const c of labelsById.values()) {
      const lo = Math.max(from, g.ys[c.row]), end = g.ys[c.row + c.rowSpan];
      if (end <= from + eps || lo >= cut - eps) continue;
      const height = labelHeight(c);
      const remaining = body.filter((v) => !v.label && v.row >= c.row && v.row < c.row + c.rowSpan).flatMap((v) => v.lines.filter((l) => !l.drawn).map((l) => g.ys[v.row] + l.offset + l.line.heightPt + v.padding.bottom));
      const required = Math.max(lo + height, remaining.length ? Math.min(...remaining) : lo);
      if (Math.min(cut, end) < required - eps) {
        cut = lo;
        pendingLabel = c;
        break;
      }
    }
    let paragraphCut = true;
    while (paragraphCut) {
      paragraphCut = false;
      for (const { cell, first: firstItem, last } of keptParagraphs) {
        if (firstItem.drawn) continue;
        const base = g.ys[cell.row];
        const start = base + firstItem.offset - cell.padding.top;
        const end = base + last.offset + last.line.heightPt + cell.padding.bottom;
        if (cut <= start + eps || cut >= end - eps) continue;
        let before = Math.max(start, from);
        let after = end;
        for (let i = cell.row; i < cell.row + cell.rowSpan; i++) {
          const row = d.nodes[rowIds[i]];
          if (row?.type !== "table-row" || row.props.allowBreak) continue;
          const top = g.ys[i], bottom = g.ys[i + 1];
          if (before > top + eps && before < bottom - eps) before = Math.max(from, top);
          if (after > top + eps && after < bottom - eps) after = bottom;
        }
        const nextHeader = t.props.repeatHeaderRows || first && before <= from + eps ? headerHeight : 0;
        const freshCapacity = (s.nextCapacity ?? s.bottom - s.top) - nextHeader;
        if (!s.bounded && (after - before > freshCapacity + eps || before <= from + eps && s.y <= s.top + eps && freshCapacity <= capacity + eps)) continue;
        if (before < cut - eps) {
          cut = before;
          paragraphCut = true;
        }
      }
      if (!independent) for (const c of body) {
        const row = d.nodes[rowIds[c.row]];
        if (c.rowSpan !== 1 || c.label || row?.type !== "table-row" || !row.props.allowBreak) continue;
        const base = g.ys[c.row];
        for (let i = 0; i < c.lines.length; ) {
          const firstLine = c.lines[i], id = firstLine.line.nodeId;
          let end = i + 1;
          while (end < c.lines.length && c.lines[end].line.kind === "text-line" && c.lines[end].line.nodeId === id) end++;
          const paragraph = c.lines.slice(i, end);
          i = end;
          if (firstLine.line.kind !== "text-line" || !runtime.spacingProbe?.paragraphWidowOrphan?.(id)) continue;
          const remaining = paragraph.filter((l) => !l.drawn);
          const fitting = remaining.filter((l) => base + l.offset >= from - eps && base + l.offset + l.line.heightPt + c.padding.bottom <= cut + eps);
          if (!fitting.length || fitting.length === remaining.length) continue;
          let carry = -1;
          if (!paragraph.some((l) => l.drawn) && fitting.length === 1) carry = 0;
          else if (remaining.length - fitting.length === 1) carry = fitting.length - 1;
          if (carry < 0) continue;
          if (!paragraph.some((l) => l.drawn) && carry === 1) carry = 0;
          const minimum = remaining.slice(carry, carry + (carry === 0 && remaining.length === 3 ? 3 : 2));
          const need = minimum.reduce((h, l) => h + l.line.heightPt, 0) + c.padding.top + c.padding.bottom;
          if (need > full + eps) continue;
          const earlier = base + remaining[carry].offset + c.padding.bottom;
          if (earlier >= from - eps && earlier < cut - eps) {
            cut = Math.max(from, earlier);
            paragraphCut = true;
          }
        }
      }
    }
    if (s.minPreviousRows && !s.bounded && rowIds.length) {
      const end = g.ys.at(-1);
      const requested = Math.max(0, rowIds.length - s.minPreviousRows);
      if (cut > g.ys[requested] + eps) {
        const reserve = s.endingHeight ? await s.endingHeight() : 0;
        if (end - from + reserve > capacity + eps) {
          const one = s.endingHeight ? rowsForItems(d, t.id, 1) : void 0;
          const boundaries = new Map(starts.map((v) => [v.start, v.start + v.group.rowIds.length]));
          for (let index of /* @__PURE__ */ new Set([requested, ...one ? [rowIds.length - one] : []])) {
            for (let i = index - 1; i >= 0; i--) {
              if (cellsByRow.get(i)?.some((c) => i + c.rowSpan > index) || (boundaries.get(i) ?? 0) > index) index = i;
            }
            const start = g.ys[index];
            const nextHeader = t.props.repeatHeaderRows || start <= eps ? headerHeight : 0;
            if (start < from - eps || nextHeader + end - start + reserve > (s.nextCapacity ?? 0) + eps) continue;
            if (start > from + eps) cut = Math.min(cut, start);
            else if (s.y > s.top + eps) {
              cut = from;
            }
            break;
          }
        }
      }
    }
    const tail = starts.at(-1);
    if (s.endingHeight && tail && !tail.relaxed && !pause && !pass && !s.bounded && headerCount && t.props.repeatHeaderRows && tail.group.rowIds.at(-1) === rowIds.at(-1) && !tail.group.groupLabel && !tail.group.summaryRowId && cut >= g.ys.at(-1) - eps && g.ys[tail.start] > from + eps) {
      const start = g.ys[tail.start];
      if (tail.group.rowIds.every((id) => {
        const row = d.nodes[id];
        return row?.type === "table-row" && !row.props.allowBreak;
      }) && body.every((c) => c.row >= tail.start || c.row + c.rowSpan <= tail.start) && pending.some((l) => l.start >= start - eps) && pending.some((l) => l.end <= start + eps)) {
        const reserve = await s.endingHeight();
        if (cut - from + reserve > capacity + eps && hh + cut - start + reserve <= (s.nextCapacity ?? 0) + eps) cut = start;
      }
    }
    if (s.endingHeight && independent && !pause && !pass && headerCount && t.props.repeatHeaderRows && cut >= g.ys.at(-1) - eps && g.ys.at(-2) > from + eps) {
      const last = d.nodes[rowIds.at(-1)], start = g.ys.at(-2);
      if (last?.type === "table-row" && !last.props.allowBreak && pending.some((l) => l.start >= start - eps) && pending.some((l) => l.end <= start + eps)) {
        const reserve = await s.endingHeight();
        if (cut - from + reserve > capacity + eps && hh + cut - start + reserve <= (s.nextCapacity ?? 0) + eps) cut = start;
      }
    }
    const hasLine = pending.some((l) => l.start >= from - eps && l.end <= cut + eps);
    const startsHere = pending.some((l) => l.start < cut + eps);
    if (cut <= from + eps || !hasLine && (startsHere || hh > 0 && (later || pending.length > 0))) {
      if (s.bounded) stop(rowIds.some((id, i) => {
        const r = d.nodes[id];
        return r?.type === "table-row" && !r.props.allowBreak && g.ys[i] <= from + eps && g.ys[i + 1] > from + eps;
      }) ? "unbreakable-item-does-not-fit" : "height-limit");
      if (s.y > s.top + eps || (s.nextCapacity ?? 0) > s.bottom - s.top + eps) {
        yield;
        continue;
      }
      throw new LayoutError(t.id, "Merged row made no progress");
    }
    let shifted = true;
    while (shifted) {
      shifted = false;
      for (let cell = firstPending; cell < limit; cell++) {
        const c = body[cell], base = g.ys[c.row];
        const index = c.lines.findIndex((l) => !l.drawn && base + l.offset < cut + c.padding.top - eps && base + l.offset + l.line.heightPt + c.padding.bottom > cut + eps);
        if (index >= 0) {
          const delta = cut + c.padding.top - base - c.lines[index].offset;
          if (planCache && guard >= 0) shifts.push({ cell, line: index, delta });
          for (const l of c.lines.slice(index)) l.offset += delta;
          if (independent) {
            shiftedRows.add(c.row);
            lastShift = Math.max(lastShift, c.row);
            if (!d.nodes[rowIds[c.row]].props.allowBreak) checkedCapacity = Infinity;
          }
          shifted = true;
          g = geometry();
        }
      }
    }
    let paintTo = cut;
    for (let row = (independent ? pastRow(g.ys, cut) : rowIds.length) - 1; row >= 0; row--) {
      const start = g.ys[row], end = g.ys[row + 1];
      if (independent && end <= from + eps) break;
      if (start >= paintTo - eps || end <= from + eps) continue;
      if (start < from - eps) break;
      const active = independent ? cellsByRow.get(row) ?? [] : body.filter((c) => c.row <= row && c.row + c.rowSpan > row);
      if (active.some((c) => !c.label && (c.row !== row || c.rowSpan !== 1))) break;
      if (active.some((c) => c.label && start - Math.max(from, g.ys[c.row]) < labelHeight(c) - eps)) break;
      const lines = active.filter((c) => !c.label).flatMap((c) => c.lines.map((l) => ({ l, y: start + l.offset })));
      if (!lines.length || lines.some(({ l, y }) => l.drawn || y >= from - eps && y + l.line.heightPt <= paintTo + eps)) break;
      paintTo = start;
    }
    if (planCache && guard >= 0 && cut < g.ys.at(-1) - eps && (cuts.at(-1)?.cut ?? 0) === from) {
      cuts.push({ from, capacity, header: hh, cut, paintTo, requiredRows: guard + 1, shifts, ...restartRow === void 0 ? {} : { restartRow } });
    }
    if (hh) drawHeader();
    paint(body, g.ys, from, paintTo, s.y, hh > 0);
    s.y += cut - from;
    from = cut;
    first = false;
    if (from < g.ys.at(-1) - eps) {
      if (s.bounded) stop();
      if (s.source) {
        let row = released;
        while (row < rowIds.length && g.ys[row + 1] <= from && cellsByRow.get(row).every((c) => c.lines.every((l) => l.drawn))) row++;
        const lines = cellsByRow.get(row).map((c) => c.lines.map((l) => [l.offset, l.drawn]));
        s.source.save({ row: (s.source.start?.row ?? 0) + row, rowY: g.ys[row], from, lines });
      }
      yield;
      if (pause) {
        const before = released;
        while (released < rowIds.length && g.ys[released + 1] <= from && cellsByRow.get(released).every((c) => c.lines.every((l) => l.drawn))) {
          cellsByRow.delete(released++);
        }
        body.splice(0, (released - before) * widths.length);
        firstPending = 0;
        await pause(rowIds.length, rowIds.length - released);
      }
    }
  }
  if (body.some((c) => c.lines.some((l) => !l.drawn))) throw new LayoutError(t.id, "Merged table left pending content");
  if (rowMetrics && cuts.length) {
    const saved = planCache.save(t.id, rowMetrics, cuts);
    if (pass) pass.recorded = saved;
  }
}

// src/layout/pageBands.ts
function selectPageBands(modes, role, index) {
  const show = (mode = "all") => role === "body" && (mode === "all" || mode === "first" && index === 0 || mode === "continuation" && index > 0);
  return { header: show(modes.headerMode), footer: show(modes.footerMode) };
}
async function measurePageBand(b, styles, widthPt2, runtime, images, pageHeightPt = 842) {
  const out = { fills: [], borders: [], heightPt: 0, commands: [], images: [], pageFields: [], pageTexts: [], numberBlocks: /* @__PURE__ */ new Set() };
  let serial = 0;
  const contentDocument = { nodes: b.nodes, styles, sourceMap: b.sourceMap };
  function emitCompactPageText(node, xPt, yPt, widthPt3) {
    const style = styles[node.props.textStyleId];
    out.numberBlocks.add(node.id);
    out.pageTexts.push({ node, style, xPt, yPt, widthPt: widthPt3 });
    return style.lineHeightPt;
  }
  function emitImage(nodeId, resourceId, align, fw, fh, x, y, width) {
    const image = Object.hasOwn(images, resourceId) ? images[resourceId] : void 0;
    if (!image) return;
    const scale = Math.min(fw / image.width, fh / image.height), w = image.width * scale, h = image.height * scale;
    const dx = align === "right" ? width - fw : align === "center" ? (width - fw) / 2 : 0;
    out.images.push({ nodeId, resourceId, xPt: x + dx + (fw - w) / 2, yPt: y + (fh - h) / 2, widthPt: w, heightPt: h });
  }
  function emitItem(item, left, y, available, outlines) {
    if (item.kind === "frame") {
      const { box } = item, half = box.stroke.widthPt / 2;
      const x1 = left + half, x2 = left + box.width - half, y1 = y + half, y2 = y + item.heightPt - half;
      for (const [x1Pt, y1Pt, x2Pt, y2Pt] of [[x1, y1, x2, y1], [x2, y1, x2, y2], [x1, y2, x2, y2], [x1, y1, x1, y2]])
        out.borders.push({ nodeId: item.nodeId, x1Pt, y1Pt, x2Pt, y2Pt, ...strokePaintProps(box.stroke) });
      let childY = y + box.top;
      for (const child of item.items) {
        emitItem(child, left + box.left, childY, box.innerWidth, outlines);
        childY += child.heightPt;
      }
      return;
    }
    if (item.kind === "text-line") {
      const node = b.nodes[item.nodeId];
      if (node?.type === "text-block" && node.props.outline) {
        const box = outlines.get(node.id), bottom = y + item.heightPt - 0.25;
        if (box) box.bottom = bottom;
        else outlines.set(node.id, { left: left + 0.25, right: left + available - 0.25, top: y + 0.25, bottom });
      }
      if (node?.type === "text-block" && node.props.pageFieldLayout === "compact") {
        const inset = node.props.outline ? 2 : 0;
        emitCompactPageText(node, left + inset, y, available - 2 * inset);
        return;
      }
      const run = item.line.run;
      if (run) out.commands.push({ ...run, id: `band-run-${serial++}`, bounds: { ...run.bounds, xPt: left + run.bounds.xPt, yPt: y } });
    } else if (item.kind === "rule") {
      const border = ruleBorder(item.nodeId, item.rule, left, y);
      if (border) out.borders.push(border);
    } else emitImage(item.nodeId, item.resourceId, item.align, item.frameWidth, item.heightPt, left, y, available);
  }
  function emitOutlines(outlines) {
    for (const [nodeId, { left, right, top, bottom }] of outlines) {
      for (const [x1Pt, y1Pt, x2Pt, y2Pt] of [[left, top, right, top], [right, top, right, bottom], [left, bottom, right, bottom], [left, top, left, bottom]])
        out.borders.push({ nodeId, x1Pt, y1Pt, x2Pt, y2Pt, ...strokePaintProps({ style: "single", widthPt: 0.5, color: "000000" }) });
    }
  }
  const stack = async (ids, x, y, width) => {
    let at = y;
    for (const id of ids) {
      const n = b.nodes[id];
      if (n.type === "columns") {
        const gap = n.props.gap ? toPt(n.props.gap) : 0, remaining = width - gap * (n.columns.length - 1), weight = n.columns.reduce((s2, c) => s2 + c.weight, 0);
        if (remaining <= 0 || !Number.isFinite(weight)) throw new LayoutError(id, "Columns exceed page band width");
        let cx = x, high = 0;
        for (const c of n.columns) {
          const cw = remaining * c.weight / weight;
          high = Math.max(high, await stack(c.childIds, cx, at, cw));
          cx += cw + gap;
        }
        at += high;
      } else if (n.type === "line") {
        const m = measureRule(n, width);
        if (m.stroke.style !== "none") {
          const inset = m.stroke.style === "dotted" ? m.stroke.widthPt / 2 : 0;
          if (inset && m.width <= inset * 2) throw new LayoutError(id, "Stroke exceeds page band line width");
          out.borders.push({ nodeId: id, x1Pt: x + m.offset + inset, x2Pt: x + m.offset + m.width - inset, y1Pt: at + m.before + m.thickness / 2, y2Pt: at + m.before + m.thickness / 2, ...strokePaintProps(m.stroke) });
        }
        at += m.height;
      } else if (n.type === "text-block" && n.props.pageFieldLayout === "compact") {
        at += emitCompactPageText(n, x, at, width);
      } else if (n.type === "text-block" && n.children.some((c) => c.type === "system-page-field")) {
        out.numberBlocks.add(n.id);
        const m = await measurePageFieldText(n, styles[n.props.textStyleId], width, runtime);
        for (const run of m.commands) out.commands.push({ ...run, id: `band-run-${serial++}`, bounds: { ...run.bounds, xPt: x + run.bounds.xPt, yPt: at + run.bounds.yPt } });
        for (const slot2 of m.slots) out.pageFields.push({ ...slot2, xPt: x + slot2.xPt, yPt: at + slot2.yPt });
        at += m.heightPt;
      } else if (n.type === "text-block") {
        for (const line of await measureText(n, styles[n.props.textStyleId], width, runtime)) {
          if (line.run) out.commands.push({ ...line.run, id: `band-run-${serial++}`, bounds: { ...line.run.bounds, xPt: x + line.run.bounds.xPt + (n.props.textAlign === "center" ? (width - (line.occupiedWidthPt ?? 0)) / 2 : n.props.textAlign === "right" ? width - (line.occupiedWidthPt ?? 0) : 0), yPt: at } });
          at += line.heightPt;
        }
      } else if (n.type === "frame") {
        const [item] = await measureCellContent(contentDocument, [id], width, runtime), outlines = /* @__PURE__ */ new Map();
        emitItem(item, x, at, width, outlines);
        emitOutlines(outlines);
        at += item.heightPt;
      } else if (n.type === "table") {
        const start = at;
        const outlines = /* @__PURE__ */ new Map();
        await cellTableFlow(contentDocument, n, runtime, {
          top: start,
          bottom: pageHeightPt,
          left: x,
          availableWidth: width,
          get y() {
            return at;
          },
          set y(value) {
            at = value;
          },
          nextPage() {
            throw new LayoutError(id, "Table exceeds available page band height");
          },
          fill(xPt, yPt, widthPt3, heightPt, color, nodeId) {
            out.fills.push({ xPt, yPt, widthPt: widthPt3, heightPt, color, nodeId });
          },
          border(x1Pt, y1Pt, x2Pt, y2Pt, nodeId, stroke) {
            if (stroke) out.borders.push({ x1Pt, y1Pt, x2Pt, y2Pt, nodeId, ...strokePaintProps(stroke) });
          },
          emitItem(item, left, y2, width2) {
            emitItem(item, left, y2, width2, outlines);
          }
        });
        emitOutlines(outlines);
      } else if (n.type === "image") {
        const fw = toPt(n.props.width), fh = toPt(n.props.height);
        if (fw > width + 1e-6) throw new LayoutError(id, "Image frame exceeds page band width");
        emitImage(id, n.props.resourceId, n.props.align, fw, fh, x, at, width);
        at += fh;
      } else throw new LayoutError(id, "Unsupported page band root");
    }
    return at - y;
  };
  const measured = await stack(b.rootIds, 0, 0, widthPt2), minimum = styles[b.baseTextStyleId].lineHeightPt, s = b.sizing;
  out.heightPt = Math.max(measured, minimum, s?.mode === "content" && s.minHeight ? toPt(s.minHeight) : 0);
  const ceiling = s?.mode === "fixed" ? toPt(s.height) : s?.mode === "content" && s.maxHeight ? toPt(s.maxHeight) : Infinity;
  if (out.heightPt > ceiling + 1e-6) throw new LayoutError(b.rootIds[0] ?? "page-band", "Page band exceeds configured height");
  if (s?.mode === "fixed") out.heightPt = ceiling;
  return out;
}

// src/layout/fixedTextBlock.ts
async function measureFixedTextBlock(node, style, widthPt2, runtime) {
  const heightPt = toPt(node.props.height);
  const lines = node.children.length ? await measureText(node, style, widthPt2, runtime) : [];
  const used = lines.reduce((sum, line) => sum + line.heightPt, 0);
  if (used > heightPt + 1e-6) throw new LayoutError(node.id, "Text exceeds reserved height");
  const remaining = Math.max(0, heightPt - used);
  return { lines, heightPt, offsetPt: node.props.verticalAlign === "bottom" ? remaining : node.props.verticalAlign === "center" ? remaining / 2 : 0 };
}

// src/composition/columnGeometry.ts
function columnGeometry(block, available) {
  const gap = block.props.gap ? toPt(block.props.gap) : 0;
  const usable = available - gap * (block.columns.length - 1);
  const total = block.columns.reduce((sum, column) => sum + column.weight, 0);
  if (!Number.isFinite(usable) || usable <= 0 || gap < 0 || !Number.isFinite(total) || total <= 0) return;
  const widths = block.columns.map((c) => usable * (c.weight / total));
  if (widths.some((w) => !Number.isFinite(w) || w <= 0)) return;
  return { gap, widths };
}

// src/layout/bodyColumns.ts
async function flowBodyColumns(d, block, runtime, flow) {
  const geometry = columnGeometry(block, flow.width);
  if (!geometry) throw new LayoutError(block.id, "Invalid body column widths or gap");
  let x = flow.left;
  const stacks = block.columns.map(({ childIds }, i) => {
    const width = geometry.widths[i];
    const stack = { childIds, x, width, child: 0, items: [], index: 0, y: flow.y, grid: void 0 };
    x += width + geometry.gap;
    return stack;
  });
  for (; ; ) {
    let end = flow.y, more = false;
    for (const s of stacks) {
      s.y = flow.y;
      for (; ; ) {
        flow.signal?.throwIfAborted();
        if (s.grid) {
          if (!(await s.grid.next()).done) {
            more = true;
            break;
          }
          s.grid = void 0;
          continue;
        }
        if (s.index === s.items.length) {
          if (s.child === s.childIds.length) break;
          const id = s.childIds[s.child++];
          const node = d.nodes[id];
          if (node?.type === "table") {
            if (!node.rowIds.length) continue;
            const width = node.columns.reduce((n, c) => n + toPt(c.width), 0);
            const offset = Math.max(0, s.width - width) * (node.props.tableOffsetRatio ?? 0);
            s.grid = tablePages(d, node, runtime, {
              ...flow.tablePaint(node),
              left: s.x + offset,
              availableWidth: s.width,
              get y() {
                return s.y;
              },
              set y(value) {
                s.y = value;
              },
              get top() {
                return flow.top;
              },
              get bottom() {
                return flow.bottom;
              },
              get nextCapacity() {
                return flow.nextCapacity;
              }
            });
            continue;
          }
          s.items = await measureCellContent(d, [id], s.width, runtime);
          s.index = 0;
          continue;
        }
        const item = s.items[s.index];
        if (s.y + item.heightPt > flow.bottom + 1e-6) {
          if (item.heightPt > flow.nextCapacity + 1e-6) throw new LayoutError(item.nodeId, "Column item exceeds page content height");
          more = true;
          break;
        }
        flow.emit(item, s.x, s.y, s.width);
        s.y += item.heightPt;
        s.index++;
      }
      end = Math.max(end, s.y);
    }
    if (!more) {
      flow.y = end;
      return;
    }
    flow.nextPage();
  }
}

// src/layout/tableStart.ts
async function tableStartHeight(d, t, runtime) {
  const grid = resolveTableGrid(t, d.nodes), widths = t.columns.map((c) => toPt(c.width));
  const count = Math.min(grid.rowIds.length, t.props.headerRowCount + 1), heights = Array.from({ length: count }, () => 0);
  for (const c of grid.cells.filter((c2) => c2.row < count)) {
    if (c.rowSpan !== 1) throw new LayoutError(t.id, "Table-start probe group requires unmerged rows");
    const n = d.nodes[c.id];
    if (n?.type !== "table-cell") throw new LayoutError(c.id, "Expected table-start cell");
    const probe = nativeTableProbe(t.id, n, runtime), pad = probe.padding, width = widths.slice(c.column, c.column + c.colSpan).reduce((a, b) => a + b, 0) - pad.left - pad.right;
    const items = (await measureCellContent(d, n.childIds, width, runtime, grid.rowIds[c.row])).map(probe.item), row = d.nodes[grid.rowIds[c.row]];
    const partial = c.row >= t.props.headerRowCount && row?.type === "table-row" && row.props.allowBreak;
    const first = items[0], second = items[1];
    const paragraphLines = first?.kind === "text-line" ? items.findIndex((item) => item.kind !== "text-line" || item.nodeId !== first.nodeId) : 0;
    const paragraphCount = paragraphLines < 0 ? items.length : paragraphLines;
    const minimum = first?.kind === "text-line" && second?.kind === "text-line" && first.nodeId === second.nodeId && runtime.spacingProbe?.paragraphWidowOrphan?.(first.nodeId) ? paragraphCount === 3 ? 3 : 2 : 1;
    const content = (partial ? items.slice(0, minimum) : items).reduce((sum, item) => sum + item.heightPt, 0);
    heights[c.row] = Math.max(heights[c.row], pad.top + content + pad.bottom);
  }
  const stroke = runtime.spacingProbe?.rowStrokePt?.(t.id) ?? 0;
  return heights.reduce((sum, h) => sum + h + stroke, 0);
}

// src/layout/measureContents.ts
var CONTENTS_INDENT_PT = 12;
var CONTENTS_GAP_PT = 12;
var CONTENTS_NUMBER_WIDTH_PT = 36;
async function measureContents(node, entries, style, available, runtime) {
  const out = [];
  for (const [index, entry] of entries.entries()) {
    const xOffsetPt = (entry.level - 1) * CONTENTS_INDENT_PT, width = available - xOffsetPt - CONTENTS_GAP_PT - CONTENTS_NUMBER_WIDTH_PT;
    if (width <= 0) throw new LayoutError(node.id, "No contents title width remains");
    const text2 = { id: node.id, type: "text-block", role: { role: "paragraph" }, props: { textStyleId: node.props.textStyleId }, children: [{ id: `contents-title-${index}`, type: "reference", text: entry.title, target: entry.anchorId }] };
    const lines = await measureText(text2, style, width, runtime);
    for (const [i, line] of lines.entries()) out.push({ line, xOffsetPt, ...i === 0 ? { numberSlot: { anchorId: entry.anchorId, style, widthPt: CONTENTS_NUMBER_WIDTH_PT } } : {} });
  }
  return out;
}

// src/layout/documentFlow.ts
var epsilon = 1e-6;
async function documentFlow(d, runtime, images = {}, bounds) {
  const warnings = [];
  const omittedNodeIds = /* @__PURE__ */ new Set();
  let fixed;
  const pending = (id, kind, extra = {}) => formatCursor(d, id, kind, extra);
  try {
    let widthPt2 = 0, heightPt = 0, left = 0, top = 0, bottom = 0, available = 0, innerTop = 0, innerBottom = 0;
    const limit = () => fixed?.end ?? bottom;
    let modes = {}, bands = {};
    let continuationBands = {};
    let bodySideBorders = false;
    let columnRules;
    let activeBands = {};
    const bandCache = /* @__PURE__ */ new Map();
    const setPage = (page) => {
      [widthPt2, heightPt] = paperSizePt(page);
      left = toPt(page.margin.left);
      top = toPt(page.margin.top);
      bottom = heightPt - toPt(page.margin.bottom);
      available = widthPt2 - left - toPt(page.margin.right);
    };
    setPage(d.book.page);
    innerTop = top;
    innerBottom = bottom;
    let sectionId, sectionPageIndex = 0, cover = false, activeNode = "";
    let pageRole = "body";
    const contentsSlots = [];
    const contentsById = /* @__PURE__ */ new Map();
    const contentsByScope = /* @__PURE__ */ new Map();
    for (const id of d.rootIds) {
      const node = d.nodes[id];
      if (node?.type !== "table-of-contents") continue;
      const owner = node.props.scope?.kind === "section" ? d.sourceMap[id].sectionId : void 0;
      const key = owner === void 0 ? "document" : "section:" + owner;
      if (!contentsByScope.has(key)) contentsByScope.set(key, collectContents(d, owner));
      contentsById.set(id, contentsByScope.get(key));
    }
    const pageTexts = [];
    const pageFieldSlots = [];
    let hideNumbers = false;
    const pages = [];
    let current, y = top, serial = bounds?.rows?.start?.serial ?? 0;
    let imagePlacements = 0;
    const addImage = (image) => {
      bounds?.signal?.throwIfAborted();
      if (bounds && imagePlacements >= (bounds.maxImagePlacements ?? 1e4)) throw new LayoutError(image.nodeId, "Image placement limit exceeded", sectionId);
      imagePlacements++;
      current.images ??= [];
      current.images.push(image);
    };
    const bandRegion = (kind) => {
      const p = activeBands[kind]?.placement;
      return p ? { left: toPt(p.left), width: widthPt2 - toPt(p.left) - toPt(p.right), edge: kind === "header" ? toPt(p.offset) : heightPt - toPt(p.offset) } : { left, width: available, edge: kind === "header" ? innerTop : innerBottom };
    };
    const geometry = (index) => {
      const shown = selectPageBands(modes, pageRole, index);
      const h = shown.header ? index === 0 ? bands.header : continuationBands.header : void 0;
      const f = shown.footer ? index === 0 ? bands.footer : continuationBands.footer : void 0;
      const hy = bandRegion("header").edge, fy = bandRegion("footer").edge - (f?.heightPt ?? 0);
      for (const [kind, m, at] of [["header", h, hy], ["footer", f, fy]])
        if (m && (at < 0 || at + m.heightPt > heightPt + epsilon))
          throw new LayoutError(activeBands[kind]?.rootIds[0] ?? activeNode, "Page band exceeds physical page", sectionId, kind + ".placement");
      const hg = activeBands.header?.gap ? toPt(activeBands.header.gap) : 0, fg = activeBands.footer?.gap ? toPt(activeBands.footer.gap) : 0;
      const probeTop = runtime.spacingProbe?.bodyTopPt?.(sectionId);
      if (probeTop !== void 0 && (!Number.isFinite(probeTop) || probeTop < 0 || probeTop >= heightPt)) throw new LayoutError(activeNode, "Invalid spacing probe body top");
      const nt = Math.max(h ? Math.max(innerTop, hy + h.heightPt + hg) : innerTop, probeTop ?? 0);
      const probeBottom = runtime.spacingProbe?.bodyBottomPt?.(sectionId);
      if (probeBottom !== void 0 && (!Number.isFinite(probeBottom) || probeBottom <= nt || probeBottom > heightPt)) throw new LayoutError(activeNode, "Invalid spacing probe body bottom");
      const nb = Math.min(f ? Math.min(innerBottom, fy - fg) : innerBottom, probeBottom ?? heightPt);
      const withTables = !!(h && hasBandTables(activeBands.header) || f && hasBandTables(activeBands.footer));
      if (nb <= nt + epsilon) throw new LayoutError(activeNode, "Page bands leave no body space", sectionId);
      if (!withTables && Math.max((h ? h.heightPt + hg : 0) + (f ? f.heightPt + fg : 0), nt - innerTop + innerBottom - nb) > (innerBottom - innerTop) * 0.4 + epsilon)
        throw new LayoutError((h ? activeBands.header : activeBands.footer)?.rootIds[0] ?? activeNode, "Page bands exceed 40 percent of inner page height", sectionId, (h ? "header" : "footer") + ".sizing");
      return { top: nt, bottom: nb, h, f, hy, fy };
    };
    let visibility = { header: bandVisibility(), footer: bandVisibility() };
    const finalPaint = [];
    const nextPage = () => {
      finalPaint.length = 0;
      bounds?.signal?.throwIfAborted();
      if (bounds && pages.length >= bounds.maxPages) throw new LayoutError(activeNode, "Page limit exceeded", sectionId);
      if (fixed) throw new FormatStop("height-limit", [pending(activeNode, "node", { nodeType: d.nodes[activeNode]?.type ?? "table" })]);
      if (cover && sectionPageIndex > 0)
        throw new LayoutError(activeNode, "Cover exceeds one page");
      if (current) bounds?.onPageClosed?.({ pages, pageTexts, pageFieldSlots, contentsSlots });
      const g = geometry(sectionPageIndex);
      top = g.top;
      bottom = g.bottom;
      current = { ...{ pageRole }, widthPt: widthPt2, heightPt, backgroundColor: "FFFFFF", commands: [], ...sectionId === void 0 ? {} : { sectionId, sectionPageIndex: sectionPageIndex++ } };
      pages.push(current);
      y = top;
      if (bodySideBorders && sectionId) {
        const y1Pt = g.h ? g.hy + g.h.heightPt : g.top;
        const y2Pt = g.f ? g.fy : g.bottom;
        if (y2Pt > y1Pt) current.borders = [left, left + available].map((x) => ({
          nodeId: sectionId,
          x1Pt: x,
          x2Pt: x,
          y1Pt,
          y2Pt,
          widthPt: 0.5,
          color: "000000"
        }));
      }
      if (columnRules) {
        const { table: table2, xs } = columnRules, stroke = resolveTableStroke(table2, "insideVertical");
        current.borders ??= [];
        for (const x of xs) current.borders.push({
          nodeId: table2.id,
          x1Pt: x,
          x2Pt: x,
          y1Pt: g.top,
          y2Pt: g.bottom,
          ...strokePaintProps(stroke)
        });
      }
      for (const [kind, m, at] of [["header", g.h, g.hy], ["footer", g.f, g.fy]]) {
        if (!m)
          continue;
        const rule = visibility[kind];
        const paint = (id, emit) => {
          if (rule.first.has(id) && current.sectionPageIndex !== 0) return;
          if (rule.last.has(id) || kind === "footer" && activeBands.footer?.finalImageIds?.includes(id)) finalPaint.push(emit);
          else emit();
        };
        if (m.fills.length) {
          current.fills ??= [];
          for (const f of m.fills) paint(f.nodeId, () => current.fills.push({ ...f, xPt: bandRegion(kind).left + f.xPt, yPt: at + f.yPt }));
        }
        if (m.borders.length) {
          current.borders ??= [];
          for (const b of m.borders)
            paint(b.nodeId, () => current.borders.push({ ...b, x1Pt: bandRegion(kind).left + b.x1Pt, x2Pt: bandRegion(kind).left + b.x2Pt, y1Pt: at + b.y1Pt, y2Pt: at + b.y2Pt }));
        }
        for (const run of m.commands)
          if (!hideNumbers || !m.numberBlocks.has(run.nodeId))
            paint(run.nodeId, () => current.commands.push({ ...run, id: `${kind}-${pages.length}-${run.id}`, bounds: { ...run.bounds, xPt: bandRegion(kind).left + run.bounds.xPt, yPt: at + run.bounds.yPt } }));
        if (!hideNumbers)
          for (const slot2 of m.pageFields)
            paint(slot2.nodeId, () => pageFieldSlots.push({ ...slot2, pageIndex: pages.length - 1, sectionId, xPt: bandRegion(kind).left + slot2.xPt, yPt: at + slot2.yPt }));
        if (!hideNumbers)
          for (const t of m.pageTexts)
            paint(t.node.id, () => pageTexts.push({ ...t, pageIndex: pages.length - 1, sectionId, xPt: bandRegion(kind).left + t.xPt, yPt: at + t.yPt }));
        if (m.images.length) {
          for (const image of m.images) {
            const placed = { ...image, xPt: bandRegion(kind).left + image.xPt, yPt: at + image.yPt };
            paint(image.nodeId, () => addImage(placed));
          }
        }
      }
    };
    const ensureHeight = (height, id, cursor = pending(id, "node", { nodeType: d.nodes[id]?.type ?? "text-block" })) => {
      if (fixed && y + height > limit() + epsilon) throw new FormatStop(cursor.kind === "image" ? "image-does-not-fit" : "height-limit", [cursor]);
      if (y + height > bottom + epsilon)
        nextPage();
      if (height > bottom - top + epsilon)
        throw new LayoutError(id, "Item exceeds page content height");
    };
    const emitLine = (line, x, at) => {
      for (const run of line.runs ?? (line.run ? [line.run] : []))
        current.commands.push({ ...run, id: `run-${serial++}`, bounds: { ...run.bounds, xPt: x + run.bounds.xPt, yPt: at } });
    };
    const measureBlock = async (id, width) => {
      const n = d.nodes[id];
      if (n?.type !== "text-block")
        throw new LayoutError(id, "Expected a TextBlock");
      return n.children.some((child) => child.type === "text" && (child.textStyleId || child.styleOverride)) ? measureStyledCell(n, d.styles, width, runtime) : measureText(n, d.styles[n.props.textStyleId], width, runtime);
    };
    const emitItem = (item, x, at, width) => {
      if (item.kind === "text-line") {
        emitLine(item.line, x, at);
        return;
      }
      if (item.kind === "rule") {
        const border = ruleBorder(item.nodeId, item.rule, x, at);
        if (border) (current.borders ??= []).push(border);
        return;
      }
      if (item.kind === "frame") throw new LayoutError(item.nodeId, "Frame requires a page band cell");
      const image = Object.hasOwn(images, item.resourceId) ? images[item.resourceId] : void 0;
      if (!image)
        return;
      const fw = item.frameWidth, fh = item.heightPt, scale = Math.min(fw / image.width, fh / image.height), iw = image.width * scale, ih = image.height * scale;
      const frameLeft = x + (item.align === "right" ? width - fw : item.align === "center" ? (width - fw) / 2 : 0);
      addImage({ nodeId: item.nodeId, resourceId: item.resourceId, xPt: frameLeft + (fw - iw) / 2, yPt: at + (fh - ih) / 2, widthPt: iw, heightPt: ih });
    };
    const tablePaint = (t, bounded) => ({
      fill(xPt, yPt, widthPt3, heightPt2, color, nodeId) {
        current.fills ??= [];
        current.fills.push({ xPt, yPt, widthPt: widthPt3, heightPt: heightPt2, color, nodeId });
      },
      emitItem,
      border(x1Pt, y1Pt, x2Pt, y2Pt, nodeId, stroke = resolveTableStroke(t, "insideHorizontal")) {
        if (!legacyTableStrokeGeometry(t)) {
          const half = tableStrokeEnvelope(t) / 2, minX = bounded ? left : 0, maxX = bounded ? left + available : current.widthPt, minY = bounded ? fixed.start : 0, maxY = bounded ? limit() : current.heightPt;
          if (maxX - minX < half * 2 || maxY - minY < half * 2) throw new LayoutError(nodeId, "Stroke exceeds available frame");
          x1Pt = Math.max(minX + half, Math.min(maxX - half, x1Pt));
          x2Pt = Math.max(minX + half, Math.min(maxX - half, x2Pt));
          y1Pt = Math.max(minY + half, Math.min(maxY - half, y1Pt));
          y2Pt = Math.max(minY + half, Math.min(maxY - half, y2Pt));
          if (Math.hypot(x2Pt - x1Pt, y2Pt - y1Pt) <= epsilon) throw new LayoutError(nodeId, "Styled stroke does not fit available frame");
        } else if (bounded) {
          x1Pt = Math.max(left + 0.25, Math.min(left + available - 0.25, x1Pt));
          x2Pt = Math.max(left + 0.25, Math.min(left + available - 0.25, x2Pt));
        }
        current.borders ??= [];
        current.borders.push({ x1Pt, y1Pt, x2Pt, y2Pt, nodeId, ...strokePaintProps(stroke) });
      }
    });
    const extendDividers = (t, target) => {
      if (!t.props.extendVerticalBordersToEnding || !current.borders?.length || target <= y + epsilon) return;
      const width = t.columns.reduce((sum, c) => sum + toPt(c.width), 0);
      const x = left + Math.max(0, available - width) * (t.props.tableOffsetRatio ?? 0);
      for (const edge of current.borders) {
        if (edge.nodeId !== t.id || edge.x1Pt !== edge.x2Pt || edge.x1Pt <= x + epsilon || edge.x1Pt >= x + width - epsilon || Math.abs(edge.y2Pt - y) > epsilon) continue;
        edge.y2Pt = Math.max(edge.y2Pt, Math.min(target, current.heightPt - edge.widthPt / 2));
      }
    };
    const table = async (t, endingHeight, minPreviousRows) => {
      const bounded = !!fixed;
      if (bounded) y += 0.25;
      {
        const offset = t.props.tableOffsetRatio === void 0 ? 0 : Math.max(0, available - t.columns.reduce((sum, column) => sum + toPt(column.width), 0)) * t.props.tableOffsetRatio;
        await cellTableFlow(d, t, runtime, {
          bounded,
          ...minPreviousRows ? { minPreviousRows } : {},
          ...endingHeight ? { endingHeight } : {},
          ...bounds?.rows ? { source: { ...bounds.rows, save: (point) => bounds.rows.save({ ...point, serial, page: pages.length }) } } : {},
          ...bounds?.pauseTable ? { pauseAfterPage: async (measuredRows, retainedRows) => {
            bounds.signal?.throwIfAborted();
            await bounds.pauseTable({ closedPages: pages.length - 1, tableId: t.id, measuredRows, retainedRows });
            bounds.signal?.throwIfAborted();
          } } : {},
          ...bounds?.tablePass?.table === t ? { pass: bounds.tablePass } : {},
          reusePage(index, tail) {
            const pass = bounds?.tablePass, prior = pass?.previous?.draw.pages;
            if (!pass || !prior || index !== pages.length - 1 || current.commands.length || prior[index]?.commands[0]?.id !== "run-" + serial) return false;
            const limit2 = tail ? prior.length : index + 1;
            pages.pop();
            for (let i = index; i < limit2; i++) {
              current = { ...prior[i] };
              serial += current.commands.length;
              pages.push(current);
              pass.reused++;
            }
            return true;
          },
          omitImage(nodeId) {
            const f = instanceForNode(d, nodeId);
            if (fixed || f?.sizing.mode !== "auto") return false;
            warnings.push(formatWarning(f, "FORMAT_IMAGE_NOT_SHOWN", { reason: "image-exceeds-page", pending: [pending(nodeId, "image")] }));
            omittedNodeIds.add(nodeId);
            return true;
          },
          warn(issue2) {
            warnings.push(issue2);
          },
          get top() {
            return bounded ? fixed.start + 0.25 : top;
          },
          get bottom() {
            return bounded ? limit() - 0.25 : limit();
          },
          get nextCapacity() {
            if (fixed) return 0;
            const g = geometry(sectionPageIndex);
            return g.bottom - g.top;
          },
          left: left + offset,
          availableWidth: available,
          get y() {
            return y;
          },
          set y(v) {
            y = v;
          },
          nextPage() {
            if (endingHeight) extendDividers(t, bottom);
            nextPage();
          },
          ...tablePaint(t, bounded)
        });
        if (bounded) y += 0.25;
        return;
      }
    };
    const sections = d.sections;
    for (const section of sections) {
      if (!section.rootIds.some((id) => d.nodes[id]?.type !== "page-break" && (d.nodes[id]?.type !== "table-of-contents" || contentsById.get(id).length > 0)) && !d.formatInstances?.some((f) => f.sectionId === section.sectionId && f.sizing.mode === "fixed") && !(section.role === "cover" || section.sourceKind === "blank"))
        continue;
      hideNumbers = "numbering" in section && section.numbering?.visibility === "hide";
      sectionId = section.sectionId;
      sectionPageIndex = bounds?.rows?.start?.page ?? 0;
      cover = section.role === "cover";
      pageRole = cover ? "cover" : section.sourceKind === "blank" ? "blank" : "body";
      setPage(section.page);
      innerTop = top;
      innerBottom = bottom;
      modes = section;
      bands = {};
      continuationBands = {};
      activeBands = section;
      visibility = { header: bandVisibility(section.header), footer: bandVisibility(section.footer) };
      bodySideBorders = section.bodySideBorders === true;
      const ruleTable = columnRuleTable(section, d);
      columnRules = void 0;
      if (ruleTable) {
        let x = left;
        columnRules = { table: ruleTable, xs: ruleTable.columns.slice(0, -1).map(({ width }) => x += toPt(width)) };
      }
      if (pageRole === "body")
        for (const k of ["header", "footer"]) {
          const b = activeBands[k];
          if (!b || modes[k === "header" ? "headerMode" : "footerMode"] === "none")
            continue;
          const region = bandRegion(k);
          if (region.width <= 0)
            throw new LayoutError(b.rootIds[0] ?? "page-band", "Page band has no available width", sectionId, k + ".placement");
          const measure2 = async (band, variant) => {
            const key = `${sectionId}:${k}:${region.width}:${variant}`;
            const cached = bandCache.get(key);
            if (cached) return cached;
            let m;
            try {
              m = await measurePageBand(band, d.styles, region.width, runtime, images, heightPt);
            } catch (e) {
              if (e instanceof LayoutError)
                throw new LayoutError(e.nodeId, e.message, sectionId, k + ".nodes." + e.nodeId + (e.path ? "." + e.path : ""));
              throw e;
            }
            bandCache.set(key, m);
            return m;
          };
          const continuation = continuationBand(b);
          if (modes[`${k}Mode`] !== "continuation") bands[k] = await measure2(b, "first");
          if (modes[`${k}Mode`] !== "first") continuationBands[k] = continuation === b && bands[k] ? bands[k] : await measure2(continuation, "continuation");
        }
      if (bounds?.rows?.start) while (pages.length < sectionPageIndex)
        pages.push({ widthPt: widthPt2, heightPt, backgroundColor: "FFFFFF", sectionId, commands: [] });
      nextPage();
      let pendingBreak = false;
      let previousRoot;
      const renderRoot = async (id) => {
        const previous = previousRoot;
        previousRoot = id;
        activeNode = id;
        const n = d.nodes[id];
        if (n?.type === "page-break") {
          if (fixed) throw new FormatStop("explicit-page-break", [pending(id, "node", { nodeType: "page-break" })]);
          pendingBreak = true;
          return;
        }
        if (n?.type === "table" && !n.rowIds.length)
          return;
        const contents = n?.type === "table-of-contents" ? await measureContents(n, contentsById.get(id), d.styles[n.props.textStyleId], available, runtime) : void 0;
        if (contents && !contents.length)
          return;
        if (pendingBreak) {
          if (y > top + epsilon)
            nextPage();
          pendingBreak = false;
        }
        if (!fixed && n?.type === "text-block" && n.props.toc && runtime.spacingProbe?.keepTableStart?.(id)) {
          const index = section.rootIds.indexOf(id), next = section.rootIds.slice(index + 1, index + 3), prefix = [id];
          let t = d.nodes[next[0]];
          if (t?.type === "text-block" && !t.props.toc && d.nodes[next[1]]?.type === "table") {
            prefix.push(t.id);
            t = d.nodes[next[1]];
          }
          if (t?.type === "table" && t.rowIds.length) {
            let required = await tableStartHeight(d, t, runtime);
            for (const p of prefix) required += (await measureBlock(p, available)).reduce((sum, line) => sum + line.heightPt, 0);
            const full = geometry(sectionPageIndex).bottom - geometry(sectionPageIndex).top;
            if (required > full + epsilon) throw new LayoutError(id, "Table-start group exceeds page content height");
            if (y + required > bottom + epsilon && y > top + epsilon) nextPage();
          }
        }
        if (n?.type === "columns") {
          await flowBodyColumns(d, n, runtime, {
            left,
            width: available,
            signal: bounds?.signal,
            nextPage,
            emit: emitItem,
            get top() {
              return top;
            },
            tablePaint: (t) => tablePaint(t, false),
            get y() {
              return y;
            },
            set y(value) {
              y = value;
            },
            get bottom() {
              return bottom;
            },
            get nextCapacity() {
              const g = geometry(sectionPageIndex);
              return g.bottom - g.top;
            }
          });
        } else if (n?.type === "table") {
          if (previous && d.nodes[previous]?.type === "table") {
            const gap = runtime.spacingProbe?.tableBoundaryPt?.(previous, id) ?? 0;
            if (!Number.isFinite(gap) || gap < 0 || gap > 100) throw new LayoutError(id, "Invalid spacing probe table boundary");
            if (y > top + epsilon) y += gap;
          }
          const follows = ending?.rootIds.length && section.rootIds[ending.rootStartIndex - 1] === id;
          const inline = !ending && section.footer?.finalImageIds?.length && section.rootIds.at(-1) === id && n.props.repeatHeaderRows && n.rowIds.length && d.sourceMap[n.rowIds.at(-1)]?.itemIndex === void 0 && n.rowIds.some((row) => d.sourceMap[row]?.itemIndex !== void 0);
          await table(n, follows ? async () => {
            const size = await measure(geometry(sectionPageIndex));
            return size.pages === 1 ? size.height : Infinity;
          } : void 0, follows ? ending?.minPreviousRows : inline ? rowsForItems(d, id, 1) : void 0);
        } else if (n?.type === "text-block") {
          if (n.props.heightMode === "fixed") {
            const measured2 = await measureFixedTextBlock(n, d.styles[n.props.textStyleId], available, runtime);
            if (fixed && y + measured2.heightPt > limit() + epsilon) throw new FormatStop("unbreakable-item-does-not-fit", [pending(id, "node", { nodeType: "text-block" })]);
            if (y + measured2.heightPt > bottom + epsilon)
              throw new LayoutError(id, "Reserved frame exceeds cover content area");
            let at = y + measured2.offsetPt;
            for (const line of measured2.lines) {
              emitLine(line, left, at);
              at += line.heightPt;
            }
            y += measured2.heightPt;
            return;
          }
          let lineIndex = 0;
          for (const line of await measureBlock(id, available)) {
            ensureHeight(line.heightPt, id, pending(id, "text", { lineIndex, ...line.run?.sourceStart === void 0 ? {} : { sourceOffset: line.run.sourceStart } }));
            const remaining = available - (line.occupiedWidthPt ?? 0);
            const offset = n.props.textAlign === "center" ? remaining / 2 : n.props.textAlign === "right" ? remaining : 0;
            emitLine(line, left + offset, y);
            y += line.heightPt;
            lineIndex++;
          }
        } else if (n?.type === "table-of-contents") {
          for (const measured2 of contents) {
            const { line, xOffsetPt, numberSlot } = measured2;
            ensureHeight(line.heightPt, n.id);
            emitLine(line, left + xOffsetPt, y);
            if (numberSlot)
              contentsSlots.push({ nodeId: n.id, ...numberSlot, pageIndex: pages.length - 1, xPt: left + available - numberSlot.widthPt, yPt: y });
            y += line.heightPt;
          }
        } else if (n?.type === "line") {
          const m = measureRule(n, available);
          ensureHeight(m.height, id);
          current.borders ??= [];
          if (m.stroke.style !== "none") {
            const half = m.thickness / 2, inset = m.stroke.style === "dotted" ? m.stroke.widthPt / 2 : 0, x1 = left + m.offset, x2 = x1 + m.width;
            if (inset && m.width <= 2 * inset) throw new LayoutError(id, "Stroke exceeds available line width");
            current.borders.push({ nodeId: id, x1Pt: x1 + inset, x2Pt: x2 - inset, y1Pt: y + m.before + half, y2Pt: y + m.before + half, ...strokePaintProps(m.stroke) });
          }
          y += m.height;
        } else if (n?.type === "image") {
          const fw = toPt(n.props.width), fh = toPt(n.props.height);
          if (fw > available + epsilon)
            throw new LayoutError(id, "Image frame exceeds printable page");
          const instance = instanceForNode(d, id);
          if (!fixed && instance?.sizing.mode === "auto" && fh > Math.max(bottom - top, geometry(sectionPageIndex).bottom - geometry(sectionPageIndex).top) + epsilon) {
            warnings.push(formatWarning(instance, "FORMAT_IMAGE_NOT_SHOWN", { reason: "image-exceeds-page", pending: [pending(id, "image")] }));
            omittedNodeIds.add(id);
            return;
          }
          ensureHeight(fh, id, pending(id, "image"));
          const image = Object.hasOwn(images, n.props.resourceId) ? images[n.props.resourceId] : void 0;
          const frameLeft = left + (n.props.align === "right" ? available - fw : n.props.align === "center" ? (available - fw) / 2 : 0);
          if (image) {
            const scale = Math.min(fw / image.width, fh / image.height), iw = image.width * scale, ih = image.height * scale;
            addImage({ nodeId: id, resourceId: n.props.resourceId, xPt: frameLeft + (fw - iw) / 2, yPt: y + (fh - ih) / 2, widthPt: iw, heightPt: ih });
          }
          y += fh;
        } else
          throw new LayoutError(id, "Unsupported root");
      };
      const instances = (d.formatInstances ?? []).filter((f) => f.sectionId === section.sectionId && f.rootStartIndex !== void 0).sort((a, b) => a.rootStartIndex - b.rootStartIndex);
      const ending = section.endingArea;
      const measured = /* @__PURE__ */ new Map();
      const measure = async (g) => {
        if (!ending) throw new Error("Missing ending area");
        const key = g.top + ":" + g.bottom;
        const prior = measured.get(key);
        if (prior) return prior;
        const { endingArea: _, header: __, footer: ___, ...source } = section;
        let extent = 0;
        const probe = {
          ...d,
          rootIds: ending.rootIds,
          sections: [{ ...source, rootIds: ending.rootIds, headerMode: "none", footerMode: "none", page: { ...section.page, margin: { ...section.page.margin, top: { unit: "pt", value: g.top }, bottom: { unit: "pt", value: heightPt - g.bottom } } } }],
          formatInstances: (d.formatInstances ?? []).filter((f) => f.sectionId === section.sectionId && f.areaId === ending.areaId).map((f) => ({ ...f, ...f.rootStartIndex === void 0 ? {} : { rootStartIndex: f.rootStartIndex - ending.rootStartIndex } }))
        };
        const draw = await documentFlow(probe, runtime, images, { maxPages: bounds?.maxPages ?? 1e4, ...bounds?.signal ? { signal: bounds.signal } : {}, maxImagePlacements: bounds?.maxImagePlacements ?? 1e4, onSectionEnd: (e) => {
          extent = e.y - e.top;
        } });
        const result = { pages: draw.pages.length, height: extent };
        measured.set(key, result);
        return result;
      };
      const renderEnding = async () => {
        if (!ending?.rootIds.length) return;
        if (pendingBreak) {
          if (y > top + epsilon) nextPage();
          pendingBreak = false;
        }
        let size = await measure({ top, bottom });
        const preceding = previousRoot ? d.nodes[previousRoot] : void 0;
        const adjacent = previousRoot && d.nodes[previousRoot]?.type === "table" && d.nodes[ending.rootIds[0]]?.type === "table";
        const gap = adjacent ? runtime.spacingProbe?.tableBoundaryPt?.(previousRoot, ending.rootIds[0]) ?? 0 : 0;
        if (!Number.isFinite(gap) || gap < 0 || gap > 100) throw new LayoutError(ending.rootIds[0], "Invalid spacing probe table boundary");
        if (size.pages === 1 && y + gap + size.height <= bottom + epsilon) {
          if (preceding?.type === "table") extendDividers(preceding, bottom - size.height);
          y = bottom - size.height;
          previousRoot = void 0;
        } else {
          const next = geometry(sectionPageIndex), nextSize = await measure(next);
          if (nextSize.pages === 1 && nextSize.height <= next.bottom - next.top + epsilon) {
            if (preceding?.type === "table") extendDividers(preceding, bottom);
            nextPage();
            size = nextSize;
            y = bottom - size.height;
            previousRoot = void 0;
          }
        }
        const firstPage = pages.length - 1;
        for (const id of ending.rootIds) await renderRoot(id);
        const delta = Math.max(0, bottom - y), lastPage = pages.length - 1;
        const owns = (id) => d.sourceMap[id]?.sectionId === section.sectionId && d.sourceMap[id]?.areaId === ending.areaId;
        if (delta > epsilon) {
          for (const c of current.commands) if (owns(c.nodeId)) c.bounds = { ...c.bounds, yPt: c.bounds.yPt + delta };
          for (const b of current.borders ?? []) if (owns(b.nodeId)) {
            b.y1Pt += delta;
            b.y2Pt += delta;
          }
          for (const f of current.fills ?? []) if (owns(f.nodeId)) f.yPt += delta;
          for (const i of current.images ?? []) if (owns(i.nodeId)) i.yPt += delta;
          for (const slot2 of [...pageTexts, ...pageFieldSlots, ...contentsSlots]) if (slot2.pageIndex === lastPage && owns("nodeId" in slot2 ? slot2.nodeId : slot2.node.id)) slot2.yPt += delta;
        }
        if (lastPage >= firstPage) y = bottom;
      };
      let position = 0, fi = 0;
      while (position < section.rootIds.length || fi < instances.length) {
        if (ending?.verticalAlign === "bottom" && ending.rootIds.length && position === ending.rootStartIndex) {
          await renderEnding();
          position = section.rootIds.length;
          fi = instances.length;
          continue;
        }
        const f = instances[fi];
        if (!f || f.rootStartIndex !== position) {
          await renderRoot(section.rootIds[position++]);
          if (bounds?.tablePass?.done) break;
          continue;
        }
        fi++;
        if (f.sizing.mode === "auto") {
          for (const id of f.rootIds) await renderRoot(id);
          position += f.rootIds.length;
          continue;
        }
        if (pendingBreak) {
          if (y > top + epsilon) nextPage();
          pendingBreak = false;
        }
        const height = toPt(f.sizing.height), availableHeight = Math.max(0, bottom - y), completed = /* @__PURE__ */ new Set();
        const markOmitted = (processed = []) => {
          const shown = new Set(processed), remaining = f.rootIds.filter((id) => !completed.has(id)), todo = [...remaining];
          while (todo.length) {
            const id = todo.pop();
            if (shown.has(id)) continue;
            omittedNodeIds.add(id);
            const n = d.nodes[id];
            if (!n) continue;
            for (const key of ["rowIds", "cellIds", "childIds"]) if (key in n) todo.push(...n[key]);
          }
        };
        if (availableHeight === 0) {
          warnings.push(formatWarning(f, "FORMAT_FRAME_NOT_SHOWN", { reason: "insufficient-page-space", sectionPageIndex: sectionPageIndex - 1, requiredHeightPt: height, availableHeightPt: availableHeight }));
          markOmitted();
        } else {
          fixed = { instance: f, start: y, end: Math.min(y + height, bottom) };
          try {
            for (const id of f.rootIds) {
              await renderRoot(id);
              completed.add(id);
            }
          } catch (error) {
            if (!(error instanceof FormatStop)) throw error;
            warnings.push(formatWarning(f, "FORMAT_CONTENT_OMITTED", { reason: error.reason, pending: error.pending }));
            markOmitted(error.completedNodeIds);
          } finally {
            y = fixed.end;
            fixed = void 0;
          }
        }
        position += f.rootIds.length;
      }
      for (const emit of finalPaint) emit();
      bounds?.onSectionEnd?.({ y, top, bottom });
    }
    if (!pages.length) throw new LayoutError(d.rootIds[0] ?? "document", "No layout content in document");
    assignSystemPageNumbers(d, { pages });
    return { pages, ...omittedNodeIds.size ? { omittedNodeIds: [...omittedNodeIds] } : {}, ...warnings.length ? { warnings } : {}, ...pageTexts.length ? { pageTexts } : {}, ...pageFieldSlots.length ? { pageFieldSlots } : {}, ...contentsSlots.length ? { contentsSlots } : {} };
  } catch (error) {
    if (error instanceof LayoutError) error.warnings = warnings;
    throw error;
  }
}

// src/layout/fillContentsNumbers.ts
async function measureNumber(nodeId, text2, style, widthPt2, runtime) {
  const fontId = fontIdForStyle(style, runtime);
  const shaped = await runtime.shape(text2, fontId, style.fontSize.value), advance = shaped.glyphs.reduce((sum, g) => sum + g.advancePt, 0), left = Math.min(0, shaped.inkLeftPt ?? 0), right = Math.max(advance, shaped.inkRightPt ?? 0);
  if (right - left > widthPt2 + 1e-6 || shaped.ascentPt + shaped.descentPt > style.lineHeightPt + 1e-6) throw new LayoutError(nodeId, "Page number ink does not fit the reserved slot");
  return { nodeId, kind: "glyph-run", text: text2, fontId, fontSizePt: style.fontSize.value, lineHeightPt: style.lineHeightPt, baselineOffsetPt: shaped.ascentPt + (style.lineHeightPt - shaped.ascentPt - shaped.descentPt) / 2, color: style.color?.toUpperCase() ?? "000000", ...style.underline ? { underline: true } : {}, bounds: { xPt: widthPt2 - right, yPt: 0, widthPt: advance, heightPt: style.lineHeightPt }, glyphs: shaped.glyphs, ...shaped.glyphInkBoundsPt ? { glyphInkBoundsPt: shaped.glyphInkBoundsPt } : {} };
}
async function fillContentsNumbers(draw, anchors, runtime, systemNumbers = false) {
  for (const [i, slot2] of (draw.contentsSlots ?? []).entries()) {
    const target = anchors[slot2.anchorId];
    if (!target) {
      const error = new LayoutError(slot2.nodeId, "Missing contents destination");
      if (draw.omittedAnchorIds?.includes(slot2.anchorId)) error.reason = "omitted-destination";
      throw error;
    }
    const page = draw.pages[target.pageIndex];
    if (systemNumbers && !page?.pageNumbering) throw new LayoutError(slot2.nodeId, "Missing contents target numbering metadata");
    if (systemNumbers && page.pageNumbering.current === null) continue;
    const text2 = String(systemNumbers ? page.pageNumbering.current : page.countedPageNumber ?? target.pageIndex + 1), id = `contents-number-${i}`, run = await measureNumber(slot2.nodeId, text2, slot2.style, slot2.widthPt, runtime);
    draw.pages[slot2.pageIndex].commands.push({ ...run, id, bounds: { ...run.bounds, xPt: slot2.xPt + run.bounds.xPt, yPt: slot2.yPt }, sourceStart: 0, links: [{ id, start: 0, end: text2.length, link: { type: "reference", text: text2, target: slot2.anchorId } }] });
  }
  delete draw.contentsSlots;
}

// src/layout/fillPageFields.ts
async function fillPageFields(draw, runtime) {
  const sectionTotals = /* @__PURE__ */ new Map();
  for (const { sectionId } of draw.pages) if (sectionId !== void 0)
    sectionTotals.set(sectionId, (sectionTotals.get(sectionId) ?? 0) + 1);
  const valueOf = (field, sectionId, n) => field === "sectionTotal" ? sectionTotals.get(sectionId) ?? null : n[field];
  for (const [i, slot2] of (draw.pageFieldSlots ?? []).entries()) {
    const page = draw.pages[slot2.pageIndex], n = page?.pageNumbering;
    if (!n) throw new LayoutError(slot2.nodeId, "Missing system page metadata", slot2.sectionId, "children." + slot2.fieldId);
    if (n.visibility === "hide") continue;
    const value = valueOf(slot2.field, slot2.sectionId, n);
    if (value === null) throw new LayoutError(slot2.nodeId, "Current number is undefined on excluded page", slot2.sectionId, "children." + slot2.fieldId);
    try {
      const run = await measureNumber(slot2.nodeId, String(value), slot2.style, slot2.widthPt, runtime);
      page.commands.push({ ...run, id: `system-page-${i}`, bounds: { ...run.bounds, xPt: slot2.xPt + run.bounds.xPt, yPt: slot2.yPt } });
    } catch (e) {
      if (e instanceof LayoutError) throw new LayoutError(slot2.nodeId, e.message, slot2.sectionId, "children." + slot2.fieldId);
      throw e;
    }
  }
  for (const [i, t] of (draw.pageTexts ?? []).entries()) {
    const page = draw.pages[t.pageIndex], n = page?.pageNumbering;
    if (!n) throw new LayoutError(t.node.id, "Missing system page metadata", t.sectionId);
    if (n.visibility === "hide") continue;
    const children = [];
    for (const c of t.node.children) {
      if (c.type !== "system-page-field") {
        children.push(c);
        continue;
      }
      const value = valueOf(c.field, t.sectionId, n);
      if (value === null) throw new LayoutError(t.node.id, "Current number is undefined on excluded page", t.sectionId, "children." + c.id);
      try {
        await measureNumber(t.node.id, String(value), t.style, toPt(c.width), runtime);
      } catch (e) {
        if (e instanceof LayoutError) throw new LayoutError(t.node.id, e.message, t.sectionId, "children." + c.id);
        throw e;
      }
      children.push({ id: c.id, type: "text", text: String(value) });
    }
    const lines = await measureText({ ...t.node, children }, t.style, t.widthPt, runtime);
    if (lines.length !== 1) throw new LayoutError(t.node.id, "Compact page text must fit one reserved line", t.sectionId, "props.pageFieldLayout");
    const line = lines[0];
    if (!line.run) continue;
    const width = line.occupiedWidthPt ?? 0, offset = t.node.props.textAlign === "center" ? (t.widthPt - width) / 2 : t.node.props.textAlign === "right" ? t.widthPt - width : 0;
    page.commands.push({ ...line.run, id: `system-page-text-${i}`, bounds: { ...line.run.bounds, xPt: t.xPt + offset + line.run.bounds.xPt, yPt: t.yPt } });
  }
  delete draw.pageTexts;
  delete draw.pageFieldSlots;
}

// src/layout/linkGeometry.ts
function indexDestinations(document, draw) {
  const targets = new Map(Object.values(document.nodes).filter((n) => n.type === "text-block" && n.props.anchorId !== void 0).map((n) => [n.id, n.props.anchorId]));
  const anchors = /* @__PURE__ */ Object.create(null);
  for (const [pageIndex, page] of draw.pages.entries()) for (const run of page.commands) {
    const anchor = targets.get(run.nodeId);
    if (anchor !== void 0 && !Object.hasOwn(anchors, anchor) && run.text.trim()) anchors[anchor] = { pageIndex, xPt: run.bounds.xPt, yPt: run.bounds.yPt };
  }
  const omitted = [];
  for (const [id, anchor] of targets) if (!Object.hasOwn(anchors, anchor)) {
    if (draw.omittedNodeIds?.includes(id)) omitted.push(anchor);
    else throw new LayoutError(id, "Destination has no nonempty positioned line");
  }
  if (omitted.length) draw.omittedAnchorIds = omitted;
  return anchors;
}
function resolveLinkGeometry(document, draw, provided) {
  const anchors = provided ?? indexDestinations(document, draw);
  for (const page of draw.pages) for (const run of page.commands) {
    if (!run.links?.length) continue;
    let cursor = run.bounds.xPt;
    const areas = /* @__PURE__ */ new Map();
    for (const [glyphIndex, glyph] of run.glyphs.entries()) {
      const start = (run.sourceStart ?? 0) + glyph.clusterStartOffset, end = (run.sourceStart ?? 0) + glyph.clusterEndOffset;
      const owners2 = run.links.filter((s) => s.start < end && s.end > start);
      if (owners2.length > 1) throw new LayoutError(run.nodeId, "Ambiguous link ownership of a shaped cluster");
      const owner = owners2[0];
      if (owner) {
        const ink = run.glyphInkBoundsPt?.[glyphIndex];
        const left = Math.min(cursor, cursor + (ink?.left ?? glyph.offsetXPt)), right = Math.max(cursor + glyph.advancePt, cursor + (ink?.right ?? glyph.offsetXPt + glyph.advancePt));
        const previous = areas.get(owner.id);
        if (previous) {
          const x = Math.min(previous.rect.xPt, left);
          previous.rect.widthPt = Math.max(previous.rect.xPt + previous.rect.widthPt, right) - x;
          previous.rect.xPt = x;
        } else areas.set(owner.id, { nodeId: run.nodeId, linkId: owner.id, rect: { xPt: left, yPt: run.bounds.yPt, widthPt: right - left, heightPt: run.bounds.heightPt }, destination: owner.link.type === "reference" ? { type: "internal", target: owner.link.target } : { type: "external", url: owner.link.type === "url" ? owner.link.value : owner.link.url } });
      }
      cursor += glyph.advancePt;
    }
    const nonempty = [...areas.values()].filter((a) => a.rect.widthPt > 0);
    if (nonempty.length) (page.annotations ??= []).push(...nonempty);
  }
  if (Object.keys(anchors).length) draw.anchors = anchors;
  for (const page of draw.pages) for (const a of page.annotations ?? []) if (a.destination.type === "internal" && !Object.hasOwn(anchors, a.destination.target)) {
    const error = new LayoutError(a.nodeId, "Missing positioned destination");
    if (draw.omittedAnchorIds?.includes(a.destination.target)) error.reason = "omitted-destination";
    throw error;
  }
}

// src/runtime/cacheTextRuntime.ts
function cacheTextRuntime(base, limits = { maxBytes: 8 * 1024 * 1024, maxEntries: 8192 }) {
  const entries = /* @__PURE__ */ new Map();
  let bytes = 0, disposed = false;
  async function get(key, load) {
    if (disposed) return load();
    const hit = entries.get(key);
    if (hit !== void 0) {
      entries.delete(key);
      entries.set(key, hit);
      return JSON.parse(hit);
    }
    const result = await load(), value = JSON.stringify(result), size = 2 * (key.length + value.length);
    if (!disposed && size <= limits.maxBytes && limits.maxEntries > 0) {
      while (entries.size && (bytes + size > limits.maxBytes || entries.size >= limits.maxEntries)) {
        const oldest = entries.keys().next().value;
        bytes -= 2 * (oldest.length + entries.get(oldest).length);
        entries.delete(oldest);
      }
      const previous = entries.get(key);
      if (previous !== void 0) {
        bytes -= 2 * (key.length + previous.length);
        entries.delete(key);
      }
      entries.set(key, value);
      bytes += size;
    }
    return result;
  }
  return {
    ...base.nativeCellBatch ? { nativeCellBatch: true } : {},
    ...base.spacingProbe ? { spacingProbe: base.spacingProbe } : {},
    ...base.fontId ? { fontId: (style) => base.fontId(style) } : {},
    dispose() {
      disposed = true;
      entries.clear();
      bytes = 0;
    },
    breaks: (text2) => get(JSON.stringify(["breaks", text2]), () => base.breaks(text2)),
    shape: (text2, font, size) => get(JSON.stringify(["shape", font, size, text2]), () => base.shape(text2, font, size))
  };
}

// src/template/areas.ts
function buildAreaIndex(t) {
  const byId = /* @__PURE__ */ new Map();
  const add = (fields, scope, sectionId) => {
    for (const [key, field] of Object.entries(fields)) if (field.type === "area") byId.set(field.areaId, { scope, sectionId, key, field, formatsByKey: /* @__PURE__ */ new Map() });
  };
  add(t.globalSchema.fields, "global");
  for (const section of t.sections) add(section.inputSchema.fields, "section", section.id);
  for (const [id, f] of Object.entries(t.areaFormats ?? {})) byId.get(f.ownerAreaId)?.formatsByKey.set(f.key, { id, format: f });
  return { byId };
}

// src/data/prepareAssembly.ts
var assemblyKey = (v) => typeof v === "string" && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(v);
var instanceSectionId = (key) => "instance-" + key;
function coverOrder(t, sections) {
  const issues = [];
  let covers = 0;
  for (const [i, e] of sections.entries()) if (object(e) && t.sections.find((s) => s.sectionKey === e.sectionKey)?.role === "cover") {
    if (i !== 0) issues.push(issue("SECTION_COVER_POSITION", `sections[${i}]`));
    if (++covers > 1) issues.push(issue("SECTION_COVER_DUPLICATE", `sections[${i}]`));
  }
  return issues;
}
function prepareAssembly(t, fingerprint, input) {
  const issues = [], warnings = [], fail = (c, p) => issues.push(issue(c, p));
  if (!isJson(input) || !object(input) || !keys(input, ["docKey", "version", "data", "sections"]) || input.docKey !== t.docKey || own(input, "version") && input.version !== t.version) return { ok: false, issues: [issue("INVALID_DATA", "request")], warnings };
  if (!Array.isArray(input.sections)) return { ok: false, issues: [issue("SECTION_INPUT_SHAPE", "sections")], warnings };
  if (!input.sections.length) fail("SECTION_ASSEMBLY_EMPTY", "sections");
  if (input.sections.length > 2e3) return { ok: false, issues: [issue("LIMIT_EXCEEDED", "sections")], warnings };
  const index = buildAreaIndex(t), data = validateValues(t.globalSchema, own(input, "data") ? input.data : {}, "data", issues, warnings, "request", false, index), seen = /* @__PURE__ */ new Set(), sections = [];
  for (const [i, e] of input.sections.entries()) {
    const path = `sections[${i}]`;
    if (!object(e) || !keys(e, ["sectionKey", "instanceKey", "data", "header", "footer"])) {
      fail("SECTION_INPUT_SHAPE", path);
      continue;
    }
    const s = t.sections.find((s2) => s2.sectionKey === e.sectionKey);
    if (!s) {
      fail("SECTION_KEY_UNKNOWN", path + ".sectionKey");
      continue;
    }
    if (!assemblyKey(e.instanceKey)) {
      fail("SECTION_INSTANCE_REQUIRED", path + ".instanceKey");
      continue;
    }
    if (seen.has(e.instanceKey)) fail("SECTION_INSTANCE_DUPLICATE", path + ".instanceKey");
    seen.add(e.instanceKey);
    if (!object(e.data)) {
      fail("INVALID_DATA", path + ".data");
      continue;
    }
    const value = { id: s.id, sectionKey: s.sectionKey, instanceKey: e.instanceKey, data: validateValues(s.inputSchema, e.data, path + ".data", issues, warnings, "request", false, index) };
    for (const band of ["header", "footer"]) {
      if (s[band]) value[band] = validateValues(s[band].inputSchema, own(e, band) ? e[band] : {}, path + "." + band, issues, warnings);
      else if (own(e, band)) fail("INVALID_DATA", path + "." + band);
    }
    sections.push(value);
  }
  issues.push(...coverOrder(t, sections), ...warnings.map(({ action, ...w }) => ({ ...w, code: "INVALID_DATA" })));
  return issues.length ? { ok: false, issues, warnings: [] } : { ok: true, value: { schemaVersion: 3, template: { templateId: t.templateId, docKey: t.docKey, version: t.version, fingerprint, nodeModelVersion: 20 }, data, sections, content: [], originalContentCount: 0, skippedContentIndices: [], warnings: [] }, warnings: [] };
}
function validatePreparedAssembly(template, input) {
  const t = template.definition, fail = () => ({ ok: false, issues: [issue("INVALID_DATA", "prepared")], warnings: [] });
  if (!isJson(input) || !object(input) || !keys(input, ["schemaVersion", "template", "data", "sections", "content", "originalContentCount", "skippedContentIndices", "warnings"]) || input.schemaVersion !== 3 || !object(input.template) || !keys(input.template, ["templateId", "docKey", "version", "fingerprint", "nodeModelVersion"]) || input.template.nodeModelVersion !== 20 || input.template.templateId !== t.templateId || input.template.docKey !== t.docKey || input.template.version !== t.version || input.template.fingerprint !== template.fingerprint || !Array.isArray(input.sections) || !input.sections.length || input.sections.length > 2e3 || !Array.isArray(input.content) || input.content.length || input.originalContentCount !== 0 || !Array.isArray(input.skippedContentIndices) || input.skippedContentIndices.length || !Array.isArray(input.warnings) || input.warnings.length) return fail();
  if (coverOrder(t, input.sections).length) return fail();
  const index = buildAreaIndex(t), issues = [], warnings = [], seen = /* @__PURE__ */ new Set();
  validateValues(t.globalSchema, input.data, "data", issues, warnings, "prepared", false, index);
  for (const [i, e] of input.sections.entries()) {
    if (!object(e) || !keys(e, ["id", "sectionKey", "instanceKey", "data", "header", "footer"]) || !assemblyKey(e.instanceKey) || seen.has(e.instanceKey)) return fail();
    seen.add(e.instanceKey);
    const s = t.sections.find((s2) => s2.sectionKey === e.sectionKey);
    if (!s || e.id !== s.id) return fail();
    validateValues(s.inputSchema, e.data, `sections[${i}].data`, issues, warnings, "prepared", false, index);
    for (const band of ["header", "footer"]) {
      if (s[band]) validateValues(s[band].inputSchema, e[band], `sections[${i}].${band}`, issues, warnings, "prepared");
      else if (own(e, band)) return fail();
    }
  }
  return issues.length || warnings.length ? fail() : { ok: true, value: input, warnings: [] };
}

// src/data/prepareGeneration.ts
function prepareGeneration(template, input) {
  return prepareWithDefinition(template.definition, template.fingerprint, input);
}
function prepareWithDefinition(t, fingerprint, input) {
  if (t.nodeModelVersion !== 20) return { ok: false, issues: [{ code: "INVALID_DATA", path: "nodeModelVersion", message: "Only model20 documents are supported" }], warnings: [] };
  return prepareAssembly(t, fingerprint, input);
}

// src/binding/expansionBudget.ts
var MAX_EXPANDED_IDENTITIES = 1e5;
var ExpansionLimitError = class extends Error {
};
var ExpansionBudget = class {
  constructor(maximum = MAX_EXPANDED_IDENTITIES) {
    this.maximum = maximum;
  }
  maximum;
  count = 0;
  take() {
    if (++this.count > this.maximum) throw new ExpansionLimitError(`Expanded document exceeds ${this.maximum} node/inline identities`);
  }
};

// src/composition/validateRowGroupMetadata.ts
function validateRowGroupMetadata(d) {
  const issues = [], covered = /* @__PURE__ */ new Set(), fail = (p) => issues.push(issue("LAYOUT_FAILED", p, "Invalid row group boundary or source identity"));
  for (const [tableId, t] of Object.entries(d.nodes)) {
    if (t?.type !== "table" || !own(t, "rowGroups"))
      continue;
    const path = "nodes." + tableId + ".rowGroups";
    if (d.nodeModelVersion !== 20 || !Array.isArray(t.rowGroups) || !Array.isArray(t.rowIds)) {
      fail(path);
      continue;
    }
    const labelCellIds = /* @__PURE__ */ new Set(), groupRowIds = /* @__PURE__ */ new Set(), rowPositions = new Map(t.rowIds.map((id, i) => [id, i]));
    const nextIndex = /* @__PURE__ */ new Map();
    let previousEnd = t.props?.headerRowCount ?? 0;
    for (const [index, g] of t.rowGroups.entries()) {
      const p = path + `[${index}]`;
      if (!object(g) || !keys(g, ["groupId", "groupIndex", "rowIds", "prefixRowIds", "firstMemberRowId", "empty", "keepStart", "groupLabel", "summaryRowId"]) || !name(g.groupId) || g.groupId.includes("~") || !Number.isSafeInteger(g.groupIndex) || g.groupIndex !== (nextIndex.get(g.groupId) ?? 0) || !Array.isArray(g.rowIds) || !g.rowIds.length || !g.rowIds.every(name) || !Array.isArray(g.prefixRowIds) || !g.prefixRowIds.length && !own(g, "groupLabel") || !g.prefixRowIds.every(name) || typeof g.empty !== "boolean" || typeof g.keepStart !== "boolean") {
        fail(p);
        continue;
      }
      nextIndex.set(g.groupId, g.groupIndex + 1);
      const start = rowPositions.get(g.rowIds[0]) ?? -1, prefix = g.prefixRowIds.length;
      if (start < previousEnd || g.rowIds.length <= prefix || g.rowIds.some((id, i) => t.rowIds[start + i] !== id) || g.prefixRowIds.some((id, i) => g.rowIds[i] !== id) || g.firstMemberRowId !== g.rowIds[prefix] || g.empty && g.rowIds.length !== prefix + 1) {
        fail(p);
        continue;
      }
      previousEnd = start + g.rowIds.length;
      if (own(g, "summaryRowId")) {
        const summary = g.summaryRowId;
        if (!name(summary) || !g.groupLabel || t.rowIds[previousEnd] !== summary || d.sourceMap[summary]?.itemIndex !== g.groupIndex) fail(p + ".summaryRowId");
        previousEnd++;
      }
      if (own(g, "groupLabel")) {
        const label = g.groupLabel, first = d.nodes[g.firstMemberRowId];
        if (!object(label) || !keys(label, ["cellId", "sourceCellId", "memberCount"]) || !name(label.cellId) || !name(label.sourceCellId) || label.sourceCellId.includes("~") || !Number.isSafeInteger(label.memberCount) || label.memberCount !== (g.empty ? 0 : g.rowIds.length - prefix) || !g.keepStart || !first?.cellIds?.includes(label.cellId)) {
          fail(p + ".groupLabel");
          continue;
        }
        const cell = d.nodes[label.cellId], s = d.sourceMap[label.cellId], text2 = cell?.childIds?.length === 1 ? d.nodes[cell.childIds[0]] : void 0;
        if (cell?.type !== "table-cell" || cell.props.rowSpan !== Math.max(1, label.memberCount) || s?.sourceId !== label.sourceCellId || text2?.type !== "text-block" || !Array.isArray(text2.children) || text2.children.some((c) => c.type !== "text" && c.type !== "line-break") || !text2.children.map((c) => c.type === "line-break" ? "\n" : c.text).join("").trim() || text2.props?.heightMode === "fixed" || own(text2.props, "anchorId") || own(text2.props, "toc") || g.empty && first.props?.allowBreak !== false) {
          fail(p + ".groupLabel");
          continue;
        }
        labelCellIds.add(label.cellId);
      }
      for (const rid of g.rowIds)
        groupRowIds.add(rid);
      for (const [r, rid] of g.rowIds.entries()) {
        const itemIndex = r < prefix || g.empty ? void 0 : r - prefix, pending = [{ id: rid, label: false }];
        while (pending.length) {
          const entry = pending.pop(), id = entry.id, label = entry.label || id === g.groupLabel?.cellId;
          if (covered.has(id)) {
            fail(p);
            break;
          }
          covered.add(id);
          const s = d.sourceMap[id], node = d.nodes[id];
          if (!object(s) || s.groupId !== g.groupId || s.groupIndex !== g.groupIndex || s.itemIndex !== (label ? void 0 : itemIndex) || s.repeatId !== void 0) {
            fail("sourceMap." + id);
            continue;
          }
          if (node?.type === "table-row")
            pending.push(...node.cellIds.map((id2) => ({ id: id2, label })));
          else if (node?.type === "table-cell") {
            if ((node.props?.rowSpan ?? 1) > 1 && !labelCellIds.has(id))
              fail(p);
            pending.push(...node.childIds.map((id2) => ({ id: id2, label })));
          } else if (node?.type === "text-block")
            pending.push(...node.children.map((c) => ({ id: c.id, label })));
        }
      }
    }
    for (const [row, rid] of t.rowIds.entries())
      for (const cid of d.nodes[rid].cellIds) {
        const span = d.nodes[cid].props.rowSpan ?? 1;
        if (span > 1 && !labelCellIds.has(cid) && t.rowIds.slice(row, row + span).some((id) => groupRowIds.has(id)))
          fail("nodes." + cid + ".props.rowSpan");
      }
  }
  for (const [id, s] of Object.entries(d.sourceMap))
    if (object(s) && (own(s, "groupId") || own(s, "groupIndex")) && !covered.has(id))
      fail("sourceMap." + id);
  return issues;
}

// src/template/formatSizing.ts
function isFormatSizing(value) {
  if (!object(value)) return false;
  if (value.mode === "auto") return keys(value, ["mode"]);
  const h = value.height;
  return value.mode === "fixed" && keys(value, ["mode", "height"]) && object(h) && keys(h, ["value", "unit"]) && ["pt", "mm"].includes(h.unit) && typeof h.value === "number" && Number.isFinite(h.value) && h.value > 0 && Number.isFinite(h.value * (h.unit === "mm" ? 72 / 25.4 : 1));
}

// src/composition/validateFormatInstances.ts
function validateFormatInstances(d) {
  const issues = [];
  const fail = (path) => issues.push({ code: "LAYOUT_FAILED", path, message: "Invalid Format instance boundary" });
  if (d.formatInstances === void 0) return issues;
  if (![19, 20].includes(d.nodeModelVersion) || !Array.isArray(d.formatInstances)) {
    fail("formatInstances");
    return issues;
  }
  const identities = /* @__PURE__ */ new Set(), claimedRoots = /* @__PURE__ */ new Set(), sectionEnds = /* @__PURE__ */ new Map();
  for (const [i, f] of d.formatInstances.entries()) {
    const p = `formatInstances[${i}]`;
    if (!object(f) || !keys(f, ["sectionId", "areaId", "areaEntryIndex", "areaFormatId", "format", "sizing", "rootIds", "rootStartIndex"]) || !["sectionId", "areaId", "areaFormatId", "format"].every((k) => name(f[k])) || !Number.isSafeInteger(f.areaEntryIndex) || f.areaEntryIndex < 0 || !isFormatSizing(f.sizing) || !Array.isArray(f.rootIds) || !f.rootIds.every(name)) {
      fail(p);
      continue;
    }
    const section = d.sections?.find((s) => s.sectionId === f.sectionId), identity = JSON.stringify([f.sectionId, f.areaId, f.areaEntryIndex]);
    if (!section || identities.has(identity)) {
      fail(p);
      continue;
    }
    identities.add(identity);
    if (f.rootStartIndex !== void 0) {
      const at = f.rootStartIndex;
      if (at < (sectionEnds.get(f.sectionId) ?? 0)) fail(p + ".rootStartIndex");
      sectionEnds.set(f.sectionId, at + f.rootIds.length);
      if (!Number.isSafeInteger(at) || at < 0 || at > section.rootIds.length || JSON.stringify(section.rootIds.slice(at, at + f.rootIds.length)) !== JSON.stringify(f.rootIds)) fail(p + ".rootStartIndex");
      const expected = section.rootIds.filter((id) => {
        const s = d.sourceMap[id];
        return s?.areaId === f.areaId && s.areaEntryIndex === f.areaEntryIndex;
      });
      if (JSON.stringify(expected) !== JSON.stringify(f.rootIds)) fail(p + ".rootIds");
    } else if (f.sizing.mode === "fixed") fail(p + ".rootStartIndex");
    for (const id of f.rootIds) {
      const source = d.sourceMap[id];
      if (claimedRoots.has(id) || !d.nodes[id] || !source || source.sectionId !== f.sectionId || source.areaId !== f.areaId || source.areaEntryIndex !== f.areaEntryIndex || source.areaFormatId !== f.areaFormatId) fail(p + ".rootIds");
      claimedRoots.add(id);
    }
    const all = Object.entries(d.sourceMap).filter(([, s]) => s.sectionId === f.sectionId && s.areaId === f.areaId && s.areaEntryIndex === f.areaEntryIndex);
    if (all.some(([, s]) => s.areaFormatId !== f.areaFormatId)) fail(p + ".areaFormatId");
    if (f.sizing.mode === "fixed" && all.some(([id]) => d.nodes[id]?.type === "table-of-contents")) fail(p + ".sizing");
  }
  return issues;
}

// src/fonts/validateSelection.ts
var object3 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var fontUuid = (v) => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
var fontWeight = (v) => Number.isInteger(v) && Number(v) >= 1 && Number(v) <= 1e3;
function isFontSelection(v) {
  if (!object3(v)) return false;
  if (v.kind === "unselected") return Object.keys(v).length === 1;
  return Object.keys(v).length === 4 && v.kind === "library" && fontUuid(v.releaseId) && fontWeight(v.weight) && ["normal", "italic"].includes(v.style);
}

// src/composition/endingArea.ts
function validEndingArea(s, d) {
  const a = s.endingArea;
  if (a === void 0) return true;
  if (!object(a) || !keys(a, ["areaId", "verticalAlign", "rootStartIndex", "rootIds", "minPreviousRows"]) || !name(a.areaId) || a.areaId.includes("~") || a.verticalAlign !== "bottom" && !(a.verticalAlign === "top" && a.minPreviousRows) || s.role !== "body" || s.sourceKind !== "authored" || !Number.isSafeInteger(a.rootStartIndex) || a.rootStartIndex < 0 || a.rootStartIndex > s.rootIds.length || !Array.isArray(a.rootIds)) return false;
  if ("minPreviousRows" in a && (!Number.isSafeInteger(a.minPreviousRows) || a.minPreviousRows < 1 || d.nodes[s.rootIds[a.rootStartIndex - 1]]?.type !== "table")) return false;
  if (JSON.stringify(s.rootIds.slice(a.rootStartIndex)) !== JSON.stringify(a.rootIds)) return false;
  const owned = s.rootIds.filter((id) => d.sourceMap[id]?.areaId === a.areaId);
  if (JSON.stringify(owned) !== JSON.stringify(a.rootIds)) return false;
  if (a.rootIds.some((id) => !d.nodes[id] || d.sourceMap[id]?.sectionId !== s.sectionId || ["page-break", "table-of-contents"].includes(d.nodes[id].type))) return false;
  return !(d.formatInstances ?? []).some((f) => f.sectionId === s.sectionId && f.areaId === a.areaId && f.sizing.mode !== "auto");
}

// src/composition/validateResolvedDocument.ts
var object4 = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var number = (v) => typeof v === "number" && Number.isFinite(v) && v > 0;
var name2 = (v) => typeof v === "string" && v.length > 0;
function keys2(v, allowed) {
  return Object.keys(v).every((k) => allowed.includes(k));
}
function collectIdsAfterGraphError(nodes) {
  const ids = new Set(Object.keys(nodes));
  for (const n of Object.values(nodes))
    if (object4(n) && n.type === "text-block" && Array.isArray(n.children)) {
      for (const c of n.children)
        if (object4(c) && typeof c.id === "string")
          ids.add(c.id);
    }
  return ids;
}
function validateResolvedDocument(input) {
  const issues = [];
  const fail = (path, nodeId) => issues.push({ code: "LAYOUT_FAILED", path, message: "Invalid or unsupported resolved document value", ...nodeId ? { nodeId } : {} });
  if (!isJson(input) || !object4(input)) {
    fail("document");
    return issues;
  }
  const d = input;
  if (d.nodeModelVersion !== 20) {
    fail("nodeModelVersion");
    return issues;
  }
  if (!keys2(d, ["schemaVersion", "nodeModelVersion", "template", "book", "styles", "rootIds", "nodes", "sourceMap", "formatInstances", ...[], ...["sections"]]) || ![1, 2].includes(d.schemaVersion) || d.nodeModelVersion !== 20)
    fail("document");
  if (!object4(d.template) || !keys2(d.template, ["templateId", "docKey", "version"]) || !name2(d.template.templateId) || !name2(d.template.docKey) || !Number.isInteger(d.template.version) || d.template.version < 1)
    fail("template");
  issues.push(...validateBookStyles(d));
  if (!object4(d.styles))
    return issues;
  if (!Array.isArray(d.rootIds) || d.rootIds.length === 0 && !(Array.isArray(d.sections) && d.sections.some((s) => s?.role === "cover" || s?.sourceKind === "blank")) || !d.rootIds.every(name2) || !object4(d.nodes) || !object4(d.sourceMap)) {
    fail("graph");
    return issues;
  }
  const empty = { type: "object", fields: {} };
  const graph = validateGraphWithIds({ rootIds: d.rootIds, nodes: d.nodes }, { bodyColumns: true, pageBreaks: true, allowEmptyRoots: true, heightModes: true, fixedRootIds: Array.isArray(d.sections) ? d.sections.filter((s) => s?.sourceKind === "authored").flatMap((s) => Array.isArray(s.rootIds) ? s.rootIds.filter((id) => d.sourceMap[id]?.origin === "authored") : []) : [], styles: d.styles, globalSchema: empty, localSchema: empty, repeats: [], resolved: true, rowGroups: true, images: true, merged: true, links: true, contents: true, scopedContents: true, cellContent: true }, "document");
  issues.push(...graph.issues.map((i) => ({ ...i, code: "LAYOUT_FAILED" })));
  const ids = graph.ids ?? collectIdsAfterGraphError(d.nodes);
  for (const [id, s] of Object.entries(d.sourceMap)) {
    if (object4(s) && ["areaId", "areaEntryIndex", "areaFormatId"].some((k) => Object.hasOwn(s, k)) && (!name2(s.areaId) || s.areaId.includes("~") || !name2(s.areaFormatId) || s.areaFormatId.includes("~") || !Number.isSafeInteger(s.areaEntryIndex) || s.areaEntryIndex < 0))
      fail("sourceMap." + id);
    if (!ids.has(id) || !object4(s) || !keys2(s, ["contentIndex", "format", "sourceId", "itemIndex", ...["groupId", "groupIndex"], ...["repeatId"], ...["areaId", "areaEntryIndex", "areaFormatId"], ...["origin", "sectionId"]]) || !(s.origin === "authored" ? s.contentIndex === void 0 && s.format === void 0 : Number.isInteger(s.contentIndex) && s.contentIndex >= 0 && name2(s.format)) || !name2(s.sourceId) || s.itemIndex !== void 0 && (!Number.isInteger(s.itemIndex) || s.itemIndex < 0) || s.repeatId !== void 0 && (!name2(s.repeatId) || s.repeatId.includes("~") || s.itemIndex === void 0))
      fail("sourceMap." + id);
  }
  validateSections(d, issues);
  if (!issues.length) issues.push(...validateFormatInstances(d));
  if (!issues.length) {
    const document = d;
    for (const [index, section] of document.sections.entries())
      if (!validColumnRuleScope(section, document)) issues.push({
        code: "LAYOUT_FAILED",
        path: `sections[${index}].rootIds`,
        message: "Column continuation requires one unmerged body grid and a repeating table footer"
      });
  }
  if (!issues.length) {
    const scopes = /* @__PURE__ */ new Set();
    for (const node of Object.values(d.nodes)) if (node.type === "table-of-contents") {
      const key = node.props.scope.kind === "document" ? "document" : "section:" + d.sourceMap[node.id].sectionId;
      if (scopes.has(key)) fail("nodes." + node.id + ".props.scope", node.id);
      scopes.add(key);
    }
  }
  for (const id of d.rootIds)
    if (!Object.hasOwn(d.sourceMap, id))
      fail("sourceMap." + id);
  ;
  if (!issues.length)
    issues.push(...validateRowGroupMetadata(d));
  if (!issues.length)
    issues.push(...validateDestinations(d));
  return issues;
}
function validateBookStyles(d) {
  const issues = [];
  const fail = (path) => issues.push({ code: "LAYOUT_FAILED", path, message: "Invalid page or text style" });
  const page = d.book?.page;
  if (!object4(d.book) || !keys2(d.book, ["contentSlot", "page"]) || d.book.contentSlot !== "body" || !object4(page) || !keys2(page, ["size", "orientation", "margin"]) || !isPaperSize(page.size) || !["portrait", "landscape"].includes(page.orientation) || !object4(page.margin))
    fail("book");
  else {
    if (!keys2(page.margin, ["top", "right", "bottom", "left"]))
      fail("book.page.margin");
    const values = {};
    for (const side of ["top", "right", "bottom", "left"]) {
      const v = page.margin[side];
      if (!object4(v) || !keys2(v, ["value", "unit"]) || !["pt", "mm"].includes(v.unit) || typeof v.value !== "number" || !Number.isFinite(v.value) || v.value < 0)
        fail("book.page.margin." + side);
      else
        values[side] = v.value * (v.unit === "mm" ? 72 / 25.4 : 1);
    }
    const [w, h] = paperSizePt({ size: page.size, orientation: page.orientation });
    if ((values.left ?? Infinity) + (values.right ?? Infinity) >= w || (values.top ?? Infinity) + (values.bottom ?? Infinity) >= h)
      fail("book.page.margin");
  }
  if (!object4(d.styles)) {
    fail("styles");
    return issues;
  }
  for (const [id, s] of Object.entries(d.styles)) {
    if (object4(s) && (s.color !== void 0 && (typeof s.color !== "string" || !/^[0-9a-f]{6}$/i.test(s.color)) || s.underline !== void 0 && typeof s.underline !== "boolean")) fail("styles." + id);
    if (d.schemaVersion === 2) {
      if (!object4(s) || !keys2(s, ["font", "fontSize", "lineHeightPt", "color", "underline"]) || !isFontSelection(s.font))
        issues.push({ code: "INVALID_FONT_SELECTION", path: "/styles/" + id.replaceAll("~", "~0").replaceAll("/", "~1") + "/font", message: "Invalid font selection" });
      if (!object4(s) || !object4(s.fontSize) || !keys2(s.fontSize, ["value", "unit"]) || s.fontSize.unit !== "pt" || !number(s.fontSize.value) || !number(s.lineHeightPt)) fail("styles." + id);
      continue;
    }
    if (!object4(s) || !keys2(s, ["fontFamilyKey", "fontWeight", "fontStyle", "fontSize", "lineHeightPt", "color", "underline"]) || s.fontFamilyKey !== "sarabun" || !["normal", "bold"].includes(s.fontWeight) || s.fontStyle !== void 0 && !["normal", "italic"].includes(s.fontStyle) || !object4(s.fontSize) || !keys2(s.fontSize, ["value", "unit"]) || s.fontSize.unit !== "pt" || !number(s.fontSize.value) || !number(s.lineHeightPt))
      fail("styles." + id);
  }
  return issues;
}
function validateSections(d, issues) {
  const fail = (path) => issues.push({ code: "LAYOUT_FAILED", path, message: "Invalid section membership or page" });
  if (!Array.isArray(d.sections) || !d.sections.length) {
    fail("sections");
    return;
  }
  const seen = /* @__PURE__ */ new Set(), roots = [], members = /* @__PURE__ */ new Map();
  for (const [i, s] of d.sections.entries()) {
    const p = `sections[${i}]`;
    if (!object4(s) || !keys2(s, [...["definitionId", "instanceKey", "sectionKey"], "endingArea", "bodySideBorders", "sectionId", "pageLayoutId", "page", "rootIds", ...["numbering"], ...["headerMode", "footerMode"], ...["header", "footer"], ...["role", "sourceKind"]]) || !name2(s.sectionId) || s.sectionId.includes("~") || seen.has(s.sectionId) || !name2(s.pageLayoutId) || s.pageLayoutId.includes("~") || !Array.isArray(s.rootIds) || !s.rootIds.every(name2)) {
      fail(p);
      continue;
    }
    if (!["body", "cover"].includes(s.role) || !["authored", "blank"].includes(s.sourceKind) || s.role === "cover" && (i !== 0 || s.sourceKind !== "authored") || s.sourceKind === "blank" && s.rootIds.length)
      fail(p);
    if (!validEndingArea(s, d)) fail(p + ".endingArea");
    if (Object.hasOwn(s, "bodySideBorders") && typeof s.bodySideBorders !== "boolean") fail(p + ".bodySideBorders");
    for (const k of ["headerMode", "footerMode"])
      if (!["all", "first", "continuation", "none"].includes(s[k]))
        fail(p + "." + k);
    issues.push(...validateNumbering(s, p).map((e) => ({ ...e, code: "LAYOUT_FAILED" })));
    for (const k of ["header", "footer"])
      if (Object.hasOwn(s, k))
        issues.push(...validatePageBand(s[k], d.styles, p + "." + k, true, void 0, s.sectionId, true).map((e) => ({ ...e, code: "LAYOUT_FAILED" })));
    if (!name2(s.definitionId) || !name2(s.instanceKey) || !name2(s.sectionKey) || s.sectionId !== "instance-" + s.instanceKey) fail(p + ".instanceKey");
    seen.add(s.sectionId);
    roots.push(...s.rootIds);
    issues.push(...validateBookStyles({ schemaVersion: d.schemaVersion, book: { contentSlot: "body", page: s.page }, styles: d.styles }).map((e) => ({ ...e, path: e.code === "INVALID_FONT_SELECTION" ? e.path : p + "." + e.path })));
    const pending = [...s.rootIds], visited = /* @__PURE__ */ new Set();
    while (pending.length) {
      const id = pending.pop();
      if (visited.has(id)) {
        fail(p + ".rootIds");
        continue;
      }
      visited.add(id);
      if (members.has(id)) {
        fail(p + ".rootIds");
        continue;
      }
      members.set(id, s.sectionId);
      const n = d.nodes[id];
      if (!object4(n))
        continue;
      if (n.type === "text-block" && Array.isArray(n.children)) {
        for (const c of n.children)
          if (object4(c))
            members.set(c.id, s.sectionId);
      }
      if (n.type === "table" && n.props?.tableOffsetRatio !== void 0 && (s.role !== "body" || s.sourceKind !== "authored" || d.sourceMap[id]?.areaId !== void 0))
        fail(p + ".rootIds");
      if (n.type === "columns" && Array.isArray(n.columns)) {
        if (s.role !== "body" || s.sourceKind !== "authored" || d.sourceMap[id]?.areaId !== void 0)
          fail(p + ".rootIds");
        for (const column of n.columns) {
          if (!object4(column) || !Array.isArray(column.childIds)) continue;
          for (const child of column.childIds) {
            if (!name2(child)) continue;
            if (d.sourceMap[child]?.areaId !== void 0) fail("sourceMap." + child);
            pending.push(child);
          }
        }
      }
      for (const key of ["rowIds", "cellIds", "childIds"])
        if (Array.isArray(n[key]))
          pending.push(...n[key]);
    }
  }
  if (JSON.stringify(roots) !== JSON.stringify(d.rootIds))
    fail("sections.rootIds");
  for (const [id, s] of Object.entries(d.sourceMap))
    if (!object4(s) || s.origin !== "authored" || members.get(id) !== s.sectionId)
      fail("sourceMap." + id);
  for (const id of members.keys())
    if (!Object.hasOwn(d.sourceMap, id))
      fail("sourceMap." + id);
}

// src/binding/numberDisplay.ts
var th = ["\u0E28\u0E39\u0E19\u0E22\u0E4C", "\u0E2B\u0E19\u0E36\u0E48\u0E07", "\u0E2A\u0E2D\u0E07", "\u0E2A\u0E32\u0E21", "\u0E2A\u0E35\u0E48", "\u0E2B\u0E49\u0E32", "\u0E2B\u0E01", "\u0E40\u0E08\u0E47\u0E14", "\u0E41\u0E1B\u0E14", "\u0E40\u0E01\u0E49\u0E32"];
var places = ["", "\u0E2A\u0E34\u0E1A", "\u0E23\u0E49\u0E2D\u0E22", "\u0E1E\u0E31\u0E19", "\u0E2B\u0E21\u0E37\u0E48\u0E19", "\u0E41\u0E2A\u0E19"];
function thaiInteger(digits) {
  if (digits === "0") return th[0];
  let out = "";
  for (let i = 0; i < digits.length; i++) {
    const digit = Number(digits[i]), power = digits.length - 1 - i, place = power % 6;
    if (digit) {
      if (place === 1) out += digit === 1 ? "\u0E2A\u0E34\u0E1A" : digit === 2 ? "\u0E22\u0E35\u0E48\u0E2A\u0E34\u0E1A" : th[digit] + "\u0E2A\u0E34\u0E1A";
      else if (place === 0 && digit === 1 && i > 0) out += "\u0E40\u0E2D\u0E47\u0E14";
      else out += th[digit] + places[place];
    }
    if (power && place === 0) out += "\u0E25\u0E49\u0E32\u0E19";
  }
  return out;
}
function displayNumber(value, mode) {
  if (!mode || mode === "digits") return String(value);
  const { whole, decimal } = numberParts(value);
  if (mode === "words-th")
    return (value < 0 ? "\u0E25\u0E1A" : "") + thaiInteger(whole) + (decimal ? "\u0E08\u0E38\u0E14" + [...decimal].map((d) => th[Number(d)]).join("") : "");
  return (value < 0 ? "MINUS " : "") + englishInteger(whole) + (decimal ? " POINT " + [...decimal].map(englishInteger).join(" ") : "");
}

// src/binding/bindInlines.ts
var resolveScalar = (value, scopes) => typeof value === "string" ? value : scopes[value.scope][value.key];
function bindInlines(children, scopes, prefix, itemIndex, origin, sourceMap, budget) {
  const out = [];
  for (const child of children) {
    const base = prefix + child.id + (itemIndex === void 0 ? "" : `~item-${itemIndex}`);
    const source = { ...origin, sourceId: child.id, ...itemIndex === void 0 ? {} : { itemIndex } };
    const add = (leaf) => {
      budget?.take();
      out.push(leaf);
      sourceMap[leaf.id] = { ...source };
    };
    if (child.type === "system-page-field") {
      add({ ...structuredClone(child), id: base });
      continue;
    }
    if (child.type === "line-break") {
      add({ id: base, type: "line-break" });
      continue;
    }
    if (child.type === "url" || child.type === "link" || child.type === "reference") {
      const command = Object.fromEntries(Object.entries(child).map(([key, value2]) => [key, key === "id" ? base : key === "type" ? value2 : resolveScalar(value2, scopes)]));
      add(command);
      continue;
    }
    const raw = child.type === "text" ? child.text : scopes[child.scope][child.key];
    let value = typeof raw === "number" ? displayNumber(raw, child.type === "field-ref" ? child.numberDisplay : void 0) : raw;
    if (typeof value === "string" && child.type === "field-ref" && child.dateDisplay) value = displayDate(value, child.dateDisplay);
    if (typeof value !== "string") {
      add({ id: base, ...structuredClone(value) });
      continue;
    }
    const parts = value.replace(/\r\n?/g, "\n").split("\n");
    let serial = 0;
    const expanded = child.type === "field-ref" || parts.length > 1;
    for (const [i, part] of parts.entries()) {
      if (i > 0) add({ id: base + `~part-${serial++}`, type: "line-break" });
      if (part) add({ id: base + (expanded ? `~part-${serial++}` : ""), type: "text", text: part, ...child.textStyleId ? { textStyleId: child.textStyleId } : {}, ...child.styleOverride ? { styleOverride: { ...child.styleOverride } } : {} });
    }
  }
  return out;
}

// src/binding/expansionSteps.ts
var SummaryItem = class {
  constructor(values) {
    this.values = values;
  }
  values;
};
function* each(scope, key, visit) {
  const iterator = yield { kind: "collection", scope, key };
  let index = 0;
  for (; ; ) {
    const next = yield { kind: "next", iterator };
    if (next.done) break;
    yield* visit(next.value, index++);
  }
  return index;
}
function* expandRowsSteps(format, global, local, contentIndex, formatKey, nodes, sourceMap, options = {}) {
  if (options.origin?.origin !== "authored") throw Error("Missing authored Section origin");
  const prefix = options.prefix ?? `section-${options.origin.sectionId}~`, origin = { ...options.origin, ...options.areaOrigin };
  const { repeats, cellRepeats, groupStarts } = options.access?.format(format) ?? { repeats: new Map(format.repeats.map((r) => [r.rowTemplateId, r])), cellRepeats: new Map((format.cellRepeats ?? []).map((r) => [r.cellId, r])), groupStarts: new Map((format.rowGroups ?? []).map((g) => [g.rowTemplateIds[0], g])) };
  function* clone(sourceId, itemIndex, item = {}, repeatId, group) {
    options.budget?.take();
    const source = format.fragment.nodes[sourceId];
    const rawScopes = { ...options.scopes, global, local, item, ...group ? { group: group.data } : {} }, scopes = yield { kind: "scalars", source, scopes: rawScopes, derived: item instanceof SummaryItem };
    if (item instanceof SummaryItem) scopes.item = item.values;
    const instancePrefix = prefix + (group ? `group-${group.groupId}~index-${group.groupIndex}~` : "") + (repeatId === void 0 ? "" : `repeat-${repeatId}~`), instanceOrigin = { ...origin, ...repeatId === void 0 ? {} : { repeatId }, ...group ? { groupId: group.groupId, groupIndex: group.groupIndex } : {} };
    const id = instancePrefix + sourceId + (itemIndex === void 0 ? "" : `~item-${itemIndex}`);
    sourceMap[id] = { ...instanceOrigin, sourceId, ...itemIndex === void 0 ? {} : { itemIndex } };
    if (source.type === "text-block") nodes[id] = { ...structuredClone(source), id, props: { ...structuredClone(source.props), ...source.props.anchorId === void 0 ? {} : { anchorId: resolveScalar(source.props.anchorId, scopes) } }, children: bindInlines(source.children, scopes, instancePrefix, itemIndex, instanceOrigin, sourceMap, options.budget) };
    else if (source.type === "page-break" || source.type === "table-of-contents" || source.type === "line") nodes[id] = { ...structuredClone(source), id };
    else if (source.type === "image") nodes[id] = { id, type: "image", props: { width: structuredClone(source.props.width), height: structuredClone(source.props.height), ...source.props.align === void 0 ? {} : { align: source.props.align }, resourceId: scopes[source.props.source.scope][source.props.source.key] } };
    else if (source.type === "columns") {
      const columns = structuredClone(source.columns);
      for (const column of columns) {
        for (const [i, child] of column.childIds.entries()) column.childIds[i] = yield* clone(child);
      }
      nodes[id] = { type: "columns", id, props: structuredClone(source.props), columns };
    } else if (source.type === "table") {
      const rowIds = [], groups = [];
      for (let ri = 0; ri < source.rowIds.length; ri++) {
        const rid = source.rowIds[ri], declaration = groupStarts.get(rid), repeat = repeats.get(rid);
        if (declaration) {
          yield* each(rawScopes[declaration.source.scope], declaration.source.key, function* (data, groupIndex) {
            const context = { groupId: declaration.id, groupIndex, data, labelCellTemplateId: declaration.groupLabel?.cellTemplateId }, prefixRowIds = [];
            for (const row of declaration.rowTemplateIds.slice(0, declaration.summary ? -3 : -2)) prefixRowIds.push(yield* clone(row, void 0, {}, void 0, context));
            const sums = declaration.summary?.sumFields.map((key) => ({ key, sum: new NumericSum() }));
            const memberIds = [];
            const memberCount = yield* each(data, declaration.memberRepeat.source.key, function* (value, i) {
              if (sums) for (const { key, sum } of sums) sum.add(yield { kind: "number", scope: value, key });
              memberIds.push(yield* clone(declaration.memberRepeat.rowTemplateId, i, value, void 0, context));
            });
            if (!memberCount) memberIds.push(yield* clone(declaration.memberRepeat.emptyRowTemplateId, void 0, {}, void 0, context));
            let groupLabel;
            if (declaration.groupLabel) {
              const first = nodes[memberIds[0]], sourceCellId = memberCount ? declaration.groupLabel.cellTemplateId : declaration.groupLabel.emptyCellTemplateId;
              let cellId;
              if (memberCount) {
                cellId = yield* clone(sourceCellId, void 0, {}, void 0, context);
                const row = format.fragment.nodes[declaration.memberRepeat.rowTemplateId];
                first.cellIds.splice(row.cellIds.indexOf(sourceCellId), 0, cellId);
              } else cellId = first.cellIds.find((id2) => sourceMap[id2].sourceId === sourceCellId);
              nodes[cellId].props.rowSpan = Math.max(1, memberCount);
              groupLabel = { cellId, sourceCellId, memberCount };
            }
            const expanded = [...prefixRowIds, ...memberIds];
            for (const row of expanded) rowIds.push(row);
            groups.push({ groupId: declaration.id, groupIndex, rowIds: expanded, prefixRowIds, firstMemberRowId: memberIds[0], empty: memberCount === 0, keepStart: declaration.pagination?.keepStart ?? !!declaration.groupLabel, ...groupLabel ? { groupLabel } : {} });
            if (declaration.summary && sums) {
              const values = Object.fromEntries(sums.map(({ key, sum }) => [key, sum.value()]));
              if (!Object.values(values).every(validNumber)) throw new ExpansionLimitError("Group sum exceeds numeric range");
              const summaryRowId = yield* clone(declaration.summary.rowTemplateId, groupIndex, new SummaryItem(values));
              groups.at(-1).summaryRowId = summaryRowId;
              rowIds.push(summaryRowId);
            }
          });
          ri += declaration.rowTemplateIds.length - 1;
        } else if (!repeat) rowIds.push(yield* clone(rid));
        else yield* each(rawScopes[repeat.source.scope], repeat.source.key, function* (value, i) {
          rowIds.push(yield* clone(rid, i, value));
        });
      }
      nodes[id] = { ...structuredClone(source), id, rowIds, ...groups.length ? { rowGroups: groups } : {} };
    } else if (source.type === "table-row") {
      const cellIds = [];
      for (const cid of source.cellIds.filter((cid2) => !(itemIndex !== void 0 && cid2 === group?.labelCellTemplateId))) cellIds.push(yield* clone(cid, itemIndex, item, repeatId, group));
      nodes[id] = { ...structuredClone(source), id, cellIds };
    } else if (source.type === "area") throw Error("Area must expand as a child sequence");
    else {
      const repeat = cellRepeats.get(sourceId), childIds = [];
      for (let c = 0; c < source.childIds.length; c++) {
        const cid = source.childIds[c];
        if (!repeat || cid !== repeat.childTemplateIds[0]) childIds.push(...yield* children(cid, itemIndex, item, repeatId, group));
        else {
          yield* each(rawScopes[repeat.source.scope], repeat.source.key, function* (value, i) {
            for (const child of repeat.childTemplateIds) childIds.push(yield* clone(child, i, value, repeat.id));
          });
          c += repeat.childTemplateIds.length - 1;
        }
      }
      nodes[id] = { ...structuredClone(source), id, childIds };
    }
    return id;
  }
  function* children(id, itemIndex, item = {}, repeatId, group, rootOffset) {
    const n = format.fragment.nodes[id];
    if (n.type !== "area") return [yield* clone(id, itemIndex, item, repeatId, group)];
    if (!options.areaIndex) throw Error("Missing area index");
    return yield* expandAreaSteps({ access: options.access, formatInstances: options.formatInstances, rootOffset, budget: options.budget, index: options.areaIndex, areaId: n.props.areaId, global, local, scopes: options.scopes, contentIndex, formatKey, nodes, sourceMap, prefix, origin: options.origin });
  }
  const result = [];
  for (const id of format.fragment.rootIds) result.push(...yield* children(id, void 0, {}, void 0, void 0, options.rootOffset === void 0 ? void 0 : options.rootOffset + result.length));
  return result;
}
function* expandAreaSteps(c) {
  const a = c.index.byId.get(c.areaId), scope = a.scope === "global" ? c.global : c.scopes.section, iterator = yield { kind: "area", scope, key: a.key }, result = [];
  for (; ; ) {
    const next = yield { kind: "next", iterator };
    if (next.done) break;
    const e = next.value, f = a.formatsByKey.get(e.format);
    const roots = yield* expandRowsSteps(f.format, c.global, e.data, c.contentIndex, c.formatKey, c.nodes, c.sourceMap, { access: c.access, budget: c.budget, origin: c.origin, scopes: c.scopes, prefix: `${c.prefix ?? `content-${c.contentIndex}~`}area-${c.areaId}~entry-${e.originalIndex}~format-${f.id}~`, areaOrigin: { areaId: c.areaId, areaEntryIndex: e.originalIndex, areaFormatId: f.id } });
    if (f.format.sizing) c.formatInstances?.push({ sectionId: c.origin.sectionId, areaId: c.areaId, areaEntryIndex: e.originalIndex, areaFormatId: f.id, format: e.format, sizing: structuredClone(f.format.sizing), rootIds: roots, ...c.rootOffset === void 0 ? {} : { rootStartIndex: c.rootOffset + result.length } });
    result.push(...roots);
  }
  return result;
}
function driveMemory(steps) {
  let step = steps.next();
  while (!step.done) {
    const e = step.value;
    const answer = e.kind === "number" ? e.scope[e.key] : e.kind === "scalars" ? e.scopes : e.kind === "next" ? e.iterator.next() : e.kind === "area" ? e.scope[e.key].entries[Symbol.iterator]() : e.scope[e.key][Symbol.iterator]();
    step = steps.next(answer);
  }
  return step.value;
}

// src/composition/composePageBand.ts
function* composePageBandSteps(b, data, scope, scopes, sectionId = scope, budget, access) {
  const prefix = `${sectionId === scope ? "" : "section-" + sectionId + "~"}band-${scope}~`, out = { rootIds: [], nodes: /* @__PURE__ */ Object.create(null), sourceMap: /* @__PURE__ */ Object.create(null), baseTextStyleId: b.baseTextStyleId, ...b.placement ? { placement: structuredClone(b.placement) } : {}, ...b.sizing ? { sizing: structuredClone(b.sizing) } : {}, ...b.gap ? { gap: structuredClone(b.gap) } : {} };
  yield* expandRowsSteps({ fragment: flatBandFragment(b), inputSchema: b.inputSchema, repeats: [] }, scopes?.global ?? data, {}, void 0, void 0, out.nodes, out.sourceMap, { access, budget, prefix, scopes, origin: { origin: "authored", sectionId } });
  for (const n of Object.values(b.fragment.nodes)) if (n.type === "columns") {
    budget?.take();
    const id = prefix + n.id;
    out.nodes[id] = { ...structuredClone(n), id, columns: n.columns.map((c) => ({ ...c, childIds: c.childIds.map((x) => prefix + x) })) };
    out.sourceMap[id] = { origin: "authored", sectionId, sourceId: n.id };
  }
  out.rootIds = b.fragment.rootIds.map((id) => prefix + id);
  if (b.firstNodeIds) out.firstNodeIds = b.firstNodeIds.map((id) => prefix + id);
  if (b.lastNodeIds) out.lastNodeIds = b.lastNodeIds.map((id) => prefix + id);
  if (b.finalImageIds) out.finalImageIds = b.finalImageIds.map((id) => prefix + id);
  if (b.firstPageOnly) out.firstPageOnly = b.firstPageOnly.map((id) => prefix + id);
  return out;
}

// src/composition/composeSections.ts
function* composeSectionsSteps(t, p, d, budget = new ExpansionBudget(), access) {
  const areaIndex = access?.areaIndex ?? buildAreaIndex(t);
  d.sections = [];
  const formatInstances = [];
  const uses = p.sections.map((value) => ({ s: t.sections.find((s) => s.id === value.id), value }));
  for (const { s, value } of uses) {
    const data = value.data, scopes = { section: data };
    const use = value;
    const sectionId = instanceSectionId(use.instanceKey), prefix = `section-${sectionId}~`, pageLayoutId = s.pageLayoutId ?? t.book.defaultPageLayoutId;
    const rootIds = s.source.kind === "blank" ? [] : yield* expandRowsSteps({ ...s.source, inputSchema: { type: "object", fields: {} } }, p.data, {}, void 0, void 0, d.nodes, d.sourceMap, { access, budget, areaIndex, scopes, prefix, rootOffset: 0, formatInstances, origin: { origin: "authored", sectionId } });
    d.sections.push({ ...{ numbering: normalizeNumbering(s) }, ...{ headerMode: s.headerMode ?? "all", footerMode: s.footerMode ?? "all" }, ...{ role: s.role ?? "body", sourceKind: s.source.kind }, ...s.bodySideBorders ? { bodySideBorders: true } : {}, definitionId: s.id, instanceKey: use.instanceKey, sectionKey: use.sectionKey, sectionId, pageLayoutId, page: structuredClone(t.pageLayouts[pageLayoutId].page), rootIds });
    const last = s.source.kind === "authored" ? s.source.fragment.nodes[s.source.fragment.rootIds.at(-1)] : void 0;
    if (last?.type === "area" && (last.props.verticalAlign === "bottom" || last.props.minPreviousRows || last.props.minPreviousItems)) {
      const ids = rootIds.filter((id) => d.sourceMap[id]?.areaId === last.props.areaId);
      const rootStartIndex = rootIds.length - ids.length;
      const minimum = last.props.minPreviousItems ? rowsForItems(d, rootIds[rootStartIndex - 1], last.props.minPreviousItems) : last.props.minPreviousRows;
      if (last.props.verticalAlign === "bottom" || minimum)
        d.sections.at(-1).endingArea = {
          areaId: last.props.areaId,
          verticalAlign: last.props.verticalAlign ?? "top",
          ...minimum ? { minPreviousRows: minimum } : {},
          rootIds: ids,
          rootStartIndex
        };
    }
    {
      const def = s;
      for (const k of ["header", "footer"])
        if (def[k])
          d.sections[d.sections.length - 1][k] = yield* composePageBandSteps(def[k], value[k], k, { global: p.data, section: data, [k]: value[k] }, sectionId, budget, access);
    }
    {
      const nodes = [...Object.values(d.nodes).filter((n) => d.sourceMap[n.id]?.sectionId === sectionId), ...Object.values(d.sections.at(-1)?.header?.nodes ?? {}), ...Object.values(d.sections.at(-1)?.footer?.nodes ?? {})];
      const anchor = (owner, local) => JSON.stringify([owner, local]);
      for (const n of nodes) if (n.type === "text-block") {
        if (n.props.anchorId !== void 0) n.props.anchorId = anchor(sectionId, n.props.anchorId);
        for (const c of n.children) if (c.type === "reference") {
          const ref = c;
          ref.target = anchor(ref.targetInstanceKey ? instanceSectionId(ref.targetInstanceKey) : sectionId, ref.target);
          delete ref.targetInstanceKey;
        }
      }
    }
    d.rootIds.push(...rootIds);
  }
  if (formatInstances.length) d.formatInstances = formatInstances;
}
function composeSections(t, p, d) {
  driveMemory(composeSectionsSteps(t, p, d));
}

// src/composition/validatePreparedInput.ts
function validatePreparedInput(template, input) {
  const checked = checkPreparedInput(template, input);
  return checked.ok ? { ok: true, value: structuredClone(checked.value), warnings: structuredClone(checked.warnings) } : checked;
}
function checkPreparedInput(template, input) {
  if (template.definition.nodeModelVersion !== 20) return { ok: false, issues: [{ code: "INVALID_DATA", path: "nodeModelVersion", message: "Only model20 documents are supported" }], warnings: [] };
  return validatePreparedAssembly(template, input);
}

// src/composition/composeDocument.ts
function composeDocument(template, input) {
  const checked = validatePreparedInput(template, input);
  if (!checked.ok) return checked;
  const p = checked.value, t = template.definition;
  const document = { schemaVersion: t.schemaVersion, nodeModelVersion: t.nodeModelVersion, template: { templateId: t.templateId, docKey: t.docKey, version: t.version }, book: { contentSlot: "body", page: structuredClone(t.pageLayouts[t.book.defaultPageLayoutId].page) }, styles: structuredClone(t.styles), rootIds: [], nodes: /* @__PURE__ */ Object.create(null), sourceMap: /* @__PURE__ */ Object.create(null) };
  try {
    composeSections(t, p, document);
    if (!document.rootIds.some((id) => document.nodes[id]?.type !== "page-break") && !document.sections?.some((s) => s.role === "cover" || s.sourceKind === "blank")) return { ok: false, issues: [{ code: "EMPTY_CONTENT", path: "content", message: "No layout roots after composition" }], warnings: checked.warnings };
  } catch (error) {
    if (error instanceof ExpansionLimitError) return { ok: false, issues: [{ code: "EXPANSION_LIMIT", path: "document", message: error.message }], warnings: checked.warnings };
    throw error;
  }
  const issues = validateResolvedDocument(document);
  return issues.length ? { ok: false, issues: issues.map((i) => ({ ...i, code: "INVALID_DATA" })), warnings: checked.warnings } : { ok: true, value: document, warnings: checked.warnings };
}

// src/browser/composePreview.ts
var stamps = /* @__PURE__ */ new WeakMap();
var compositionStamp = (doc) => stamps.get(doc);
var slot = (section, key) => JSON.stringify([section, key]);
var simple = (value) => text(value) && value.trim().length > 0 && !/[\r\n]/.test(value);
function dependencies({ definition: t }, input, d) {
  if (!d.sections || d.sections.length !== input.sections.length || d.formatInstances?.length) return;
  const sections = new Map(t.sections.map((s) => [s.id, s]));
  const owners2 = new Map(d.sections.map((s, i) => [s.sectionId, i]));
  const slots = /* @__PURE__ */ new Map();
  let candidate = false;
  for (const data of [input.data, ...input.sections.map((s) => s.data)]) {
    for (const value of Object.values(data)) {
      if (typeof value === "object") return;
      if (simple(value)) candidate = true;
    }
  }
  if (!candidate) return;
  for (const use of input.sections) {
    const s = sections.get(use.id);
    if (!s || s.header || s.footer || s.source.kind !== "authored" || s.source.repeats.length || s.source.rowGroups?.length || s.source.cellRepeats?.length) return;
  }
  for (const id in d.nodes) {
    const node = d.nodes[id];
    if (node.type === "table" || node.type === "table-row" || node.type === "table-cell" || node.type === "line" || node.type === "page-break" || node.type === "columns") continue;
    if (node.type !== "text-block") return;
    const entry = d.sourceMap[id];
    if (entry?.origin !== "authored" || entry.areaId !== void 0 || entry.itemIndex !== void 0) return;
    const i = owners2.get(entry.sectionId);
    if (i === void 0) return;
    const use = input.sections[i], section = sections.get(use.id);
    if (section.source.kind !== "authored") return;
    const source = section.source.fragment.nodes[entry.sourceId];
    if (source?.type !== "text-block" || source.props.anchorId !== void 0 || source.props.toc !== void 0) return;
    for (const field of source.children) {
      if (field.type === "text" || field.type === "line-break") continue;
      if (field.type !== "field-ref" || source.children.length !== 1 || field.numberDisplay || field.dateDisplay || field.scope !== "global" && field.scope !== "section") return;
      const global = field.scope === "global";
      const schema = (global ? t.globalSchema : section.inputSchema).fields[field.key];
      const value = (global ? input.data : use.data)[field.key], leaf = node.children[0];
      if (schema?.type !== "string" || schema.computed || !simple(value) || node.children.length !== 1 || leaf?.type !== "text" || leaf.text !== value || d.sourceMap[leaf.id]?.sourceId !== field.id) return;
      const key = slot(global ? -1 : i, field.key);
      let ids = slots.get(key);
      if (!ids) slots.set(key, ids = []);
      ids.push(id);
    }
  }
  return slots.size ? slots : void 0;
}
function replaceText(base, input) {
  const old = base.input;
  if (input.sections.length !== old.sections.length) return;
  let change;
  function compare(a, b, index) {
    if (Object.keys(a).length !== Object.keys(b).length) return false;
    for (const key of Object.keys(a)) {
      if (!own(b, key)) return false;
      const value = b[key];
      if (Object.is(value, a[key])) continue;
      const ids = base.slots.get(slot(index, key));
      if (change || !ids || !simple(value)) return false;
      change = { ids, value };
    }
    return true;
  }
  if (!compare(old.data, input.data, -1)) return;
  for (const [i, use] of input.sections.entries()) {
    const prior2 = old.sections[i];
    if (use.id !== prior2.id || use.sectionKey !== prior2.sectionKey || use.instanceKey !== prior2.instanceKey || use.header || use.footer || !compare(prior2.data, use.data, i)) return;
  }
  if (!change) return base.document;
  const nodes = Object.assign(/* @__PURE__ */ Object.create(null), base.document.nodes);
  for (const id of change.ids) {
    const block = nodes[id];
    if (block?.type !== "text-block" || block.children[0]?.type !== "text") return;
    const leaf = Object.freeze({ ...block.children[0], text: change.value });
    const children = [leaf];
    Object.freeze(children);
    nodes[id] = Object.freeze({ ...block, children });
  }
  Object.freeze(nodes);
  const document = Object.freeze({ ...base.document, nodes });
  const prior = stamps.get(base.document);
  stamps.set(document, { fields: prior.fields, token: {}, parent: prior.token, ...change.ids.length === 1 ? { changed: change.ids[0] } : {} });
  return document;
}
function createBrowserComposer() {
  let base;
  return (template, input, reusable = true) => {
    if (reusable && base && base.template.definition === template.definition && base.template.fingerprint === template.fingerprint) {
      const checked = validatePreparedInput(template, input);
      if (!checked.ok) return checked;
      const document = replaceText(base, checked.value);
      if (document) {
        base = { ...base, document, input: checked.value };
        return { ok: true, value: document, warnings: checked.warnings };
      }
    }
    base = void 0;
    const result = composeDocument(template, input);
    if (!reusable || !result.ok) return result;
    const slots = dependencies(template, input, result.value);
    if (slots) {
      freeze(template.definition);
      const fields = /* @__PURE__ */ new Set();
      for (const ids of slots.values()) if (ids.length === 1) fields.add(ids[0]);
      stamps.set(result.value, { token: {}, fields });
      base = { template: { ...template }, input: structuredClone(input), document: freeze(result.value), slots };
    }
    return result;
  };
}

// src/runtime/scriptSpans.ts
function scriptSpans(text2) {
  const whole = [{ text: text2, start: 0, end: text2.length }];
  if (!text2.isWellFormed() || /\p{Bidi_Control}/u.test(text2) || [...text2].some((ch) => !/[\p{Script_Extensions=Thai}\p{Script_Extensions=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(ch))) return whole;
  const spans = [];
  let start = 0, script;
  for (const g of new Intl.Segmenter("und", { granularity: "grapheme" }).segment(text2)) {
    const strong = [...g.segment].find((ch) => /[\p{Script=Thai}\p{Script=Latin}]/u.test(ch));
    const next = strong ? /\p{Script=Thai}/u.test(strong) ? "Thai" : "Latin" : void 0;
    if (next && script && next !== script) {
      spans.push({ text: text2.slice(start, g.index), start, end: g.index });
      start = g.index;
    }
    if (next) script = next;
  }
  spans.push({ text: text2.slice(start), start, end: text2.length });
  return spans;
}

// src/runtime/decodeShape.ts
function utf8Length(text2) {
  let length = 0;
  for (const ch of text2) {
    const n = ch.codePointAt(0);
    length += n < 128 ? 1 : n < 2048 ? 2 : n < 65536 ? 3 : 4;
  }
  return length;
}
function byteOffsets(text2) {
  if (!text2.isWellFormed()) throw Error("Malformed Unicode");
  const map = /* @__PURE__ */ new Map();
  let b = 0, u = 0;
  for (const ch of text2) {
    map.set(b, u);
    b += utf8Length(ch);
    u += ch.length;
  }
  map.set(b, u);
  return map;
}
function decodeShape(raw, text2, sizePt) {
  const offsets = byteOffsets(text2);
  const utf8Bytes = utf8Length(text2);
  if (!raw || raw.shaperRevision !== "rustybuzz-0.20.1" || !Number.isFinite(raw.unitsPerEm) || raw.unitsPerEm <= 0 || !Number.isFinite(raw.ascent) || !Number.isFinite(raw.descent) || !Array.isArray(raw.glyphs) || !raw.glyphs.length) throw Error("Invalid shape result");
  const scale = sizePt / raw.unitsPerEm;
  const starts = [...new Set(raw.glyphs.map((g) => g.cluster))].sort((a, b) => a - b);
  if (starts[0] !== 0 || starts.some((n) => !offsets.has(n) || n === utf8Bytes)) throw Error("Invalid shape cluster");
  const ends = new Map(starts.map((start, index) => [start, offsets.get(starts[index + 1] ?? utf8Bytes)]));
  let cursor = 0, left = 0, right = 0, top = raw.ascent * scale, bottom = -raw.descent * scale;
  const glyphs = raw.glyphs.map((g) => {
    if (!Number.isInteger(g.glyphId) || g.glyphId <= 0 || g.glyphId > 65535 || ![g.xAdvance, g.yAdvance, g.xOffset, g.yOffset].every(Number.isFinite) || g.yAdvance !== 0 || g.xAdvance < 0) throw Error("Unsupported glyph metrics");
    if (g.ink !== null) {
      if (!g.ink || ![g.ink.xMin, g.ink.xMax, g.ink.yMin, g.ink.yMax].every(Number.isFinite)) throw Error("Missing glyph ink");
      left = Math.min(left, cursor + (g.xOffset + g.ink.xMin) * scale);
      right = Math.max(right, cursor + (g.xOffset + g.ink.xMax) * scale);
      top = Math.max(top, (g.yOffset + g.ink.yMax) * scale);
      bottom = Math.max(bottom, -(g.yOffset + g.ink.yMin) * scale);
    }
    cursor += g.xAdvance * scale;
    return { glyphId: g.glyphId, advancePt: g.xAdvance * scale, offsetXPt: g.xOffset * scale, offsetYPt: g.yOffset * scale, clusterStartOffset: offsets.get(g.cluster), clusterEndOffset: ends.get(g.cluster) };
  });
  return { glyphs, ascentPt: top, descentPt: bottom, inkLeftPt: left, inkRightPt: right, glyphInkBoundsPt: raw.glyphs.map((g) => g.ink ? { left: (g.xOffset + g.ink.xMin) * scale, right: (g.xOffset + g.ink.xMax) * scale } : null) };
}

// src/layout/browserLayoutCache.ts
function pack(lines) {
  return JSON.stringify(lines.map((line) => line.run ? { ...line, run: {
    ...line.run,
    glyphs: line.run.glyphs.map((g) => [g.glyphId, g.advancePt, g.offsetXPt, g.offsetYPt, g.clusterStartOffset, g.clusterEndOffset])
  } } : line));
}
function unpack(value) {
  const lines = JSON.parse(value);
  for (const line of lines) {
    if (!line.run) continue;
    const glyphs = line.run.glyphs;
    for (let i = 0; i < glyphs.length; i++) {
      const g = glyphs[i];
      glyphs[i] = { glyphId: g[0], advancePt: g[1], offsetXPt: g[2], offsetYPt: g[3], clusterStartOffset: g[4], clusterEndOffset: g[5] };
    }
  }
  return lines;
}
var maxGroups = 8192;
var maxBytes = 32 * 1024 * 1024;
var BrowserLayoutCache = class {
  constructor(reusePages = false) {
    this.reusePages = reusePages;
  }
  reusePages;
  lastTableEdit;
  lines = /* @__PURE__ */ new Map();
  scan;
  bytes = 0;
  textWidths = /* @__PURE__ */ new Map();
  widthBytes = 0;
  plans = /* @__PURE__ */ new Map();
  planBytes = /* @__PURE__ */ new Map();
  totalPlanBytes = 0;
  stats = { measuredBlocks: 0, reusedBlocks: 0, replayedCuts: 0 };
  textWidth(font, size, text2) {
    if (text2.length > 1024) return;
    const key = JSON.stringify([font, size, text2]);
    const width = this.textWidths.get(key);
    if (width !== void 0) {
      this.textWidths.delete(key);
      this.textWidths.set(key, width);
    }
    return width;
  }
  rememberTextWidth(font, size, text2, width) {
    if (text2.length > 1024) return;
    const key = JSON.stringify([font, size, text2]);
    if (this.textWidths.delete(key)) this.widthBytes -= 2 * key.length + 64;
    while (this.widthBytes + 2 * key.length + 64 > 2 * 1024 * 1024 || this.textWidths.size >= 8192) {
      const oldest = this.textWidths.keys().next().value;
      this.widthBytes -= 2 * oldest.length + 64;
      this.textWidths.delete(oldest);
    }
    this.textWidths.set(key, width);
    this.widthBytes += 2 * key.length + 64;
  }
  // Do not let new misses at the start of a scan evict the entire unread
  // tail. After a completed scan under pressure, release untouched groups.
  // Aborted and superseded previews must not prune a newer scan's cache.
  beginScan() {
    const scan = this.scan = { blocked: false };
    return (completed) => {
      if (this.scan !== scan) return;
      this.scan = void 0;
      if (completed && scan.blocked) {
        for (const [id, group] of this.lines) {
          if (group.scan === scan) break;
          this.lines.delete(id);
          this.bytes -= group.cost;
        }
      }
    };
  }
  touch(id, group) {
    group.scan = this.scan;
    this.lines.delete(id);
    this.lines.set(id, group);
  }
  async measure(node, style, width, fontId, compute, groupId = node.id) {
    const key = JSON.stringify([node.id, node.children.map((c) => c.type === "text" ? c.text : null), style, width, fontId]);
    const scan = this.scan, prior = this.lines.get(groupId);
    const cached = prior?.values.get(key);
    if (prior && cached !== void 0) {
      this.touch(groupId, prior);
      this.stats.reusedBlocks++;
      return unpack(cached);
    }
    this.stats.measuredBlocks++;
    const result = await compute();
    if (this.scan !== scan) return result;
    let group = this.lines.get(groupId);
    if (group?.values.has(key)) return result;
    const serialized = pack(result), cost = 2 * (key.length + serialized.length) + 128, overhead = 2 * groupId.length + 256;
    if (cost + overhead > maxBytes) return result;
    while (this.bytes + cost + (group ? 0 : overhead) > maxBytes || !group && this.lines.size >= maxGroups) {
      const [id, oldest] = this.lines.entries().next().value;
      if (scan && oldest.scan !== scan) {
        scan.blocked = true;
        return result;
      }
      this.lines.delete(id);
      this.bytes -= oldest.cost;
      if (group === oldest) group = void 0;
    }
    if (!group) {
      group = { values: /* @__PURE__ */ new Map(), cost: overhead, scan };
      this.bytes += overhead;
    }
    group.values.set(key, serialized);
    group.cost += cost;
    this.bytes += cost;
    this.touch(groupId, group);
    return result;
  }
  previous(tableId) {
    return this.plans.get(tableId);
  }
  save(tableId, rows, cuts) {
    const cost = 256 + rows.reduce((n, row) => n + 64 + row.length * 2, 0) + cuts.reduce((n, cut) => n + 208 + cut.shifts.length * 96, 0);
    const limit = 4 * 1024 * 1024;
    if (cost > limit) return false;
    const evict = (id) => {
      this.totalPlanBytes -= this.planBytes.get(id) ?? 0;
      this.planBytes.delete(id);
      this.plans.delete(id);
    };
    evict(tableId);
    while (this.plans.size && this.totalPlanBytes + cost > limit) evict(this.plans.keys().next().value);
    this.plans.set(tableId, { rows, cuts });
    this.planBytes.set(tableId, cost);
    this.totalPlanBytes += cost;
    return true;
  }
};

// src/browser/tablePreview.ts
var latest = /* @__PURE__ */ new WeakMap();
function firstTable(doc) {
  const section = doc.sections?.[0];
  if (doc.sections?.length !== 1 || !section || section.role !== "body" || section.header || section.footer || section.endingArea || doc.formatInstances?.length) return;
  const table = doc.nodes[section.rootIds[0]];
  if (table?.type !== "table" || table.props.headerRowCount || table.rowGroups?.length || !table.rowIds.length || table.rowIds.length * table.columns.length > 24e3) return;
  if (section.rootIds.slice(1).some((id) => doc.nodes[id]?.type !== "text-block")) return;
  return table;
}
function locate(draw, targets) {
  for (const [page, p] of draw.pages.entries()) {
    for (let i = 0; i < p.commands.length; i++) {
      targets.get(p.commands[i].nodeId)?.runs.push([page, i]);
    }
  }
}
function repaint(old, target, changed, closed) {
  const prior = old.cells[target.index];
  if (changed.lines.length !== prior.lines.length || target.runs.length !== prior.lines.length) return;
  const pages = old.draw.pages.slice();
  for (const [i, { line: item }] of changed.lines.entries()) {
    const original = prior.lines[i].line;
    if (item.kind !== "text-line" || original.kind !== "text-line" || item.heightPt !== original.heightPt || !item.line.run || item.line.runs || !original.line.run || original.line.runs) return;
    const [page, index] = target.runs[i], before = old.draw.pages[page];
    const command = before.commands[index];
    if (command.nodeId !== item.nodeId) return;
    if (pages[page] === before) pages[page] = { ...before, commands: before.commands.slice() };
    const run = item.line.run;
    const replacement = { ...run, id: command.id, bounds: { ...run.bounds, xPt: target.x + run.bounds.xPt, yPt: command.bounds.yPt } };
    pages[page].commands[index] = replacement;
  }
  const last = target.runs.at(-1)?.[0];
  if (last === void 0) return;
  if (closed && last + 1 < pages.length) closed({ pages: pages.slice(0, last + 1) });
  return { ...old.draw, pages };
}
async function tablePreview(doc, base, runtime, cache, closed) {
  const stamp = compositionStamp(doc), old = latest.get(cache);
  latest.delete(cache);
  if (!stamp?.fields.size) return;
  const table = firstTable(doc);
  if (!table) return;
  const pass = { table, reused: 0 };
  let targets = /* @__PURE__ */ new Map();
  let patched;
  const id = stamp.changed;
  const target = id && old?.targets.get(id);
  if (old && old.token === stamp.parent && old.table === table && base === old.base && target && id) {
    const cell = old.cells[target.index];
    const measured = await measureCellContent(doc, [id], cell.contentWidth, runtime, table.rowIds[cell.row]);
    let y = cell.padding.top;
    const lines = measured.map((line) => {
      const offset = y;
      y += line.heightPt;
      return { line, offset, drawn: false };
    });
    const changed = { ...cell, lines };
    patched = repaint(old, target, changed, closed);
    old.cells[target.index] = changed;
    pass.cells = old.cells;
    if (patched) {
      targets = old.targets;
      pass.reused = patched.pages.length - new Set(target.runs.map(([p]) => p)).size;
    } else {
      for (const [key, loc] of old.targets) targets.set(key, { ...loc, runs: [] });
      if (old.plan && old.plan === cache.previous(table.id)) pass.previous = { draw: old.draw, row: cell.row };
    }
  } else {
    pass.capture = (cells, xs, left) => {
      let total = 0;
      for (const [index, c] of cells.entries()) {
        const cell = doc.nodes[c.id];
        if (cell?.type !== "table-cell" || cell.childIds.length !== 1 || c.rowSpan !== 1 || c.colSpan !== 1 || c.label) return;
        const block = doc.nodes[cell.childIds[0]];
        if (block?.type !== "text-block" || block.props.keepTogether) return;
        total += c.lines.length;
        if (total > 48e3) return;
        if (stamp.fields.has(block.id)) targets.set(block.id, { index, x: left + xs[c.column] + c.padding.left, runs: [] });
      }
      if (targets.size) pass.cells = cells;
    };
  }
  return { pass, patched, commit(draw) {
    if (!pass.cells || draw.anchors || draw.omittedNodeIds || draw.pageTexts || draw.pageFieldSlots || draw.contentsSlots || draw.warnings || draw.pages.some((p) => p.annotations || p.images)) return;
    if (!patched) locate(draw, targets);
    cache.lastTableEdit = { reused: pass.reused, pages: draw.pages.length, patched: !!patched, measured: pass.capture ? pass.cells.length : 1 };
    latest.set(cache, { token: stamp.token, base, table, cells: pass.cells, targets, draw, plan: patched ? old?.plan : pass.recorded ? cache.previous(table.id) : void 0 });
  } };
}

// src/browser/preview.ts
function createBrowserLayoutCache(options) {
  return new BrowserLayoutCache(options?.reusePages);
}
async function layoutBrowserPreview(document, base, onPageClosed, signal, browserCache, images = {}) {
  const cache = cacheTextRuntime(base);
  let deadline = performance.now() + 8;
  async function checkpoint() {
    if (performance.now() >= deadline) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      deadline = performance.now() + 8;
    }
    signal?.throwIfAborted();
  }
  const runtime = {
    ...cache,
    checkpoint,
    ...browserCache && !base.spacingProbe ? { browserCache } : {},
    async breaks(text2) {
      await checkpoint();
      return cache.breaks(text2);
    },
    async shape(text2, font, size) {
      await checkpoint();
      return cache.shape(text2, font, size);
    }
  };
  const finishScan = runtime.browserCache?.beginScan();
  let completed = false;
  try {
    signal?.throwIfAborted();
    if (browserCache) browserCache.lastTableEdit = void 0;
    const edit = runtime.browserCache?.reusePages && !Object.keys(images).length ? await tablePreview(document, base, runtime, runtime.browserCache, onPageClosed) : void 0;
    signal?.throwIfAborted();
    if (edit?.patched) {
      edit.commit(edit.patched);
      completed = true;
      return edit.patched;
    }
    const draw = await documentFlow(document, runtime, images, {
      ...edit ? { tablePass: edit.pass } : {},
      maxPages: 2e3,
      signal,
      ...onPageClosed ? { onPageClosed } : {}
    });
    const anchors = indexDestinations(document, draw);
    await fillContentsNumbers(draw, anchors, runtime, true);
    await fillPageFields(draw, runtime);
    resolveLinkGeometry(document, draw, anchors);
    signal?.throwIfAborted();
    edit?.commit(draw);
    completed = true;
    return draw;
  } finally {
    finishScan?.(completed);
    cache.dispose();
  }
}
async function layoutBrowserOpening(document, base, signal, publish) {
  signal.throwIfAborted();
  if (base.spacingProbe || !windowEligible(document, true)) return;
  const stop = /* @__PURE__ */ Symbol("opening complete"), runtime = cacheTextRuntime(base);
  let saved = 0, sent = 0, closed;
  try {
    await documentFlow(document, runtime, {}, {
      signal,
      maxPages: 3,
      rows: { hasMore: true, save(cursor) {
        saved = cursor.page;
      }, exhausted() {
        throw stop;
      } },
      onPageClosed({ pages, pageTexts, pageFieldSlots, contentsSlots }) {
        if (pages.length !== sent + 1 || saved !== pages.length || pageTexts?.length || pageFieldSlots?.length || contentsSlots?.length || pages.at(-1).commands.some((c) => c.id.startsWith("system-page-"))) throw stop;
        closed = { pages: pages.slice() };
      },
      async pauseTable(step) {
        if (!closed || closed.pages.length !== step.closedPages || step.closedPages !== sent + 1) throw stop;
        await publish(closed, step);
        closed = void 0;
        signal.throwIfAborted();
        if (++sent === 2) throw stop;
      }
    });
  } catch (error) {
    if (error !== stop) throw error;
  } finally {
    runtime.dispose();
  }
  return sent;
}
export {
  composeDocument,
  createBrowserComposer,
  createBrowserLayoutCache,
  decodeShape,
  layoutBrowserOpening,
  layoutBrowserPreview,
  prepareGeneration,
  scriptSpans,
  selectFont
};
