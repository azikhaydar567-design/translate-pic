(function (global) {
  const LANGUAGE_NAMES_UZ = {
    auto: 'Avtomatik',
    en: 'Inglizcha (EN)',
    uz: "O'zbekcha (UZ)",
    'uz-Cyrl': "O'zbekcha (Kirill)",
    ru: 'Ruscha (RU)',
    tr: 'Turkcha (TR)',
    de: 'Nemischa (DE)',
    fr: 'Fransuzcha (FR)',
    es: 'Ispancha (ES)',
    ar: 'Arabcha (AR)',
    ko: 'Koreyscha (KO)',
    ja: 'Yaponcha (JA)',
    'zh-CN': 'Xitoycha (ZH)',
    zh: 'Xitoycha (ZH)'
  };

  function getLanguageLabel(code) {
    if (!code) return 'Noma’lum';
    return LANGUAGE_NAMES_UZ[code] || code.toUpperCase();
  }

  function normalizeApiLang(code) {
    if (!code || code === 'auto') return 'auto';
    if (code === 'uz-Cyrl') return 'uz';
    return code;
  }

  function detectScriptLang(text) {
    if (/[\u0400-\u04FF]/.test(text)) return 'ru';
    if (/[\u0600-\u06FF]/.test(text)) return 'ar';
    if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
    if (/[\u3040-\u30FF]/.test(text)) return 'ja';
    if (/[\u4E00-\u9FFF]/.test(text)) return 'zh-CN';
    return 'en';
  }

  function isAllCaps(text) {
    const letters = text.replace(/[^a-zA-Z\u0400-\u04FF]/g, '');
    return letters.length >= 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  }

  function prepareForTranslation(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return { query: '', wasAllCaps: false };
    const allCaps = isAllCaps(trimmed);
    if (allCaps) {
      const lower = trimmed.toLowerCase();
      const sentenceCase = lower.charAt(0).toUpperCase() + lower.slice(1);
      return { query: sentenceCase, wasAllCaps: true };
    }
    return { query: trimmed, wasAllCaps: false };
  }

  function restoreCasing(translated, wasAllCaps) {
    if (!translated) return '';
    return wasAllCaps ? translated.toUpperCase() : translated;
  }

  async function fetchBackendConfig() {
    try {
      const res = await fetch('/api/config', { method: 'GET' });
      if (!res.ok) throw new Error('Backend topilmadi');
      const data = await res.json();
      const labels = {
        'google-cloud': 'Google Cloud API (Xavfsiz Backend)',
        deepl: 'DeepL API (Xavfsiz Backend)',
        libretranslate: 'LibreTranslate (Xavfsiz Backend)',
        'google-gtx-proxy': 'Backend Tarjima Proksisi'
      };
      return {
        connected: true,
        providerLabel: labels[data.provider] || 'Backend Faol'
      };
    } catch {
      return {
        connected: false,
        providerLabel: 'Brauzer HTTPS Tarjima'
      };
    }
  }

  async function translateViaDirectHttps(texts, sourceLang, targetLang) {
    const sl = normalizeApiLang(sourceLang);
    const tl = normalizeApiLang(targetLang);
    const translations = [];
    let detectedSourceLang = sl;

    for (const rawText of texts) {
      const { query, wasAllCaps } = prepareForTranslation(rawText);
      if (!query) {
        translations.push('');
        continue;
      }

      let translated = null;

      // 1. Google Translate GTX
      try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(query)}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.[0])) {
            translated = data[0].map((part) => (part && part[0] ? part[0] : '')).join('');
            if (data?.[2] && sl === 'auto') {
              detectedSourceLang = data[2];
            }
          }
        }
      } catch {
        // Keyingi real provayderga o'tamiz
      }

      // 2. Lingva Translate (Google Translate open proxy)
      if (!translated) {
        try {
          const lSource = sl === 'auto' ? 'auto' : sl;
          const lingvaUrl = `https://lingva.ml/api/v1/${encodeURIComponent(lSource)}/${encodeURIComponent(tl)}/${encodeURIComponent(query)}`;
          const lRes = await fetch(lingvaUrl);
          if (lRes.ok) {
            const lData = await lRes.json();
            if (lData?.translation) {
              translated = lData.translation;
            }
          }
        } catch {
          // Keyingi real provayderga o'tamiz
        }
      }

      // 3. MyMemory API (aniq til juftligi bilan)
      if (!translated) {
        const mmSource = sl === 'auto' ? detectScriptLang(query) : sl;
        const pair = `${mmSource}|${tl}`;
        const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(query)}&langpair=${encodeURIComponent(pair)}`;
        const mmRes = await fetch(mmUrl);
        if (!mmRes.ok) {
          throw new Error('Tarjima API bilan bog‘lanib bo‘lmadi.');
        }
        const mmData = await mmRes.json();
        translated = mmData?.responseData?.translatedText || query;
      }

      translations.push(restoreCasing(translated, wasAllCaps));
    }

    return {
      translations,
      detectedSourceLang: detectedSourceLang === 'auto' ? detectScriptLang(texts.join(' ')) : detectedSourceLang,
      provider: 'Direct HTTPS Translate'
    };
  }

  async function translateTexts(texts, sourceLang, targetLang) {
    if (!Array.isArray(texts) || texts.length === 0) {
      return { translations: [], detectedSourceLang: sourceLang, provider: 'none' };
    }

    const sl = normalizeApiLang(sourceLang);
    const tl = normalizeApiLang(targetLang);

    // Avval xavfsiz backend /api/translate ga murojaat qilamiz
    try {
      const prepared = texts.map(prepareForTranslation);
      const response = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          texts: prepared.map((p) => p.query),
          sourceLang: sl,
          targetLang: tl
        })
      });

      if (response.ok) {
        const data = await response.json();
        data.translations = (data.translations || []).map((t, i) => restoreCasing(t, prepared[i]?.wasAllCaps));
        return data;
      }
      if (response.status !== 404 && response.status !== 405) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Server xatosi: ${response.status}`);
      }
    } catch {
      // Backend mavjud bo'lmaganda brauzer HTTPS tarjima ishlaydi
    }

    return await translateViaDirectHttps(texts, sl, tl);
  }

  global.TranslatePicTranslator = {
    fetchBackendConfig,
    translateTexts,
    getLanguageLabel
  };
})(window);
