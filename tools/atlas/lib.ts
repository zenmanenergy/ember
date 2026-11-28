// Image helpers for the atlas tool, on raw RGBA pixels (4 bytes per pixel).
// Kept free of file access so they're easy to test.

export interface Image {
  width: number;
  height: number;
  data: Uint8Array;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function blank(width: number, height: number): Image {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

/** Copies a rectangle out of an image (parts outside the image come out transparent). */
export function crop(image: Image, rect: Rect): Image {
  const out = blank(rect.w, rect.h);
  for (let y = 0; y < rect.h; y++) {
    const sy = rect.y + y;
    if (sy < 0 || sy >= image.height) continue;
    for (let x = 0; x < rect.w; x++) {
      const sx = rect.x + x;
      if (sx < 0 || sx >= image.width) continue;
      const s = (sy * image.width + sx) * 4;
      const d = (y * rect.w + x) * 4;
      out.data[d] = image.data[s] as number;
      out.data[d + 1] = image.data[s + 1] as number;
      out.data[d + 2] = image.data[s + 2] as number;
      out.data[d + 3] = image.data[s + 3] as number;
    }
  }
  return out;
}

/** Draws src into dst at (x, y), replacing what's there. */
export function blit(dst: Image, src: Image, x: number, y: number): void {
  for (let row = 0; row < src.height; row++) {
    const s = row * src.width * 4;
    const d = ((y + row) * dst.width + x) * 4;
    dst.data.set(src.data.subarray(s, s + src.width * 4), d);
  }
}

/** Smallest rectangle holding every pixel that isn't fully transparent, or null for an empty image. */
export function opaqueBounds(image: Image): Rect | null {
  let minX = image.width;
  let minY = image.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if ((image.data[(y * image.width + x) * 4 + 3] as number) > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

/**
 * Team color: pure magenta (#FF00FF) with its shadow (#CC00CC) and highlight
 * (#FF66FF) shades, allowing for a little drift from resizing or soft edges.
 */
export function isTeamColor(r: number, g: number, b: number): boolean {
  const low = Math.min(r, b);
  return low >= 0x70 && Math.abs(r - b) <= 0x30 && g <= low * 0.62;
}

/**
 * How bright the team color should be at this pixel, 0 to 1: the main shade
 * comes out at 0.8, the shadow shade darker and the highlight at 1, so a
 * multiplied tint keeps the artist's shading.
 */
export function teamShade(r: number, g: number, b: number): number {
  return Math.min(1, (0.8 * Math.max(r, b)) / 255 + (0.5 * g) / 255);
}

export interface TeamSplit {
  /** The picture with team-colored pixels turned dark grey (covered by the mask when drawn). */
  base: Image;
  /** Grey team-color shading (white = full team color) where the picture was magenta, else transparent. */
  mask: Image;
  /** Number of team-colored pixels. */
  count: number;
}

/** Splits a picture into a base and a team-color mask that the game tints with each player's color. */
export function splitTeamColor(image: Image): TeamSplit {
  const base = { width: image.width, height: image.height, data: new Uint8Array(image.data) };
  const mask = blank(image.width, image.height);
  let count = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    const a = image.data[i + 3] as number;
    if (a === 0) continue;
    const r = image.data[i] as number;
    const g = image.data[i + 1] as number;
    const b = image.data[i + 2] as number;
    if (!isTeamColor(r, g, b)) continue;
    count++;
    const v = Math.round(teamShade(r, g, b) * 255);
    mask.data[i] = v;
    mask.data[i + 1] = v;
    mask.data[i + 2] = v;
    mask.data[i + 3] = a;
    const dark = Math.round(v * 0.35);
    base.data[i] = dark;
    base.data[i + 1] = dark;
    base.data[i + 2] = dark;
  }
  return { base, mask, count };
}

/** Counts team-colored pixels (for warnings about magenta where it shouldn't be). */
export function countTeamColor(image: Image): number {
  let count = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    if ((image.data[i + 3] as number) > 0 && isTeamColor(image.data[i] as number, image.data[i + 1] as number, image.data[i + 2] as number)) count++;
  }
  return count;
}

/**
 * Cuts a sheet into frames of frameW × frameH, left to right and then top
 * to bottom. Returns the frames as rectangles in the sheet.
 */
export function gridFrames(width: number, height: number, frameW: number, frameH: number, count?: number): Rect[] {
  const cols = Math.floor(width / frameW);
  const rows = Math.floor(height / frameH);
  const rects: Rect[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (count !== undefined && rects.length >= count) return rects;
      rects.push({ x: col * frameW, y: row * frameH, w: frameW, h: frameH });
    }
  }
  return rects;
}

/**
 * Works out the frame size of an animation strip or sheet.
 * expected: the spec's frame count. canvas: the spec's canvas size (square), if known.
 */
export function frameSize(width: number, height: number, expected: number, canvas?: number): { w: number; h: number } {
  // A strip of exactly the expected frames.
  if (expected > 0 && width % expected === 0 && (canvas === undefined || height === canvas || width / expected === height)) {
    return { w: width / expected, h: height };
  }
  // The spec's canvas, as a strip or a grid.
  if (canvas !== undefined && width % canvas === 0 && height % canvas === 0) return { w: canvas, h: canvas };
  // Square frames in a row.
  if (width % height === 0) return { w: height, h: height };
  return { w: width, h: height };
}

/**
 * Finds the ground point of a character: the bottom of its opaque pixels
 * (the soft shadow under its feet), moved up a little to the middle of the
 * shadow. Returned as a fraction of the frame height.
 */
export function groundAnchor(image: Image): number {
  const bounds = opaqueBounds(image);
  if (!bounds) return 0.85;
  const bottom = bounds.y + bounds.h;
  return Math.min(1, Math.max(0, (bottom - Math.max(2, image.height * 0.05)) / image.height));
}

export interface PackItem {
  key: string;
  w: number;
  h: number;
}

export interface Placement {
  page: number;
  x: number;
  y: number;
}

/**
 * Shelf packing: tallest first, filling rows left to right, starting a new
 * page when one is full. Each item gets `padding` pixels of space around it
 * so neighbors don't bleed into each other when the game scales sprites.
 */
export function pack(items: PackItem[], pageSize: number, padding = 2): { placements: Map<string, Placement>; pages: Array<{ w: number; h: number }> } {
  const sorted = [...items].sort((a, b) => b.h - a.h || b.w - a.w || a.key.localeCompare(b.key));
  const placements = new Map<string, Placement>();
  const pages: Array<{ w: number; h: number }> = [];
  let page = -1;
  let x = 0;
  let y = 0;
  let shelf = 0;
  const newPage = () => {
    page++;
    pages.push({ w: 0, h: 0 });
    x = padding;
    y = padding;
    shelf = 0;
  };
  newPage();
  for (const item of sorted) {
    const w = item.w + padding;
    const h = item.h + padding;
    if (item.w + padding * 2 > pageSize || item.h + padding * 2 > pageSize) {
      throw new Error(`${item.key} (${item.w} × ${item.h}) doesn't fit on a ${pageSize} × ${pageSize} page`);
    }
    if (x + w > pageSize) {
      x = padding;
      y += shelf;
      shelf = 0;
    }
    if (y + h > pageSize) newPage();
    placements.set(item.key, { page, x, y });
    const size = pages[page] as { w: number; h: number };
    size.w = Math.max(size.w, x + w);
    size.h = Math.max(size.h, y + h);
    x += w;
    shelf = Math.max(shelf, h);
  }
  // Round page sizes up to a multiple of 4 (friendlier to GPUs).
  for (const size of pages) {
    size.w = Math.ceil(size.w / 4) * 4;
    size.h = Math.ceil(size.h / 4) * 4;
  }
  return { placements, pages };
}
