(() => {
  const PUSH_VW = [0, 4.6, 3.3, 2.1, 1.0];
  const OPEN_TO_VIEW_MS = 620;
  const CLOSE_MS = 520;

  function pushFor(index, hot) {
    if (hot === null || index === hot) return '0vw';
    const step = PUSH_VW[Math.min(Math.abs(index - hot), PUSH_VW.length - 1)];
    return `calc(${index < hot ? -step : step}vw * var(--push-scale, 1))`;
  }

  function initSnugRack(stage) {
    if (stage.dataset.snugInitialized === 'true') return;
    stage.dataset.snugInitialized = 'true';

    const dataScript = stage.querySelector('[data-snug-data]');
    if (!dataScript) return;

    let payload;
    try {
      payload = JSON.parse(dataScript.textContent);
    } catch (error) {
      console.error('Invalid snug rack JSON:', error);
      return;
    }

    const products = payload.products || {};
    const productOrder = payload.productOrder || [];
    const slots = payload.slots || [];
    if (!slots.length) return;

    const headerEl = stage.querySelector('[data-snug-header]');
    const logoBtn = stage.querySelector('[data-snug-logo]');
    const rackEl = stage.querySelector('[data-snug-rack]');
    const slotButtons = Array.from(stage.querySelectorAll('[data-snug-slot]'));
    const hoverUiEl = stage.querySelector('[data-snug-hover-ui]');
    const labelEl = stage.querySelector('[data-snug-label]');
    const rackCtaBtn = stage.querySelector('[data-snug-rack-cta]');

    const productEl = stage.querySelector('[data-snug-product]');
    const closeBtn = stage.querySelector('[data-snug-close]');
    const garmentStageEl = stage.querySelector('[data-snug-garment-stage]');
    const tagsEl = stage.querySelector('[data-snug-tags]');
    const titleEl = stage.querySelector('[data-snug-title]');
    const sideBtns = Array.from(stage.querySelectorAll('[data-snug-side]'));
    const availabilityLink = stage.querySelector('[data-snug-availability]');
    const prevBtn = stage.querySelector('[data-snug-prev]');
    const nextBtn = stage.querySelector('[data-snug-next]');

    let phase = 'browse';
    let hot = null;
    let selection = null;
    let side = 'front';
    let isSideFlip = false;
    let currentImgKey = '';
    let timers = [];

    const getColorway = (productId, colorId) => {
      const item = products[productId];
      if (!item || !item.colorways?.length) return null;
      return item.colorways.find((c) => c.id === colorId) || item.colorways[0];
    };

    const colorwayImage = (colorway, currentSide) => {
      if (!colorway) return '';
      return currentSide === 'back' && colorway.back ? colorway.back : colorway.front;
    };

    const clearTimers = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const after = (delay, fn) => {
      timers.push(window.setTimeout(fn, delay));
    };

    const renderRack = () => {
      const interactive = phase === 'browse';
      const rackState = phase === 'browse' ? 'idle' : phase === 'viewing' ? 'away' : 'peek';

      rackEl.classList.toggle('is-peek', rackState === 'peek');
      rackEl.classList.toggle('is-away', rackState === 'away');
      rackEl.toggleAttribute('aria-hidden', !interactive);
      rackEl.inert = !interactive;

      if (headerEl) {
        headerEl.setAttribute('data-hidden', String(phase === 'opening' || phase === 'viewing'));
      }

      slotButtons.forEach((btn, index) => {
        const slot = slots[index];
        const colorway = getColorway(slot.productId, slot.colorId);
        const isHot = hot === index && interactive;

        if (isHot) {
          btn.setAttribute('data-hot', 'true');
        } else {
          btn.removeAttribute('data-hot');
        }
        btn.style.setProperty('--push', pushFor(index, hot));

        const img = btn.querySelector('img');
        if (img && colorway) {
          const nextSrc = isHot ? colorway.front : slot.rest;
          if (img.getAttribute('src') !== nextSrc) {
            img.setAttribute('src', nextSrc);
          }
        }
      });

      const showHoverUi = hot !== null && interactive;
      if (hoverUiEl) {
        hoverUiEl.setAttribute('data-visible', String(showHoverUi));
      }
      if (rackCtaBtn) {
        rackCtaBtn.tabIndex = showHoverUi ? 0 : -1;
      }

      if (labelEl) {
        if (showHoverUi && slots[hot]) {
          const slot = slots[hot];
          const item = products[slot.productId];
          const colorway = getColorway(slot.productId, slot.colorId);
          const btnRect = slotButtons[hot].getBoundingClientRect();
          const stageRect = stage.getBoundingClientRect();
          const centerPct = ((btnRect.left - stageRect.left + btnRect.width / 2) / stageRect.width) * 100;
          labelEl.style.left = `${Math.min(86, Math.max(14, centerPct))}%`;
          labelEl.textContent = `${item.name} — ${colorway.nameSuffix}`;
          labelEl.hidden = false;
        } else {
          labelEl.hidden = true;
        }
      }
    };

    const renderGarmentStage = (product, colorway) => {
      if (!garmentStageEl) return;
      const nextKey = `${product.id}:${colorway.id}:${side}`;
      const nextSrc = colorwayImage(colorway, side);
      const nextAlt = `${product.name} — ${colorway.nameSuffix}${side === 'back' ? ', back view' : ''}`;

      if (nextKey === currentImgKey && garmentStageEl.querySelector('.snug-img--enter, .snug-img--flip-in')) {
        isSideFlip = false;
        return;
      }

      const flipMode = isSideFlip;
      isSideFlip = false;

      const existingEnter = garmentStageEl.querySelector('.snug-img--enter, .snug-img--flip-in');
      if (existingEnter) {
        const leaveImg = existingEnter.cloneNode(false);
        leaveImg.className = flipMode ? 'snug-img snug-img--flip-out' : 'snug-img snug-img--leave';
        leaveImg.alt = '';
        leaveImg.addEventListener('animationend', (e) => {
          if (e.animationName === 'snug-garment-out' || e.animationName === 'snug-flip-out') {
            leaveImg.remove();
          }
        });
        garmentStageEl.appendChild(leaveImg);
        existingEnter.remove();
      }

      const enterImg = document.createElement('img');
      enterImg.className = flipMode ? 'snug-img snug-img--flip-in' : 'snug-img snug-img--enter';
      enterImg.src = nextSrc;
      enterImg.alt = nextAlt;
      enterImg.width = 864;
      enterImg.height = 1152;
      enterImg.draggable = false;
      garmentStageEl.appendChild(enterImg);

      currentImgKey = nextKey;
    };

    const renderTags = (product, activeColorway) => {
      if (!tagsEl) return;
      tagsEl.innerHTML = '';
      if (!product.colorways || product.colorways.length <= 1) return;

      product.colorways.forEach((color, index) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'snug-tag';
        btn.style.setProperty('--i', String(index));
        btn.style.setProperty('--swatch', color.swatch);
        btn.style.setProperty('--tag-ink', color.ink);
        btn.setAttribute('aria-pressed', String(color.id === activeColorway.id));
        btn.setAttribute('aria-label', `Colour: ${color.nameSuffix}`);
        btn.innerHTML =
          '<span class="snug-tag__string" aria-hidden="true"></span>' +
          '<span class="snug-tag__body" aria-hidden="true">' +
          '<span class="snug-tag__hole"></span>' +
          `<span class="snug-tag__label">${color.label}</span>` +
          '</span>';
        btn.addEventListener('click', () => {
          if (!selection || phase === 'browse' || phase === 'closing') return;
          selection = { ...selection, colorId: color.id };
          renderProductView();
        });
        tagsEl.appendChild(btn);
      });
    };

    const renderProductView = () => {
      if (!productEl) return;
      const mounted = phase === 'opening' || phase === 'viewing' || phase === 'closing';
      const visible = phase === 'opening' || phase === 'viewing';

      productEl.hidden = !mounted;
      productEl.classList.toggle('is-on', visible);
      productEl.toggleAttribute('aria-hidden', !visible);
      productEl.inert = !visible;

      if (!mounted || !selection) return;

      const product = products[selection.productId];
      const colorway = getColorway(selection.productId, selection.colorId);
      if (!product || !colorway) return;

      productEl.setAttribute('aria-label', `${product.name} — ${colorway.nameSuffix}`);
      renderGarmentStage(product, colorway);
      renderTags(product, colorway);

      if (titleEl && titleEl.textContent !== product.title) {
        titleEl.textContent = product.title;
      }

      sideBtns.forEach((btn) => {
        const option = btn.getAttribute('data-snug-side');
        const active = option === side;
        btn.setAttribute('aria-pressed', String(active));
        if (active) {
          btn.setAttribute('data-active', 'true');
        } else {
          btn.removeAttribute('data-active');
        }
      });

      const targetUrl = colorway.url || product.url;
      if (availabilityLink && targetUrl) {
        availabilityLink.setAttribute('href', targetUrl);
      }
    };

    const setPhase = (next) => {
      phase = next;
      stage.setAttribute('data-phase', next);
      if (next !== 'browse') hot = null;
      renderRack();
      renderProductView();
    };

    const openProduct = (productId, colorId) => {
      if (phase !== 'browse') return;
      clearTimers();
      selection = { productId, colorId };
      side = 'front';
      currentImgKey = '';
      if (garmentStageEl) garmentStageEl.innerHTML = '';
      setPhase('opening');
      after(OPEN_TO_VIEW_MS, () => {
        if (phase === 'opening') setPhase('viewing');
      });
    };

    const closeProduct = () => {
      if (phase === 'browse' || phase === 'closing') return;
      clearTimers();
      setPhase('closing');
      after(CLOSE_MS, () => {
        if (phase !== 'closing') return;
        selection = null;
        side = 'front';
        currentImgKey = '';
        if (garmentStageEl) garmentStageEl.innerHTML = '';
        setPhase('browse');
      });
    };

    const stepProduct = (direction) => {
      if (!selection || phase === 'browse' || phase === 'closing' || !productOrder.length) return;
      const idx = productOrder.indexOf(selection.productId);
      const nextId = productOrder[(idx + direction + productOrder.length) % productOrder.length];
      selection = { productId: nextId, colorId: products[nextId].colorways[0].id };
      side = 'front';
      renderProductView();
    };

    slotButtons.forEach((btn, index) => {
      btn.addEventListener('pointerenter', (event) => {
        if (phase !== 'browse' || event.pointerType !== 'mouse') return;
        hot = index;
        renderRack();
      });

      btn.addEventListener('focus', () => {
        if (phase === 'browse' && btn.matches(':focus-visible')) {
          hot = index;
          renderRack();
        }
      });

      btn.addEventListener('click', (event) => {
        if (phase !== 'browse') return;
        if (event.detail === 0 || hot === index) {
          const slot = slots[index];
          openProduct(slot.productId, slot.colorId);
        } else {
          hot = index;
          renderRack();
        }
      });
    });

    rackEl?.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse' && hot !== null) {
        hot = null;
        renderRack();
      }
    });

    rackEl?.addEventListener('focusout', (event) => {
      if (!rackEl.contains(event.relatedTarget) && hot !== null) {
        hot = null;
        renderRack();
      }
    });

    rackCtaBtn?.addEventListener('click', () => {
      if (phase === 'browse' && hot !== null && slots[hot]) {
        openProduct(slots[hot].productId, slots[hot].colorId);
      }
    });

    logoBtn?.addEventListener('click', () => {
      if (phase === 'opening' || phase === 'viewing') closeProduct();
    });

    closeBtn?.addEventListener('click', closeProduct);
    prevBtn?.addEventListener('click', () => stepProduct(-1));
    nextBtn?.addEventListener('click', () => stepProduct(1));

    sideBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSide = btn.getAttribute('data-snug-side');
        if (!nextSide || nextSide === side) return;
        side = nextSide;
        isSideFlip = true;
        renderProductView();
      });
    });

    window.addEventListener('keydown', (event) => {
      if (phase !== 'opening' && phase !== 'viewing') return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeProduct();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepProduct(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepProduct(1);
      }
    });

    renderRack();
    renderProductView();
  }

  function initAll() {
    document.querySelectorAll('[data-snug-stage]').forEach(initSnugRack);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }

  document.addEventListener('shopify:section:load', initAll);
})();

