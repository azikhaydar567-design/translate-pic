require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '15mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Juda ko'p so'rov yuborildi. Birozdan so'ng qayta urinib ko'ring." }
});

app.use('/api/', apiLimiter);
app.use(express.static(path.join(__dirname, 'public')));

function getActiveProvider() {
  if (process.env.GOOGLE_TRANSLATE_API_KEY) return 'google-cloud';
  if (process.env.DEEPL_API_KEY) return 'deepl';
  if (process.env.LIBRETRANSLATE_URL) return 'libretranslate';
  return 'google-gtx-proxy';
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    provider: getActiveProvider(),
    hasServerOcrKey: Boolean(process.env.OCR_SPACE_API_KEY)
  });
});

app.get('/api/config', (req, res) => {
  res.json({
    provider: getActiveProvider(),
    hasServerOcrKey: Boolean(process.env.OCR_SPACE_API_KEY)
  });
});

async function translateWithGoogleCloud(texts, sourceLang, targetLang) {
  const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
  const body = {
    q: texts,
    target: targetLang,
    format: 'text'
  };
  if (sourceLang && sourceLang !== 'auto') {
    body.source = sourceLang;
  }

  const response = await fetch(
    `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Google Cloud Translate xatosi (${response.status}): ${errText}`);
  }

  const json = await response.json();
  const items = json?.data?.translations || [];
  return {
    translations: items.map((item) => item.translatedText || ''),
    detectedSourceLang: items[0]?.detectedSourceLanguage || sourceLang,
    provider: 'Google Cloud Translate'
  };
}

async function translateWithDeepL(texts, sourceLang, targetLang) {
  const apiKey = process.env.DEEPL_API_KEY;
  const isFree = apiKey.endsWith(':fx');
  const endpoint = isFree
    ? 'https://api-free.deepl.com/v2/translate'
    : 'https://api.deepl.com/v2/translate';

  const body = {
    text: texts,
    target_lang: targetLang.toUpperCase()
  };
  if (sourceLang && sourceLang !== 'auto') {
    body.source_lang = sourceLang.toUpperCase();
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`DeepL API xatosi (${response.status}): ${errText}`);
  }

  const json = await response.json();
  const items = json?.translations || [];
  return {
    translations: items.map((item) => item.text || ''),
    detectedSourceLang: (items[0]?.detected_source_language || sourceLang || 'auto').toLowerCase(),
    provider: 'DeepL API'
  };
}

async function translateWithLibreTranslate(texts, sourceLang, targetLang) {
  const baseUrl = process.env.LIBRETRANSLATE_URL.replace(/\/$/, '');
  const apiKey = process.env.LIBRETRANSLATE_API_KEY || undefined;
  const translations = [];
  let detected = sourceLang;

  for (const text of texts) {
    const response = await fetch(`${baseUrl}/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q: text,
        source: sourceLang === 'auto' ? 'auto' : sourceLang,
        target: targetLang,
        format: 'text',
        api_key: apiKey
      })
    });
    if (!response.ok) {
      throw new Error(`LibreTranslate xatosi (${response.status})`);
    }
    const data = await response.json();
    translations.push(data.translatedText || text);
    if (data.detectedLanguage?.language) {
      detected = data.detectedLanguage.language;
    }
  }

  return {
    translations,
    detectedSourceLang: detected,
    provider: 'LibreTranslate'
  };
}

async function translateWithPublicGtx(texts, sourceLang, targetLang) {
  const sl = sourceLang && sourceLang !== 'auto' ? sourceLang : 'auto';
  const translations = [];
  let detectedSourceLang = sl;

  for (const text of texts) {
    if (!text.trim()) {
      translations.push('');
      continue;
    }

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const response = await fetch(url);
    if (response.ok) {
      const data = await response.json();
      const translated = Array.isArray(data?.[0])
        ? data[0].map((part) => (part && part[0] ? part[0] : '')).join('')
        : text;
      if (data?.[2] && sl === 'auto') {
        detectedSourceLang = data[2];
      }
      translations.push(translated);
    } else {
      // Secondary real fallback: MyMemory API
      const pair = `${sl === 'auto' ? 'en' : sl}|${targetLang}`;
      const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(pair)}`;
      const mmRes = await fetch(mmUrl);
      if (!mmRes.ok) {
        throw new Error(`Tarjima xizmati javob bermadi (${response.status})`);
      }
      const mmData = await mmRes.json();
      translations.push(mmData?.responseData?.translatedText || text);
    }
  }

  return {
    translations,
    detectedSourceLang,
    provider: 'Google Translate (Backend Proxy)'
  };
}

app.post('/api/translate', async (req, res) => {
  try {
    const { texts, sourceLang = 'auto', targetLang } = req.body || {};

    if (!Array.isArray(texts) || texts.length === 0) {
      return res.status(400).json({ error: 'Tarjima uchun matnlar massivi yuborilmadi.' });
    }
    if (!targetLang || typeof targetLang !== 'string') {
      return res.status(400).json({ error: 'Maqsadli til (targetLang) ko‘rsatilmadi.' });
    }

    const cleanTexts = texts.map((t) => String(t ?? '').trim());
    const provider = getActiveProvider();

    let result;
    if (provider === 'google-cloud') {
      result = await translateWithGoogleCloud(cleanTexts, sourceLang, targetLang);
    } else if (provider === 'deepl') {
      result = await translateWithDeepL(cleanTexts, sourceLang, targetLang);
    } else if (provider === 'libretranslate') {
      result = await translateWithLibreTranslate(cleanTexts, sourceLang, targetLang);
    } else {
      result = await translateWithPublicGtx(cleanTexts, sourceLang, targetLang);
    }

    return res.json(result);
  } catch (error) {
    console.error('Translation error:', error);
    return res.status(502).json({
      error: error.message || 'Tarjima jarayonida server xatoligi yuz berdi.'
    });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`TranslatePic server http://localhost:${PORT} da ishga tushdi`);
  console.log(`Faol tarjima provayderi: ${getActiveProvider()}`);
});
