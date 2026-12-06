(function () {
  const state = {
    image: null,
    fileName: 'translatepic-natija',
    blocks: [],
    selectedBlockId: null,
    viewMode: 'split',
    splitPercent: 50,
    zoom: 1,
    isProcessing: false,
    draggingBlock: null,
    dragOffset: { x: 0, y: 0 },
    isDraggingSplit: false
  };

  const el = {
    providerText: document.getElementById('providerText'),
    btnDemoImage: document.getElementById('btnDemoImage'),
    btnDropzoneDemo: document.getElementById('btnDropzoneDemo'),
    btnUploadHeader: document.getElementById('btnUploadHeader'),
    btnBrowse: document.getElementById('btnBrowse'),
    fileInput: document.getElementById('fileInput'),
    dropzone: document.getElementById('dropzone'),
    exportFormat: document.getElementById('exportFormat'),
    btnDownload: document.getElementById('btnDownload'),
    btnThemeToggle: document.getElementById('btnThemeToggle'),
    sourceLang: document.getElementById('sourceLang'),
    targetLang: document.getElementById('targetLang'),
    btnSwapLang: document.getElementById('btnSwapLang'),
    btnProcess: document.getElementById('btnProcess'),
    detectedLangPill: document.getElementById('detectedLangPill'),
    detectedLangValue: document.getElementById('detectedLangValue'),
    progressBanner: document.getElementById('progressBanner'),
    progressLabel: document.getElementById('progressLabel'),
    progressPercent: document.getElementById('progressPercent'),
    progressFill: document.getElementById('progressFill'),
    splitView: document.getElementById('splitView'),
    splitStack: document.getElementById('splitStack'),
    translatedOverlay: document.getElementById('translatedOverlay'),
    splitDivider: document.getElementById('splitDivider'),
    sideBySideView: document.getElementById('sideBySideView'),
    translatedOnlyView: document.getElementById('translatedOnlyView'),
    originalCanvasSplit: document.getElementById('originalCanvasSplit'),
    translatedCanvasSplit: document.getElementById('translatedCanvasSplit'),
    originalCanvasSbs: document.getElementById('originalCanvasSbs'),
    translatedCanvasSbs: document.getElementById('translatedCanvasSbs'),
    interactiveCanvas: document.getElementById('interactiveCanvas'),
    btnZoomIn: document.getElementById('btnZoomIn'),
    btnZoomOut: document.getElementById('btnZoomOut'),
    btnZoomReset: document.getElementById('btnZoomReset'),
    zoomLabel: document.getElementById('zoomLabel'),
    blockCount: document.getElementById('blockCount'),
    blocksList: document.getElementById('blocksList'),
    btnAddBlock: document.getElementById('btnAddBlock'),
    btnRetranslateAll: document.getElementById('btnRetranslateAll'),
    styleEditor: document.getElementById('styleEditor'),
    btnCloseStyle: document.getElementById('btnCloseStyle'),
    styleFontFamily: document.getElementById('styleFontFamily'),
    styleFontSizeMode: document.getElementById('styleFontSizeMode'),
    manualFontSizeWrap: document.getElementById('manualFontSizeWrap'),
    styleFontSize: document.getElementById('styleFontSize'),
    styleTextColor: document.getElementById('styleTextColor'),
    btnAutoTextColor: document.getElementById('btnAutoTextColor'),
    styleBgColor: document.getElementById('styleBgColor'),
    btnAutoBgColor: document.getElementById('btnAutoBgColor'),
    styleBgOpacity: document.getElementById('styleBgOpacity'),
    bgOpacityVal: document.getElementById('bgOpacityVal'),
    styleAlign: document.getElementById('styleAlign'),
    styleBold: document.getElementById('styleBold'),
    toastContainer: document.getElementById('toastContainer')
  };

  function showToast(message, type = 'info') {
    const node = document.createElement('div');
    node.className = `toast ${type}`;
    node.textContent = message;
    el.toastContainer.appendChild(node);
    setTimeout(() => node.remove(), 3800);
  }

  function setProgress(visible, label = '', percent = 0) {
    el.progressBanner.classList.toggle('hidden', !visible);
    if (visible) {
      el.progressLabel.textContent = label;
      el.progressPercent.textContent = `${percent}%`;
      el.progressFill.style.width = `${percent}%`;
    }
  }

  function updateSplitPosition(pct) {
    state.splitPercent = Math.max(0, Math.min(100, pct));
    el.translatedOverlay.style.clipPath = `inset(0 0 0 ${state.splitPercent}%)`;
    el.splitDivider.style.left = `${state.splitPercent}%`;
  }

  function applyZoom() {
    el.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
    const canvases = [
      el.splitStack,
      el.interactiveCanvas
    ];
    canvases.forEach((node) => {
      if (!node) return;
      node.style.transform = `scale(${state.zoom})`;
      node.style.transformOrigin = 'top center';
    });
  }

  function renderAllCanvases() {
    if (!state.image) return;
    window.TranslatePicCanvas.renderOriginal(el.originalCanvasSplit, state.image);
    window.TranslatePicCanvas.renderTranslated(el.translatedCanvasSplit, state.image, state.blocks, state.selectedBlockId, false);
    window.TranslatePicCanvas.renderOriginal(el.originalCanvasSbs, state.image);
    window.TranslatePicCanvas.renderTranslated(el.translatedCanvasSbs, state.image, state.blocks, state.selectedBlockId, false);
    window.TranslatePicCanvas.renderTranslated(el.interactiveCanvas, state.image, state.blocks, state.selectedBlockId, true);
  }

  function switchViewMode(mode) {
    state.viewMode = mode;
    document.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === mode);
    });
    if (!state.image) return;

    el.splitView.classList.toggle('hidden', mode !== 'split');
    el.sideBySideView.classList.toggle('hidden', mode !== 'side-by-side');
    el.translatedOnlyView.classList.toggle('hidden', mode !== 'translated');
  }

  function syncStyleEditor() {
    const block = state.blocks.find((b) => b.id === state.selectedBlockId);
    if (!block) {
      el.styleEditor.classList.add('hidden');
      return;
    }
    el.styleEditor.classList.remove('hidden');
    el.styleFontFamily.value = block.fontFamily || 'Inter, sans-serif';
    el.styleFontSizeMode.value = block.fontSizeMode || 'auto';
    el.manualFontSizeWrap.classList.toggle('hidden', block.fontSizeMode !== 'manual');
    el.styleFontSize.value = block.fontSize || 20;
    el.styleTextColor.value = block.textColor || block.autoTextColor || '#ffffff';
    el.styleBgColor.value = block.bgColor || block.autoBgColor || '#0f172a';
    const opPct = Math.round((typeof block.bgOpacity === 'number' ? block.bgOpacity : 1) * 100);
    el.styleBgOpacity.value = opPct;
    el.bgOpacityVal.textContent = `${opPct}%`;
    el.styleAlign.value = block.align || 'left';
    el.styleBold.checked = Boolean(block.bold !== null && block.bold !== undefined ? block.bold : block.autoBold);
  }

  function renderBlocksList() {
    el.blockCount.textContent = `${state.blocks.length} ta blok`;
    el.btnRetranslateAll.disabled = state.blocks.length === 0 || state.isProcessing;

    if (state.blocks.length === 0) {
      el.blocksList.innerHTML = `
        <div class="empty-blocks">
          <p>${state.image ? 'Hozircha matn bloklari yo‘q. “Aniqlash va Tarjima” tugmasini bosing yoki “+ Qo‘shish” orqali qo‘lda kiriting.' : 'Rasm yuklang va <strong>“Aniqlash va Tarjima”</strong> tugmasini bosing.'}</p>
        </div>
      `;
      syncStyleEditor();
      return;
    }

    el.blocksList.innerHTML = '';
    state.blocks.forEach((block, index) => {
      const card = document.createElement('div');
      card.className = `block-card ${block.id === state.selectedBlockId ? 'selected' : ''}`;
      card.addEventListener('click', (e) => {
        if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'BUTTON') return;
        state.selectedBlockId = block.id;
        renderBlocksList();
        renderAllCanvases();
      });

      const top = document.createElement('div');
      top.className = 'block-card-top';
      top.innerHTML = `<span>#${index + 1} • Ishonchlilik: ${block.confidence}%</span>`;

      const actions = document.createElement('div');
      actions.className = 'block-actions';

      const btnVis = document.createElement('button');
      btnVis.type = 'button';
      btnVis.className = 'btn-ghost-sm';
      btnVis.textContent = block.visible ? 'Ko‘rinadi' : 'Yashirin';
      btnVis.addEventListener('click', () => {
        block.visible = !block.visible;
        renderBlocksList();
        renderAllCanvases();
      });

      const btnStyle = document.createElement('button');
      btnStyle.type = 'button';
      btnStyle.className = 'btn-ghost-sm';
      btnStyle.textContent = 'Uslub';
      btnStyle.addEventListener('click', () => {
        state.selectedBlockId = block.id;
        renderBlocksList();
        renderAllCanvases();
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn-ghost-sm';
      btnDel.style.color = 'var(--danger)';
      btnDel.textContent = 'O‘chirish';
      btnDel.addEventListener('click', () => {
        state.blocks = state.blocks.filter((b) => b.id !== block.id);
        if (state.selectedBlockId === block.id) state.selectedBlockId = null;
        renderBlocksList();
        renderAllCanvases();
      });

      actions.append(btnVis, btnStyle, btnDel);
      top.appendChild(actions);

      const lblOrig = document.createElement('span');
      lblOrig.className = 'block-label';
      lblOrig.textContent = 'Aniqlangan matn';

      const txtOrig = document.createElement('textarea');
      txtOrig.className = 'block-textarea';
      txtOrig.value = block.text;
      txtOrig.addEventListener('input', (e) => {
        block.text = e.target.value;
      });

      const lblTrans = document.createElement('span');
      lblTrans.className = 'block-label';
      lblTrans.textContent = 'Tarjima';

      const txtTrans = document.createElement('textarea');
      txtTrans.className = 'block-textarea';
      txtTrans.value = block.translatedText || '';
      txtTrans.placeholder = 'Tarjima natijasi...';
      txtTrans.addEventListener('input', (e) => {
        block.translatedText = e.target.value;
        renderAllCanvases();
      });

      card.append(top, lblOrig, txtOrig, lblTrans, txtTrans);
      el.blocksList.appendChild(card);
    });

    syncStyleEditor();
  }

  function loadImageFromSrc(src, fileName = 'translatepic-natija') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      state.image = img;
      state.fileName = fileName.replace(/\.[^/.]+$/, '');
      state.blocks = [];
      state.selectedBlockId = null;
      state.zoom = 1;
      applyZoom();

      el.dropzone.classList.add('hidden');
      el.btnProcess.disabled = false;
      el.btnDownload.disabled = false;
      el.btnAddBlock.disabled = false;
      el.detectedLangPill.classList.add('hidden');

      switchViewMode(state.viewMode);
      updateSplitPosition(50);
      renderAllCanvases();
      renderBlocksList();
      showToast('Rasm yuklandi. Endi “Aniqlash va Tarjima” tugmasini bosing.', 'success');
    };
    img.onerror = () => {
      showToast('Rasmni ochishda xatolik yuz berdi.', 'error');
    };
    img.src = src;
  }

  function handleFile(file) {
    if (!file) return;
    const validTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      showToast('Faqat JPG, PNG va WebP formatdagi rasmlar qo‘llab-quvvatlanadi.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => loadImageFromSrc(e.target.result, file.name);
    reader.readAsDataURL(file);
  }

  function createDemoImage() {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 560;
    const ctx = c.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 900, 560);
    grad.addColorStop(0, '#f8fafc');
    grad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 560);

    // Yuqori banner
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(40, 36, 820, 120);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px Arial, sans-serif';
    ctx.fillText('WELCOME TO TASHKENT', 72, 95);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '22px Arial, sans-serif';
    ctx.fillText('Modern Technology & Innovation Summit 2026', 72, 134);

    // Chap karta
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(40, 190, 390, 310);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 190, 390, 310);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText('SPECIAL OFFER', 70, 245);
    ctx.fillStyle = '#334155';
    ctx.font = '22px Arial, sans-serif';
    ctx.fillText('Fast delivery across the city.', 70, 300);
    ctx.fillText('Open daily from 09:00 to 21:00.', 70, 345);
    ctx.fillStyle = '#4f46e5';
    ctx.fillRect(70, 395, 230, 58);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText('ORDER NOW', 112, 432);

    // O'ng karta
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(470, 190, 390, 310);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText('CITY MUSEUM', 505, 245);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '22px Arial, sans-serif';
    ctx.fillText('Free entrance for students', 505, 300);
    ctx.fillText('on every Friday afternoon.', 505, 345);
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText('TICKETS AVAILABLE', 505, 430);

    loadImageFromSrc(c.toDataURL('image/png'), 'demo-afisha.png');
  }

  async function runOcrAndTranslate() {
    if (!state.image || state.isProcessing) return;
    state.isProcessing = true;
    el.btnProcess.disabled = true;
    el.btnRetranslateAll.disabled = true;

    try {
      setProgress(true, 'OCR modeli ishga tushirilmoqda...', 5);

      const offscreen = document.createElement('canvas');
      window.TranslatePicCanvas.renderOriginal(offscreen, state.image);

      const { blocks } = await window.TranslatePicOCR.recognizeImage(
        offscreen,
        el.sourceLang.value,
        ({ label, percent }) => {
          setProgress(true, label, Math.min(72, Math.max(8, Math.round(percent * 0.7))));
        }
      );

      if (blocks.length === 0) {
        setProgress(false);
        showToast('Rasmda aniq matn topilmadi. Boshqa til tanlab ko‘ring yoki qo‘lda blok qo‘shing.', 'info');
        state.blocks = [];
        renderBlocksList();
        renderAllCanvases();
        return;
      }

      state.blocks = blocks;
      setProgress(true, 'Matnlar tarjima qilinmoqda...', 82);

      const texts = state.blocks.map((b) => b.text);
      const result = await window.TranslatePicTranslator.translateTexts(
        texts,
        el.sourceLang.value,
        el.targetLang.value
      );

      state.blocks.forEach((b, i) => {
        b.translatedText = result.translations[i] || b.text;
      });

      if (result.detectedSourceLang && el.sourceLang.value === 'auto') {
        el.detectedLangValue.textContent = window.TranslatePicTranslator.getLanguageLabel(result.detectedSourceLang);
        el.detectedLangPill.classList.remove('hidden');
      }

      setProgress(true, 'Tayyor!', 100);
      setTimeout(() => setProgress(false), 600);

      renderAllCanvases();
      renderBlocksList();
      showToast(`${state.blocks.length} ta matn bloki aniqlandi va tarjima qilindi.`, 'success');
    } catch (err) {
      console.error(err);
      setProgress(false);
      showToast(err.message || 'Jarayonda xatolik yuz berdi.', 'error');
    } finally {
      state.isProcessing = false;
      el.btnProcess.disabled = false;
      el.btnRetranslateAll.disabled = state.blocks.length === 0;
    }
  }

  async function retranslateExistingBlocks() {
    if (state.blocks.length === 0 || state.isProcessing) return;
    state.isProcessing = true;
    el.btnRetranslateAll.disabled = true;
    try {
      setProgress(true, 'Matnlar qayta tarjima qilinmoqda...', 60);
      const texts = state.blocks.map((b) => b.text);
      const result = await window.TranslatePicTranslator.translateTexts(
        texts,
        el.sourceLang.value,
        el.targetLang.value
      );
      state.blocks.forEach((b, i) => {
        b.translatedText = result.translations[i] || b.text;
      });
      if (result.detectedSourceLang && el.sourceLang.value === 'auto') {
        el.detectedLangValue.textContent = window.TranslatePicTranslator.getLanguageLabel(result.detectedSourceLang);
        el.detectedLangPill.classList.remove('hidden');
      }
      setProgress(false);
      renderAllCanvases();
      renderBlocksList();
      showToast('Barcha bloklar qayta tarjima qilindi.', 'success');
    } catch (err) {
      setProgress(false);
      showToast(err.message || 'Qayta tarjima xatosi.', 'error');
    } finally {
      state.isProcessing = false;
      el.btnRetranslateAll.disabled = false;
    }
  }

  function downloadResult() {
    if (!state.image) return;
    const exportCanvas = document.createElement('canvas');
    window.TranslatePicCanvas.renderTranslated(exportCanvas, state.image, state.blocks, null, false);
    const mime = el.exportFormat.value || 'image/png';
    const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
    const link = document.createElement('a');
    link.download = `${state.fileName}-tarjima.${ext}`;
    link.href = exportCanvas.toDataURL(mime, 0.94);
    link.click();
    showToast(`Rasm ${ext.toUpperCase()} formatida yuklab olindi.`, 'success');
  }

  // Event Listeners
  el.btnBrowse.addEventListener('click', () => el.fileInput.click());
  el.btnUploadHeader.addEventListener('click', () => el.fileInput.click());
  el.fileInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleFile(e.target.files[0]);
    e.target.value = '';
  });

  el.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    el.dropzone.classList.add('drag-over');
  });
  el.dropzone.addEventListener('dragleave', () => el.dropzone.classList.remove('drag-over'));
  el.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    el.dropzone.classList.remove('drag-over');
    if (e.dataTransfer?.files?.[0]) handleFile(e.dataTransfer.files[0]);
  });

  document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items || [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        handleFile(item.getAsFile());
        break;
      }
    }
  });

  el.btnDemoImage.addEventListener('click', createDemoImage);
  el.btnDropzoneDemo.addEventListener('click', createDemoImage);
  el.btnProcess.addEventListener('click', runOcrAndTranslate);
  el.btnRetranslateAll.addEventListener('click', retranslateExistingBlocks);
  el.btnDownload.addEventListener('click', downloadResult);

  el.btnSwapLang.addEventListener('click', () => {
    if (el.sourceLang.value === 'auto') {
      showToast('Avtomatik aniqlashni almashtirib bo‘lmaydi. Aniq manba tilini tanlang.', 'info');
      return;
    }
    const prevSource = el.sourceLang.value;
    const prevTarget = el.targetLang.value;
    if ([...el.sourceLang.options].some((o) => o.value === prevTarget)) {
      el.sourceLang.value = prevTarget;
    }
    if ([...el.targetLang.options].some((o) => o.value === prevSource)) {
      el.targetLang.value = prevSource;
    }
  });

  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchViewMode(btn.dataset.view));
  });

  // Split divider drag
  el.splitDivider.addEventListener('pointerdown', (e) => {
    state.isDraggingSplit = true;
    el.splitDivider.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (!state.isDraggingSplit) return;
    const rect = el.splitStack.getBoundingClientRect();
    if (!rect.width) return;
    const pct = ((e.clientX - rect.left) / rect.width) * 100;
    updateSplitPosition(pct);
  });
  window.addEventListener('pointerup', () => {
    state.isDraggingSplit = false;
  });

  // Interactive Canvas click & drag
  function getCanvasCoords(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  }

  el.interactiveCanvas.addEventListener('pointerdown', (e) => {
    if (!state.image) return;
    const pos = getCanvasCoords(el.interactiveCanvas, e.clientX, e.clientY);
    const hit = window.TranslatePicCanvas.hitTestBlock(state.blocks, pos.x, pos.y);
    if (hit) {
      state.selectedBlockId = hit.id;
      state.draggingBlock = hit;
      state.dragOffset = { x: pos.x - hit.bbox.x0, y: pos.y - hit.bbox.y0 };
      el.interactiveCanvas.setPointerCapture(e.pointerId);
    } else {
      state.selectedBlockId = null;
    }
    renderBlocksList();
    renderAllCanvases();
  });

  el.interactiveCanvas.addEventListener('pointermove', (e) => {
    if (!state.draggingBlock) return;
    const pos = getCanvasCoords(el.interactiveCanvas, e.clientX, e.clientY);
    const b = state.draggingBlock;
    const w = b.bbox.x1 - b.bbox.x0;
    const h = b.bbox.y1 - b.bbox.y0;
    b.bbox.x0 = Math.round(pos.x - state.dragOffset.x);
    b.bbox.y0 = Math.round(pos.y - state.dragOffset.y);
    b.bbox.x1 = b.bbox.x0 + w;
    b.bbox.y1 = b.bbox.y0 + h;
    renderAllCanvases();
  });

  el.interactiveCanvas.addEventListener('pointerup', () => {
    state.draggingBlock = null;
  });

  // Add manual block
  el.btnAddBlock.addEventListener('click', () => {
    if (!state.image) return;
    const w = state.image.naturalWidth || 600;
    const h = state.image.naturalHeight || 400;
    const newBlock = {
      id: `blk_manual_${Date.now()}`,
      text: 'Yangi matn',
      translatedText: 'Yangi tarjima',
      confidence: 100,
      bbox: {
        x0: Math.round(w * 0.25),
        y0: Math.round(h * 0.4),
        x1: Math.round(w * 0.75),
        y1: Math.round(h * 0.52)
      },
      visible: true,
      fontFamily: 'Inter, sans-serif',
      fontSizeMode: 'auto',
      fontSize: 24,
      textColor: '#ffffff',
      bgColor: '#0f172a',
      bgOpacity: 0.9,
      align: 'center',
      bold: true
    };
    state.blocks.push(newBlock);
    state.selectedBlockId = newBlock.id;
    switchViewMode('translated');
    renderBlocksList();
    renderAllCanvases();
  });

  // Style editor controls
  function updateSelectedBlock(mutator) {
    const block = state.blocks.find((b) => b.id === state.selectedBlockId);
    if (!block) return;
    mutator(block);
    renderAllCanvases();
  }

  el.btnCloseStyle.addEventListener('click', () => {
    state.selectedBlockId = null;
    renderBlocksList();
    renderAllCanvases();
  });
  el.styleFontFamily.addEventListener('change', (e) => updateSelectedBlock((b) => { b.fontFamily = e.target.value; }));
  el.styleFontSizeMode.addEventListener('change', (e) => {
    el.manualFontSizeWrap.classList.toggle('hidden', e.target.value !== 'manual');
    updateSelectedBlock((b) => { b.fontSizeMode = e.target.value; });
  });
  el.styleFontSize.addEventListener('input', (e) => updateSelectedBlock((b) => { b.fontSize = Number(e.target.value) || 18; }));
  el.styleTextColor.addEventListener('input', (e) => updateSelectedBlock((b) => { b.textColor = e.target.value; }));
  el.btnAutoTextColor.addEventListener('click', () => updateSelectedBlock((b) => { b.textColor = null; }));
  el.styleBgColor.addEventListener('input', (e) => updateSelectedBlock((b) => { b.bgColor = e.target.value; }));
  el.btnAutoBgColor.addEventListener('click', () => updateSelectedBlock((b) => { b.bgColor = null; }));
  el.styleBgOpacity.addEventListener('input', (e) => {
    el.bgOpacityVal.textContent = `${e.target.value}%`;
    updateSelectedBlock((b) => { b.bgOpacity = Number(e.target.value) / 100; });
  });
  el.styleAlign.addEventListener('change', (e) => updateSelectedBlock((b) => { b.align = e.target.value; }));
  el.styleBold.addEventListener('change', (e) => updateSelectedBlock((b) => { b.bold = e.target.checked; }));

  // Zoom
  el.btnZoomIn.addEventListener('click', () => { state.zoom = Math.min(2.2, +(state.zoom + 0.15).toFixed(2)); applyZoom(); });
  el.btnZoomOut.addEventListener('click', () => { state.zoom = Math.max(0.4, +(state.zoom - 0.15).toFixed(2)); applyZoom(); });
  el.btnZoomReset.addEventListener('click', () => { state.zoom = 1; applyZoom(); });

  // Theme Toggle
  el.btnThemeToggle.addEventListener('click', () => {
    const html = document.documentElement;
    const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
  });

  // Init
  window.TranslatePicTranslator.fetchBackendConfig().then((cfg) => {
    el.providerText.textContent = cfg.providerLabel;
  });
})();
