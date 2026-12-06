(function (global) {
  function rgbToHex(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function hexToRgb(hex) {
    const clean = (hex || '#ffffff').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0');
    const num = parseInt(full, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function hexToRgba(hex, alpha) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function median(arr) {
    if (!arr.length) return 255;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  }

  function getContrastColor(hex) {
    const [r, g, b] = hexToRgb(hex);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.58 ? '#0f172a' : '#ffffff';
  }

  function analyzeBlockStyle(srcCtx, block, width, height) {
    const pad = 3;
    const x0 = Math.max(0, Math.floor(block.bbox.x0));
    const y0 = Math.max(0, Math.floor(block.bbox.y0));
    const x1 = Math.min(width - 1, Math.ceil(block.bbox.x1));
    const y1 = Math.min(height - 1, Math.ceil(block.bbox.y1));

    const px0 = Math.max(0, x0 - pad);
    const py0 = Math.max(0, y0 - pad);
    const px1 = Math.min(width - 1, x1 + pad);
    const py1 = Math.min(height - 1, y1 + pad);

    const bgR = [];
    const bgG = [];
    const bgB = [];

    try {
      const stepX = Math.max(1, Math.floor((px1 - px0) / 14));
      const stepY = Math.max(1, Math.floor((py1 - py0) / 10));

      for (let x = px0; x <= px1; x += stepX) {
        const dTop = srcCtx.getImageData(x, py0, 1, 1).data;
        const dBot = srcCtx.getImageData(x, py1, 1, 1).data;
        bgR.push(dTop[0], dBot[0]);
        bgG.push(dTop[1], dBot[1]);
        bgB.push(dTop[2], dBot[2]);
      }
      for (let y = py0; y <= py1; y += stepY) {
        const dLeft = srcCtx.getImageData(px0, y, 1, 1).data;
        const dRight = srcCtx.getImageData(px1, y, 1, 1).data;
        bgR.push(dLeft[0], dRight[0]);
        bgG.push(dLeft[1], dRight[1]);
        bgB.push(dLeft[2], dRight[2]);
      }
    } catch {
      block.autoBgColor = '#ffffff';
      block.autoTextColor = '#0f172a';
      block.autoBold = false;
      return;
    }

    const medBgR = median(bgR);
    const medBgG = median(bgG);
    const medBgB = median(bgB);
    block.autoBgColor = rgbToHex(medBgR, medBgG, medBgB);

    // Matn piksellarini (rang va qalinlik) aniqlash
    const boxW = Math.max(1, x1 - x0);
    const boxH = Math.max(1, y1 - y0);
    let fgPixels = [];
    let totalRuns = 0;
    let totalRunLen = 0;

    try {
      const imgData = srcCtx.getImageData(x0, y0, boxW, boxH).data;
      const strideX = boxW > 280 ? 2 : 1;
      const strideY = boxH > 180 ? 2 : 1;

      for (let ry = 0; ry < boxH; ry += strideY) {
        let currentRun = 0;
        for (let rx = 0; rx < boxW; rx += strideX) {
          const idx = (ry * boxW + rx) * 4;
          const r = imgData[idx];
          const g = imgData[idx + 1];
          const b = imgData[idx + 2];
          const dist = Math.sqrt(
            (r - medBgR) * (r - medBgR) +
            (g - medBgG) * (g - medBgG) +
            (b - medBgB) * (b - medBgB)
          );
          if (dist > 34) {
            fgPixels.push({ r, g, b, dist });
            currentRun += strideX;
          } else if (currentRun > 0) {
            totalRuns++;
            totalRunLen += currentRun;
            currentRun = 0;
          }
        }
        if (currentRun > 0) {
          totalRuns++;
          totalRunLen += currentRun;
        }
      }
    } catch {
      fgPixels = [];
    }

    if (fgPixels.length >= 6) {
      fgPixels.sort((a, b) => b.dist - a.dist);
      const coreCount = Math.max(4, Math.floor(fgPixels.length * 0.35));
      const core = fgPixels.slice(0, coreCount);
      const rCore = median(core.map((p) => p.r));
      const gCore = median(core.map((p) => p.g));
      const bCore = median(core.map((p) => p.b));
      block.autoTextColor = rgbToHex(rCore, gCore, bCore);

      const singleLineH = boxH / (block.lineCount || 1);
      const avgStroke = totalRuns > 0 ? totalRunLen / totalRuns : 0;
      block.autoBold = (avgStroke / Math.max(10, singleLineH)) >= 0.115;
    } else {
      block.autoTextColor = getContrastColor(block.autoBgColor);
      block.autoBold = false;
    }
  }

  function inpaintSeamlessBox(ctx, sampleCtx, x, y, bw, bh, imgW, imgH) {
    const bx = Math.max(0, Math.floor(x));
    const by = Math.max(0, Math.floor(y));
    const w = Math.min(imgW - bx, Math.ceil(bw));
    const h = Math.min(imgH - by, Math.ceil(bh));
    if (w <= 0 || h <= 0) return;

    const topY = Math.max(0, by - 2);
    const botY = Math.min(imgH - 1, by + h + 1);
    const leftX = Math.max(0, bx - 2);
    const rightX = Math.min(imgW - 1, bx + w + 1);

    try {
      const topRow = sampleCtx.getImageData(bx, topY, w, 1).data;
      const botRow = sampleCtx.getImageData(bx, botY, w, 1).data;
      const leftCol = sampleCtx.getImageData(leftX, by, 1, h).data;
      const rightCol = sampleCtx.getImageData(rightX, by, 1, h).data;

      const out = ctx.createImageData(w, h);
      const d = out.data;

      for (let py = 0; py < h; py++) {
        const ty = h > 1 ? py / (h - 1) : 0.5;
        const lIdx = py * 4;
        const rIdx = py * 4;

        for (let px = 0; px < w; px++) {
          const tx = w > 1 ? px / (w - 1) : 0.5;
          const tIdx = px * 4;
          const bIdx = px * 4;

          // Gorizontal va vertikal chetlar bo'yicha silliq interpolyatsiya
          const hr = leftCol[lIdx] * (1 - tx) + rightCol[rIdx] * tx;
          const hg = leftCol[lIdx + 1] * (1 - tx) + rightCol[rIdx + 1] * tx;
          const hb = leftCol[lIdx + 2] * (1 - tx) + rightCol[rIdx + 2] * tx;

          const vr = topRow[tIdx] * (1 - ty) + botRow[bIdx] * ty;
          const vg = topRow[tIdx + 1] * (1 - ty) + botRow[bIdx + 1] * ty;
          const vb = topRow[tIdx + 2] * (1 - ty) + botRow[bIdx + 2] * ty;

          const oIdx = (py * w + px) * 4;
          d[oIdx] = Math.round((hr + vr) * 0.5);
          d[oIdx + 1] = Math.round((hg + vg) * 0.5);
          d[oIdx + 2] = Math.round((hb + vb) * 0.5);
          d[oIdx + 3] = 255;
        }
      }
      ctx.putImageData(out, bx, by);
    } catch {
      // Fallback agar CORS bo'lsa
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by, w, h);
    }
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    const paragraphs = String(text || '').split('\n');
    const lines = [];

    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        lines.push('');
        continue;
      }
      let current = words[0];
      for (let i = 1; i < words.length; i++) {
        const test = `${current} ${words[i]}`;
        if (ctx.measureText(test).width <= maxWidth) {
          current = test;
        } else {
          lines.push(current);
          current = words[i];
        }
      }
      lines.push(current);
    }
    return lines;
  }

  function fitBlockTypography(ctx, block, boxW, boxH) {
    const text = (block.translatedText || block.text || '').trim();
    const isBold = block.bold !== null && block.bold !== undefined ? block.bold : block.autoBold;
    const weight = isBold ? '700' : '500';
    const slant = block.italic ? 'italic ' : '';
    const family = block.fontFamily || 'Inter, Arial, sans-serif';
    const padX = Math.max(2, Math.min(8, boxW * 0.02));
    const usableW = Math.max(20, boxW - padX * 2);

    if (block.fontSizeMode === 'manual' && block.fontSize) {
      const size = Math.max(8, Math.min(160, Number(block.fontSize)));
      ctx.font = `${slant}${weight} ${size}px ${family}`;
      const lines = wrapLines(ctx, text, usableW);
      return { fontSize: size, lines, lineHeight: size * 1.18, weight, slant, family };
    }

    const singleLineH = boxH / Math.max(1, block.lineCount || 1);
    let size = Math.max(10, Math.min(96, Math.round(singleLineH * 0.88)));
    let lines = [text];
    let lineHeight = size * 1.16;

    while (size >= 9) {
      ctx.font = `${slant}${weight} ${size}px ${family}`;
      lines = wrapLines(ctx, text, usableW);
      lineHeight = size * 1.16;
      const totalH = lines.length * lineHeight;
      const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 0);

      if (totalH <= boxH + 6 && maxLineW <= usableW + 4) {
        break;
      }
      size -= 1;
    }

    return { fontSize: size, lines, lineHeight, weight, slant, family };
  }

  function renderOriginal(canvas, img) {
    if (!canvas || !img) return;
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }

  function renderTranslated(canvas, img, blocks, selectedId, showSelection) {
    if (!canvas || !img) return;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = w;
    sampleCanvas.height = h;
    const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    sampleCtx.drawImage(img, 0, 0, w, h);

    for (const block of blocks) {
      if (!block.visible) continue;
      const boxPad = 3;
      const x = Math.max(0, block.bbox.x0 - boxPad);
      const y = Math.max(0, block.bbox.y0 - boxPad);
      const bw = Math.min(w - x, (block.bbox.x1 - block.bbox.x0) + boxPad * 2);
      const bh = Math.min(h - y, (block.bbox.y1 - block.bbox.y0) + boxPad * 2);

      if (!block.autoBgColor || !block.autoTextColor) {
        analyzeBlockStyle(sampleCtx, block, w, h);
      }

      const opacity = typeof block.bgOpacity === 'number' ? block.bgOpacity : 1;

      // 1. Asl matn o'rnini tozalash (avto rejimda gradient-saqlovchi inpainting)
      if (!block.bgColor && opacity >= 0.98) {
        inpaintSeamlessBox(ctx, sampleCtx, x, y, bw, bh, w, h);
      } else {
        const bgHex = block.bgColor || block.autoBgColor || '#ffffff';
        ctx.save();
        ctx.fillStyle = hexToRgba(bgHex, opacity);
        drawRoundedRect(ctx, x, y, bw, bh, 4);
        ctx.fill();
        ctx.restore();
      }

      // 2. Tarjima qilingan matnni asl stil, rang va joylashuvda chizish
      const displayText = (block.translatedText || block.text || '').trim();
      if (displayText) {
        const textHex = block.textColor || block.autoTextColor || getContrastColor(block.autoBgColor);
        const { fontSize, lines, lineHeight, weight, slant, family } = fitBlockTypography(ctx, block, bw, bh);

        ctx.save();
        ctx.font = `${slant}${weight} ${fontSize}px ${family}`;
        ctx.fillStyle = textHex;
        ctx.textBaseline = 'middle';

        const align = block.align || 'left';
        ctx.textAlign = align;
        const padX = Math.max(2, Math.min(8, bw * 0.02));
        let textX = x + padX;
        if (align === 'center') textX = x + bw / 2;
        if (align === 'right') textX = x + bw - padX;

        const totalTextH = lines.length * lineHeight;
        let startY = y + (bh - totalTextH) / 2 + lineHeight / 2;

        for (const line of lines) {
          ctx.fillText(line, textX, startY);
          startY += lineHeight;
        }
        ctx.restore();
      }

      // 3. Interaktiv rejimda tanlangan blok ramkasi
      if (showSelection && block.id === selectedId) {
        ctx.save();
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = Math.max(2, Math.round(w / 450));
        ctx.setLineDash([6, 4]);
        drawRoundedRect(ctx, x - 2, y - 2, bw + 4, bh + 4, 6);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function hitTestBlock(blocks, x, y) {
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      if (!b.visible) continue;
      if (x >= b.bbox.x0 - 4 && x <= b.bbox.x1 + 4 && y >= b.bbox.y0 - 4 && y <= b.bbox.y1 + 4) {
        return b;
      }
    }
    return null;
  }

  global.TranslatePicCanvas = {
    renderOriginal,
    renderTranslated,
    hitTestBlock,
    getContrastColor
  };
})(window);
