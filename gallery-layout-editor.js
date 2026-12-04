(() => {
  const config = window.MEMORIES_SUPABASE_CONFIG || {};
  const supabaseUrl = typeof config.url === 'string' ? config.url.trim().replace(/\/+$/, '') : '';
  const anonKey = typeof config.anonKey === 'string' ? config.anonKey.trim() : '';
  const configured = /^https:\/\/[a-z0-9.-]+$/i.test(supabaseUrl) && anonKey.length > 0;
  const gallery = document.querySelector('.gallery');
  const filterButtons = [...document.querySelectorAll('.filter-btn')];
  const editorToggle = document.getElementById('galleryLayoutToggle');
  const editorPanel = document.getElementById('galleryLayoutPanel');
  const setupNotice = document.getElementById('galleryLayoutSetup');
  const loginForm = document.getElementById('galleryLayoutLogin');
  const editorActions = document.getElementById('galleryLayoutActions');
  const editorHint = document.getElementById('galleryLayoutHint');
  const status = document.getElementById('galleryLayoutStatus');
  const saveButton = document.getElementById('saveGalleryLayout');
  const logoutButton = document.getElementById('logoutGalleryLayout');
  const sessionStorageKey = 'memories-gallery-layout-session';

  if (!gallery || !filterButtons.length || !editorToggle || !editorPanel || !setupNotice ||
      !loginForm || !editorActions || !editorHint || !status || !saveButton || !logoutButton) {
    console.error('[GALLERY_LAYOUT] Elemen editor galeri tidak lengkap.');
    return;
  }

  const editableCategories = new Set();
  const categoryOrders = new Map();
  let session = null;
  let isAuthorizedEditor = false;
  let draggedItem = null;
  let initializationStarted = false;

  const setStatus = (message, kind = '') => {
    status.textContent = message;
    status.classList.toggle('is-error', kind === 'error');
    status.classList.toggle('is-success', kind === 'success');
  };

  const isEditorCategory = category => Boolean(category && category !== 'all' && editableCategories.has(category));

  const activeCategory = () => document.querySelector('.filter-btn.active')?.dataset.filter || 'all';

  const categoryLabel = category =>
    filterButtons.find(button => button.dataset.filter === category)?.textContent.trim() || category;

  const request = async (path, { method = 'GET', token = '', body, prefer = '' } = {}) => {
    const headers = { apikey: anonKey };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (prefer) headers.Prefer = prefer;

    const response = await fetch(`${supabaseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store'
    });
    const responseText = await response.text();
    let responseBody = null;
    if (responseText) {
      try {
        responseBody = JSON.parse(responseText);
      } catch {
        throw new Error('Supabase mengirim respons yang tidak dapat dibaca.');
      }
    }

    if (!response.ok) {
      const message = responseBody?.msg || responseBody?.message ||
        responseBody?.error_description || responseBody?.error;
      throw new Error(message || `Permintaan Supabase gagal (${response.status}).`);
    }
    return responseBody;
  };

  const saveSession = nextSession => {
    session = nextSession;
    sessionStorage.setItem(sessionStorageKey, JSON.stringify(nextSession));
  };

  const clearSession = () => {
    session = null;
    isAuthorizedEditor = false;
    sessionStorage.removeItem(sessionStorageKey);
    loginForm.hidden = !configured;
    editorActions.hidden = true;
    refreshEditingState();
  };

  const readStoredSession = () => {
    const value = sessionStorage.getItem(sessionStorageKey);
    if (!value) return null;
    try {
      return JSON.parse(value);
    } catch (error) {
      console.warn('[GALLERY_LAYOUT] Sesi editor tersimpan tidak valid:', error);
      sessionStorage.removeItem(sessionStorageKey);
      return null;
    }
  };

  const readAuthCallback = () => {
    if (!window.location.hash) return null;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const errorMessage = params.get('error_description') || params.get('error');
    if (errorMessage) {
      window.history.replaceState(null, document.title, `${window.location.pathname}${window.location.search}`);
      setStatus(`Tautan masuk gagal: ${errorMessage}`, 'error');
      return null;
    }

    const accessToken = params.get('access_token');
    if (!accessToken) return null;
    const expiresIn = Number(params.get('expires_in')) || 3600;
    const nextSession = {
      access_token: accessToken,
      refresh_token: params.get('refresh_token') || '',
      expires_at: Number(params.get('expires_at')) || Math.floor(Date.now() / 1000) + expiresIn
    };
    window.history.replaceState(null, document.title, `${window.location.pathname}${window.location.search}`);
    return nextSession;
  };

  const refreshSession = async () => {
    if (!session?.access_token) throw new Error('Sesi editor tidak tersedia. Masuk kembali.');
    if (!session.refresh_token) return session;
    if (!session.expires_at || session.expires_at * 1000 > Date.now() + 60_000) return session;

    const refreshed = await request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: session.refresh_token }
    });
    const nextSession = {
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token,
      expires_at: Number(refreshed.expires_at) || Math.floor(Date.now() / 1000) + Number(refreshed.expires_in || 3600)
    };
    saveSession(nextSession);
    return nextSession;
  };

  const verifyEditorAccess = async () => {
    const activeSession = await refreshSession();
    const user = await request('/auth/v1/user', { token: activeSession.access_token });
    const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!email) throw new Error('Email akun Supabase tidak tersedia.');

    const allowlistPath = `/rest/v1/gallery_layout_editors?select=email&email=eq.${encodeURIComponent(email)}`;
    const allowedEditors = await request(allowlistPath, { token: activeSession.access_token });
    if (!Array.isArray(allowedEditors) || !allowedEditors.some(editor => editor.email === email)) {
      throw new Error('Akun ini belum diberi akses editor oleh pemilik situs.');
    }
    return { ...activeSession, email };
  };

  const getMediaSource = item => {
    const image = item.querySelector('img');
    if (image) return image.getAttribute('src') || '';
    const source = item.querySelector('video source');
    if (source) return source.getAttribute('src') || '';
    const video = item.querySelector('video');
    if (video) return video.getAttribute('src') || '';
    const frame = item.querySelector('iframe');
    return frame?.getAttribute('src') || '';
  };

  const registerGalleryItems = () => {
    const occurrences = new Map();
    const items = [...gallery.querySelectorAll('.item')];
    const categories = [...new Set(items.map(item => item.dataset.category).filter(Boolean))];
    categories.forEach(category => editableCategories.add(category));

    items.forEach((item, index) => {
      const category = item.dataset.category || 'uncategorized';
      const source = getMediaSource(item) || `item-${index}`;
      const baseId = `${category}|${source}`;
      const occurrence = occurrences.get(baseId) || 0;
      occurrences.set(baseId, occurrence + 1);
      item.dataset.layoutId = `${baseId}|${occurrence}`;
      item.dataset.layoutPosition = String(index);
      item.style.order = String(index);
    });

    categories.forEach(category => {
      applyCategoryOrder(category, items
        .filter(item => item.dataset.category === category)
        .map(item => item.dataset.layoutId));
    });
  };

  const categoryItems = category =>
    [...gallery.querySelectorAll('.item')].filter(item => item.dataset.category === category);

  const applyCategoryOrder = (category, requestedOrder) => {
    const items = categoryItems(category);
    const byId = new Map(items.map(item => [item.dataset.layoutId, item]));
    const requestedIds = Array.isArray(requestedOrder) ? requestedOrder : [];
    const orderedIds = requestedIds.filter((id, index) => byId.has(id) && requestedIds.indexOf(id) === index);
    items.forEach(item => {
      if (!orderedIds.includes(item.dataset.layoutId)) orderedIds.push(item.dataset.layoutId);
    });

    categoryOrders.set(category, orderedIds);
    const positions = items
      .map(item => Number(item.dataset.layoutPosition))
      .sort((left, right) => left - right);
    orderedIds.forEach((id, index) => {
      const item = byId.get(id);
      if (item) item.style.order = String(positions[index] ?? index);
    });
  };

  const moveItem = (item, direction) => {
    const category = activeCategory();
    if (!isAuthorizedEditor || item.dataset.category !== category) return;

    const order = [...(categoryOrders.get(category) || [])];
    const currentIndex = order.indexOf(item.dataset.layoutId);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= order.length) return;

    [order[currentIndex], order[targetIndex]] = [order[targetIndex], order[currentIndex]];
    applyCategoryOrder(category, order);
    updateMoveControls(category);
    editorHint.textContent = `Urutan ${categoryLabel(category)} berubah. Simpan untuk menerapkannya ke semua pengunjung.`;
  };

  const createMoveControls = item => {
    const controls = document.createElement('div');
    controls.className = 'gallery-layout-item-controls';
    controls.hidden = true;

    [
      { direction: -1, label: 'Geser foto ke atas', text: '↑' },
      { direction: 1, label: 'Geser foto ke bawah', text: '↓' }
    ].forEach(({ direction, label, text }) => {
      const button = document.createElement('button');
      button.className = 'gallery-layout-move-button';
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.textContent = text;
      button.addEventListener('click', event => {
        event.preventDefault();
        event.stopPropagation();
        moveItem(item, direction);
      });
      button.addEventListener('keydown', event => event.stopPropagation());
      controls.appendChild(button);
    });

    item.appendChild(controls);
    return controls;
  };

  const updateMoveControls = category => {
    const touchInput = window.matchMedia('(pointer: coarse)').matches;
    const hasSortableItems = isEditorCategory(category) && categoryItems(category).length > 0;
    const items = [...gallery.querySelectorAll('.item')];
    items.forEach(item => {
      const sortable = isAuthorizedEditor && hasSortableItems && item.dataset.category === category;
      let controls = item.querySelector('.gallery-layout-item-controls');
      if (!controls && sortable) controls = createMoveControls(item);
      if (!controls) return;

      controls.hidden = !sortable;
      item.draggable = sortable && !touchInput;
      if (!sortable) return;

      const order = categoryOrders.get(category) || [];
      const index = order.indexOf(item.dataset.layoutId);
      const [moveUpButton, moveDownButton] = controls.querySelectorAll('button');
      moveUpButton.disabled = index <= 0;
      moveDownButton.disabled = index < 0 || index >= order.length - 1;
    });
  };

  const refreshEditingState = () => {
    const category = activeCategory();
    const canEditCategory = isAuthorizedEditor && isEditorCategory(category) && categoryItems(category).length > 0;
    gallery.classList.toggle('is-layout-editing', canEditCategory);
    gallery.querySelectorAll('.item').forEach(item => {
      const sortable = canEditCategory && item.dataset.category === category;
      item.draggable = sortable && !window.matchMedia('(pointer: coarse)').matches;
      item.classList.toggle('layout-sortable', sortable);
    });
    updateMoveControls(category);
    saveButton.disabled = !canEditCategory;

    if (!isAuthorizedEditor) {
      editorHint.textContent = '';
    } else if (!isEditorCategory(category)) {
      editorHint.textContent = 'Pilih kategori tertentu, bukan Semua, untuk mengatur urutannya.';
    } else if (!categoryItems(category).length) {
      editorHint.textContent = 'Belum ada media pada kategori ini.';
    } else {
      editorHint.textContent = `Atur urutan ${categoryLabel(category)} dengan tombol panah${window.matchMedia('(pointer: coarse)').matches ? '' : ' atau seret kartunya'}, lalu simpan.`;
    }
  };

  const loadPublicOrders = async () => {
    const rows = await request('/rest/v1/gallery_layouts?select=category,item_order');
    if (!Array.isArray(rows)) throw new Error('Data urutan galeri dari Supabase tidak valid.');
    rows.forEach(row => {
      if (editableCategories.has(row.category) && Array.isArray(row.item_order)) {
        applyCategoryOrder(row.category, row.item_order.filter(id => typeof id === 'string'));
      }
    });
  };

  const initializeEditor = async () => {
    if (initializationStarted) return;
    initializationStarted = true;
    registerGalleryItems();
    const initializationErrors = [];
    if (configured) {
      try {
        await loadPublicOrders();
      } catch (error) {
        console.error('[GALLERY_LAYOUT] Gagal memuat urutan tersimpan:', error);
        initializationErrors.push(`Gagal memuat urutan tersimpan: ${error.message}`);
      }
    }
    refreshEditingState();

    const callbackSession = readAuthCallback();
    session = callbackSession || readStoredSession();
    if (session) {
      try {
        session = await verifyEditorAccess();
        saveSession(session);
        isAuthorizedEditor = true;
        loginForm.hidden = true;
        editorActions.hidden = false;
        setStatus(`Masuk sebagai ${session.email}.`, 'success');
      } catch (error) {
        clearSession();
        initializationErrors.push(error.message);
      }
    }
    refreshEditingState();
    if (initializationErrors.length) setStatus(initializationErrors.join(' '), 'error');
  };

  editorToggle.addEventListener('click', () => {
    editorPanel.hidden = !editorPanel.hidden;
    editorToggle.setAttribute('aria-expanded', String(!editorPanel.hidden));
    if (!editorPanel.hidden) editorPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!configured) {
      setStatus('Supabase belum dikonfigurasi.', 'error');
      return;
    }

    const email = new FormData(loginForm).get('email')?.toString().trim().toLowerCase();
    if (!email) {
      setStatus('Masukkan email akun editor.', 'error');
      return;
    }

    const submitButton = loginForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    setStatus('Mengirim tautan masuk...');
    try {
      const redirectTo = `${window.location.origin}${window.location.pathname}${window.location.search}`;
      const path = `/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`;
      await request(path, { method: 'POST', body: { email, create_user: false } });
      setStatus(`Tautan masuk dikirim ke ${email}. Buka tautan itu di perangkat ini untuk masuk.`, 'success');
    } catch (error) {
      setStatus(`Gagal mengirim tautan masuk: ${error.message}`, 'error');
    } finally {
      submitButton.disabled = false;
    }
  });

  saveButton.addEventListener('click', async () => {
    const category = activeCategory();
    if (!isAuthorizedEditor || !isEditorCategory(category)) {
      setStatus('Masuk sebagai editor dan pilih satu kategori terlebih dahulu.', 'error');
      return;
    }

    const order = categoryOrders.get(category) || [];
    if (!order.length) {
      setStatus('Tidak ada urutan media untuk disimpan pada kategori ini.', 'error');
      return;
    }

    saveButton.disabled = true;
    setStatus(`Menyimpan urutan kategori ${categoryLabel(category)}...`);
    try {
      session = await verifyEditorAccess();
      saveSession(session);
      await request('/rest/v1/gallery_layouts?on_conflict=category', {
        method: 'POST',
        token: session.access_token,
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: [{
          category,
          item_order: order,
          updated_at: new Date().toISOString()
        }]
      });
      setStatus(`Urutan kategori ${categoryLabel(category)} berhasil disimpan untuk semua pengunjung.`, 'success');
    } catch (error) {
      setStatus(`Gagal menyimpan urutan: ${error.message}`, 'error');
    } finally {
      refreshEditingState();
    }
  });

  logoutButton.addEventListener('click', async () => {
    const currentSession = session;
    clearSession();
    setStatus('Kamu sudah keluar dari editor.', 'success');
    if (!currentSession?.access_token || !configured) return;
    try {
      await request('/auth/v1/logout', { method: 'POST', token: currentSession.access_token });
    } catch (error) {
      console.error('[GALLERY_LAYOUT] Gagal menutup sesi Supabase:', error);
      setStatus(`Sesi lokal ditutup, tetapi Supabase gagal logout: ${error.message}`, 'error');
    }
  });

  filterButtons.forEach(button => {
    button.addEventListener('click', () => window.setTimeout(refreshEditingState, 0));
  });

  gallery.addEventListener('dragstart', event => {
    const item = event.target.closest('.item');
    if (!item || !item.draggable || item.dataset.category !== activeCategory()) {
      event.preventDefault();
      return;
    }
    draggedItem = item;
    item.classList.add('is-layout-dragging');
    event.dataTransfer?.setData('text/plain', item.dataset.layoutId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  });

  gallery.addEventListener('dragover', event => {
    const target = event.target.closest('.item');
    if (!draggedItem || !target || target === draggedItem ||
        target.dataset.category !== activeCategory() || !target.draggable) return;
    event.preventDefault();
    gallery.querySelectorAll('.is-layout-drop-target').forEach(item => item.classList.remove('is-layout-drop-target'));
    target.classList.add('is-layout-drop-target');
  });

  gallery.addEventListener('drop', event => {
    const target = event.target.closest('.item');
    if (!draggedItem || !target || target === draggedItem ||
        target.dataset.category !== activeCategory() || !target.draggable) return;
    event.preventDefault();

    const category = activeCategory();
    const order = [...(categoryOrders.get(category) || [])];
    const draggedId = draggedItem.dataset.layoutId;
    const targetId = target.dataset.layoutId;
    const targetBounds = target.getBoundingClientRect();
    const relativeY = event.clientY - targetBounds.top;
    const afterTarget = relativeY > targetBounds.height / 2 ||
      (Math.abs(relativeY - targetBounds.height / 2) < targetBounds.height * 0.2 &&
        event.clientX > targetBounds.left + targetBounds.width / 2);
    const withoutDragged = order.filter(id => id !== draggedId);
    let insertionIndex = withoutDragged.indexOf(targetId);
    if (afterTarget) insertionIndex += 1;
    withoutDragged.splice(insertionIndex, 0, draggedId);
    applyCategoryOrder(category, withoutDragged);
    editorHint.textContent = `Urutan ${categoryLabel(category)} berubah. Simpan untuk menerapkannya ke semua pengunjung.`;
  });

  gallery.addEventListener('dragend', () => {
    draggedItem = null;
    gallery.querySelectorAll('.is-layout-dragging, .is-layout-drop-target').forEach(item => {
      item.classList.remove('is-layout-dragging', 'is-layout-drop-target');
    });
  });

  gallery.addEventListener('keydown', event => {
    if (!isAuthorizedEditor || !gallery.classList.contains('is-layout-editing')) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const item = event.target.closest('.item');
    if (!item || item.dataset.category !== activeCategory()) return;

    const order = [...(categoryOrders.get(activeCategory()) || [])];
    const currentIndex = order.indexOf(item.dataset.layoutId);
    const direction = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= order.length) return;
    event.preventDefault();
    [order[currentIndex], order[targetIndex]] = [order[targetIndex], order[currentIndex]];
    applyCategoryOrder(activeCategory(), order);
    item.focus();
    editorHint.textContent = `Urutan ${categoryLabel(activeCategory())} berubah. Simpan untuk menerapkannya ke semua pengunjung.`;
  });

  if (!configured) {
    setupNotice.hidden = false;
    loginForm.hidden = true;
    setStatus('Editor susunan galeri belum terhubung ke Supabase.');
  } else {
    setupNotice.hidden = true;
  }

  window.addEventListener('gallery:items-loaded', () => {
    initializeEditor().catch(error => {
      console.error('[GALLERY_LAYOUT] Editor gagal diinisialisasi:', error);
      setStatus(`Editor gagal dimuat: ${error.message}`, 'error');
    });
  }, { once: true });
})();
