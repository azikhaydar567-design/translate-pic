(function (global) {
  const TESSERACT_LANG_MAP = {
    auto: 'eng+rus',
    en: 'eng',
    uz: 'uzb',
    'uz-Cyrl': 'uzb_cyrl',
    ru: 'rus',
    tr: 'tur',
    de: 'deu',
    fr: 'fra',
    es: 'spa',
    ar: 'ara',
    ko: 'kor',
    ja: 'jpn',
    'zh-CN': 'chi_sim'
  };

  function mapToTesseractLang(langCode) {
    return TESSERACT_LANG_MAP[langCode] || 'eng+rus';
  }

  function translateProgressLabel(status) {
    const map = {
      'loading tesseract core': 'OCR yadrosi yuklanmoqda...',
      'initializing tesseract': 'OCR tizimi ishga tushirilmoqda...',
      'loading language traineddata': 'Til modeli yuklanmoqda...',
      'initializing api': 'OCR API tayyorlanmoqda...',
      'recognizing text': 'Rasmdagi matnlar aniqlanmoqda...'
    };
    return map[status] || 'Matn tahlil qilinmoqda...';
  }

  function createUpscaledCanvas(sourceCanvas) {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const scale = w < 1200 ? 2 : 1;
    if (scale === 1) {
      return { canvas: sourceCanvas, scale: 1 };
    }
    const up = document.createElement('canvas');
    up.width = w * scale;
    up.height = h * scale;
    const ctx = up.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, 0, 0, up.width, up.height);
    return { canvas: up, scale };
  }

  function mergeParagraphLines(lines) {
    if (lines.length <= 1) return lines;
    const sorted = [...lines].sort((a, b) => a.bbox.y0 - b.bbox.y0 || a.bbox.x0 - b.bbox.x0);
    const merged = [];

    for (const line of sorted) {
      const prev = merged[merged.length - 1];
      if (!prev) {
        merged.push({ ...line, bbox: { ...line.bbox }, lineCount: 1 });
        continue;
      }

      const prevH = prev.bbox.y1 - prev.bbox.y0;
      const currH = line.bbox.y1 - line.bbox.y0;
      const singleLineH = prevH / (prev.lineCount || 1);
      const vGap = line.bbox.y0 - prev.bbox.y1;

      const similarSize = Math.abs(singleLineH - currH) <= Math.max(6, singleLineH * 0.35);
      const closeVertically = vGap >= -4 && vGap <= singleLineH * 0.85;
      const horizOverlap = Math.min(prev.bbox.x1, line.bbox.x1) - Math.max(prev.bbox.x0, line.bbox.x0);
      const alignedLeft = Math.abs(prev.bbox.x0 - line.bbox.x0) <= singleLineH * 2.2;
      const alignedCenter = Math.abs((prev.bbox.x0 + prev.bbox.x1) / 2 - (line.bbox.x0 + line.bbox.x1) / 2) <= singleLineH * 2.5;

      // Sarlavha yoki bitta qisqa ibora bo'lsa, faqat haqiqiy davomiy jumlalarni birlashtiramiz
      const prevEndsSentence = /[.!?]$/.test(prev.text);

      if (similarSize && closeVertically && horizOverlap > 10 && (alignedLeft || alignedCenter) && !prevEndsSentence) {
        prev.text = `${prev.text} ${line.text}`.replace(/\s+/g, ' ').trim();
        prev.bbox.x0 = Math.min(prev.bbox.x0, line.bbox.x0);
        prev.bbox.y0 = Math.min(prev.bbox.y0, line.bbox.y0);
        prev.bbox.x1 = Math.max(prev.bbox.x1, line.bbox.x1);
        prev.bbox.y1 = Math.max(prev.bbox.y1, line.bbox.y1);
        prev.confidence = Math.round((prev.confidence + line.confidence) / 2);
        prev.lineCount = (prev.lineCount || 1) + 1;
      } else {
        merged.push({ ...line, bbox: { ...line.bbox }, lineCount: 1 });
      }
    }

    return merged;
  }

  async function recognizeImage(imageSource, sourceLang, onProgress) {
    if (typeof global.Tesseract === 'undefined') {
      throw new Error('Tesseract.js kutubxonasi yuklanmadi. Internet aloqasini tekshiring.');
    }

    const { canvas: ocrCanvas, scale } = createUpscaledCanvas(imageSource);
    const tessLang = mapToTesseractLang(sourceLang);

    const worker = await global.Tesseract.createWorker(tessLang, 1, {
      logger: (m) => {
        if (typeof onProgress === 'function') {
          const pct = Math.round((m.progress || 0) * 100);
          onProgress({
            label: translateProgressLabel(m.status),
            percent: pct
          });
        }
      }
    });

    try {
      const { data } = await worker.recognize(ocrCanvas);
      const rawLines = Array.isArray(data?.lines) ? data.lines : [];

      const cleanLines = rawLines
        .map((line, idx) => {
          const cleanText = (line.text || '').replace(/\s+/g, ' ').trim();
          const b = line.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 };
          const x0 = Math.round(b.x0 / scale);
          const y0 = Math.round(b.y0 / scale);
          const x1 = Math.round(b.x1 / scale);
          const y1 = Math.round(b.y1 / scale);
          const width = Math.max(8, x1 - x0);
          const height = Math.max(8, y1 - y0);

          const firstWordFont = line.words?.[0]?.font_attributes || {};
          let fontFamily = 'Inter, Arial, sans-serif';
          if (firstWordFont.is_serif) fontFamily = 'Georgia, serif';
          if (firstWordFont.is_monospace) fontFamily = "'Courier New', monospace";

          return {
            id: `blk_${Date.now()}_${idx}`,
            text: cleanText,
            translatedText: '',
            confidence: Math.round(line.confidence || 0),
            bbox: {
              x0,
              y0,
              x1: x0 + width,
              y1: y0 + height
            },
            visible: true,
            fontFamily,
            fontSizeMode: 'auto',
            fontSize: Math.max(11, Math.round(height * 0.82)),
            textColor: null,
            autoTextColor: null,
            bgColor: null,
            autoBgColor: null,
            bgOpacity: 1,
            align: 'left',
            bold: typeof firstWordFont.is_bold === 'boolean' ? firstWordFont.is_bold : null,
            italic: Boolean(firstWordFont.is_italic)
          };
        })
        .filter((b) => {
          if (!b.text || b.text.length < 2) return false;
          if (b.confidence < 25) return false;
          if (/^[\W_]+$/.test(b.text) && b.text.length < 3) return false;
          return true;
        });

      const mergedBlocks = mergeParagraphLines(cleanLines);

      return {
        blocks: mergedBlocks,
        fullText: (data?.text || '').trim()
      };
    } finally {
      await worker.terminate();
    }
  }

  global.TranslatePicOCR = {
    recognizeImage,
    mapToTesseractLang
  };
})(window);
