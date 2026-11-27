/* ============================================================
   SMARTLINK GLOBAL — form.js (COMPLET)
   ------------------------------------------------------------
   Version complète incluant :
     • Partie 1/2 : validation, anti-spam, AJAX, formulaire simple
     • Partie 2/2 : formulaire multi-étapes (devis), recherche FAQ,
                    accordéon FAQ, initialisation globale

   ⚠️ NE PAS COUPER CE FICHIER. Il doit être collé intégralement.
   ============================================================ */

(() => {
  'use strict';

  if (window.__slgFormLoaded) return;
  window.__slgFormLoaded = true;

  /* ============================================================
     1. CONFIGURATION
     ============================================================ */

  const FORM_ENDPOINT = 'assets/php/send-mail.php';
  const THANK_YOU_URL = 'merci.html';

  const LIMITS = {
    name: 80,
    email: 120,
    phone: 20,
    company: 120,
    subject: 150,
    message: 2000,
    honeyField: 'website',
    minFillTime: 2000
  };

  const PHONE_MALI_RE = /^\+223[0-9]{8}$/;
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  /* ============================================================
     2. UTILITAIRES
     ============================================================ */

  const utils = window.slg?.utils || {};
  const $  = utils.$  || ((sel, ctx = document) => ctx.querySelector(sel));
  const $$ = utils.$$ || ((sel, ctx = document) => Array.from(ctx.querySelectorAll(sel)));

  const normalizePhone = (raw) => {
    if (!raw) return '';
    let s = String(raw).replace(/[^\d+]/g, '');
    if (s.startsWith('00223')) s = '+' + s.slice(2);
    if (!s.startsWith('+223')) {
      if (/^[0-9]{8}$/.test(s)) s = '+223' + s;
    }
    return s;
  };

  const isValidEmail = (email) => EMAIL_RE.test(String(email || '').trim());
  const isValidPhone = (phone) => PHONE_MALI_RE.test(normalizePhone(phone));

  const sanitize = (str, maxLen) => {
    if (str == null) return '';
    let s = String(str)
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim();
    if (maxLen && s.length > maxLen) s = s.slice(0, maxLen);
    return s;
  };

  /* ============================================================
     3. ANTI-SPAM
     ============================================================ */

  const installAntiSpam = (form) => {
    if (!form.querySelector(`[name="${LIMITS.honeyField}"]`)) {
      const honey = document.createElement('input');
      honey.type = 'text';
      honey.name = LIMITS.honeyField;
      honey.tabIndex = -1;
      honey.autocomplete = 'off';
      honey.setAttribute('aria-hidden', 'true');
      honey.style.cssText =
        'position:absolute!important;left:-9999px!important;' +
        'top:-9999px!important;width:1px;height:1px;opacity:0;pointer-events:none;';
      form.appendChild(honey);
    }

    if (!form.querySelector('[name="slg_ts"]')) {
      const ts = document.createElement('input');
      ts.type = 'hidden';
      ts.name = 'slg_ts';
      ts.value = String(Date.now());
      form.appendChild(ts);
    }
  };

  const passAntiSpam = (form) => {
    const honey = form.querySelector(`[name="${LIMITS.honeyField}"]`);
    if (honey && honey.value.trim() !== '') return false;

    const ts = form.querySelector('[name="slg_ts"]');
    if (ts) {
      const elapsed = Date.now() - parseInt(ts.value, 10);
      if (elapsed < LIMITS.minFillTime) return false;
    }

    const key = 'slg_form_last_submit';
    try {
      const last = parseInt(localStorage.getItem(key) || '0', 10);
      if (last && Date.now() - last < 60000) return false;
    } catch { /* ignore */ }

    return true;
  };

  const markSubmitTime = () => {
    try {
      localStorage.setItem('slg_form_last_submit', String(Date.now()));
    } catch { /* ignore */ }
  };

  /* ============================================================
     4. GESTION DES ERREURS DE CHAMP
     ============================================================ */

  const setFieldError = (field, message) => {
    field.classList.add('is-invalid');
    field.setAttribute('aria-invalid', 'true');
    const group = field.closest('.slg-form__group');
    if (group) {
      const errEl = group.querySelector('.slg-form__error');
      if (errEl) {
        errEl.textContent = message;
        group.classList.add('has-error');
        field.setAttribute('aria-describedby', errEl.id || '');
      }
    }
  };

  const clearFieldError = (field) => {
    field.classList.remove('is-invalid');
    field.removeAttribute('aria-invalid');
    const group = field.closest('.slg-form__group');
    if (group) {
      group.classList.remove('has-error');
      const errEl = group.querySelector('.slg-form__error');
      if (errEl) errEl.textContent = '';
    }
  };

  /* ============================================================
     5. VALIDATION
     ============================================================ */

  const validateField = (field) => {
    const value = field.value;
    const type = field.dataset.slgValidate || field.type;

    if (!field.required && !value) {
      clearFieldError(field);
      return true;
    }

    if (field.required && !String(value).trim()) {
      setFieldError(field, 'Ce champ est obligatoire.');
      return false;
    }

    switch (type) {
      case 'email':
        if (!isValidEmail(value)) {
          setFieldError(field, 'Adresse email invalide.');
          return false;
        }
        break;

      case 'phone':
        if (!isValidPhone(value)) {
          setFieldError(field, 'Numéro invalide (format : +223 78 00 00 00).');
          return false;
        }
        break;

      case 'name':
        if (String(value).trim().length < 2) {
          setFieldError(field, 'Entrez un nom d\'au moins 2 caractères.');
          return false;
        }
        break;

      case 'message':
        if (String(value).trim().length < 10) {
          setFieldError(field, 'Votre message doit contenir au moins 10 caractères.');
          return false;
        }
        break;

      default:
        break;
    }

    const max = LIMITS[type] || LIMITS.message;
    if (String(value).length > max) {
      setFieldError(field, `Maximum ${max} caractères.`);
      return false;
    }

    clearFieldError(field);
    return true;
  };

  const validateForm = (form) => {
    const fields = $$('[data-slg-validate], input[required], textarea[required], select[required]', form);
    let firstInvalid = null;
    let ok = true;

    fields.forEach((field) => {
      if (!validateField(field)) {
        ok = false;
        if (!firstInvalid) firstInvalid = field;
      }
    });

    const groups = $$('[data-slg-required-group]', form);
    groups.forEach((group) => {
      const name = group.dataset.slgRequiredGroup;
      const checked = form.querySelector(`[name="${name}"]:checked`);
      if (!checked) {
        ok = false;
        group.classList.add('has-error');
        const errEl = group.querySelector('.slg-form__error');
        if (errEl) errEl.textContent = 'Veuillez cocher au moins une option.';
      } else {
        group.classList.remove('has-error');
        const errEl = group.querySelector('.slg-form__error');
        if (errEl) errEl.textContent = '';
      }
    });

    if (firstInvalid) {
      firstInvalid.focus({ preventScroll: false });
      firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    return ok;
  };

  /* ============================================================
     6. ÉTATS DU FORMULAIRE
     ============================================================ */

  const setFormState = (form, state, message) => {
    const submitBtns = $$('[type="submit"]', form);
    submitBtns.forEach((btn) => {
      btn.disabled = state === 'loading';
      if (state === 'loading') {
        btn.dataset.slgOriginalLabel = btn.innerHTML;
        btn.innerHTML = '<span class="slg-spin" aria-hidden="true"></span> Envoi en cours…';
      } else if (btn.dataset.slgOriginalLabel) {
        btn.innerHTML = btn.dataset.slgOriginalLabel;
      }
    });

    let globalMsg = form.querySelector('.slg-form__global-msg');
    if (!globalMsg) {
      globalMsg = document.createElement('div');
      globalMsg.className = 'slg-form__global-msg';
      globalMsg.setAttribute('role', 'alert');
      globalMsg.setAttribute('aria-live', 'polite');
      form.appendChild(globalMsg);
    }

    if (state === 'error' && message) {
      globalMsg.textContent = message;
      globalMsg.classList.add('slg-form__global-msg--error', 'slg-shake');
      setTimeout(() => globalMsg.classList.remove('slg-shake'), 500);
    } else if (state === 'success') {
      globalMsg.textContent = 'Message envoyé. Redirection…';
      globalMsg.classList.remove('slg-form__global-msg--error');
    } else {
      globalMsg.textContent = '';
      globalMsg.classList.remove('slg-form__global-msg--error');
    }
  };

  /* ============================================================
     7. ENVOI AJAX
     ============================================================ */

  const submitForm = async (form) => {
    if (!validateForm(form)) return;

    if (!passAntiSpam(form)) {
      setFormState(form, 'error', 'Protection anti-spam : veuillez patienter avant de renvoyer.');
      return;
    }

    const formData = new FormData(form);
    const payload = {};
    for (const [key, value] of formData.entries()) {
      if (key === LIMITS.honeyField) continue;
      if (key === 'slg_ts') continue;
      payload[key] = sanitize(value, LIMITS.message + 500);
    }

    setFormState(form, 'loading');

    try {
      const response = await fetch(FORM_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      markSubmitTime();
      setFormState(form, 'success');

      setTimeout(() => {
        window.location.href = THANK_YOU_URL;
      }, 900);
    } catch (err) {
      console.error('[SmartLink] Erreur envoi formulaire :', err);
      setFormState(form, 'error',
        'Une erreur est survenue. Vérifiez votre connexion ou appelez-nous au +223 78 80 87 87.'
      );
    }
  };

  /* ============================================================
     8. FORMULAIRE SIMPLE
     ============================================================ */

  const initSimpleForm = (form) => {
    if (form.dataset.slgFormInit === 'done') return;
    form.dataset.slgFormInit = 'done';

    installAntiSpam(form);

    $$('[data-slg-validate], input[required], textarea[required], select[required]', form)
      .forEach((field) => {
        field.addEventListener('blur', () => validateField(field));
        field.addEventListener('input', () => {
          if (field.classList.contains('is-invalid')) clearFieldError(field);
        });
      });

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      submitForm(form);
    });
  };

  /* ============================================================
     9. FORMULAIRE MULTI-ÉTAPES (DEVIS) — PARTIE 2/2
     ============================================================ */

  const initMultistepForm = (form) => {
    if (form.dataset.slgMultistepInit === 'done') return;
    form.dataset.slgMultistepInit = 'done';

    const panels = $$('[data-step]', form);
    const indicators = $$('.slg-steps__item', form);
    const prevBtn = $('[data-step-prev]', form);
    const nextBtn = $('[data-step-next]', form);
    const submitBtn = $('[data-step-submit]', form);

    if (panels.length === 0) return;

    let currentStep = 1;
    const totalSteps = panels.length;

    const updateUI = () => {
      panels.forEach((panel) => {
        panel.classList.toggle(
          'is-active',
          parseInt(panel.dataset.step, 10) === currentStep
        );
      });

      indicators.forEach((ind, idx) => {
        ind.classList.toggle('is-active', idx + 1 === currentStep);
        ind.classList.toggle('is-done', idx + 1 < currentStep);
      });

      if (prevBtn) prevBtn.style.visibility = currentStep > 1 ? 'visible' : 'hidden';
      if (nextBtn) nextBtn.hidden = currentStep >= totalSteps;
      if (submitBtn) submitBtn.hidden = currentStep < totalSteps;

      const activePanel = panels[currentStep - 1];
      const firstField = activePanel.querySelector(
        'input:not([type="hidden"]), select, textarea'
      );
      if (firstField) {
        setTimeout(() => firstField.focus({ preventScroll: true }), 250);
      }
    };

    const validateCurrentStep = () => {
      const activePanel = panels[currentStep - 1];
      if (!activePanel) return true;

      const fields = $$(
        '[data-slg-validate], input[required], textarea[required], select[required]',
        activePanel
      );

      let ok = true;
      let firstInvalid = null;

      fields.forEach((field) => {
        if (!field.checkValidity()) {
          field.classList.add('is-invalid');
          ok = false;
          if (!firstInvalid) firstInvalid = field;
        } else {
          field.classList.remove('is-invalid');
        }
      });

      const groups = $$('[data-slg-required-group]', activePanel);
      groups.forEach((group) => {
        const name = group.dataset.slgRequiredGroup;
        const checked = activePanel.querySelector(`[name="${name}"]:checked`);
        if (!checked) {
          ok = false;
          group.classList.add('has-error');
          const errEl = group.querySelector('.slg-form__error');
          if (errEl) errEl.textContent = 'Veuillez cocher au moins une option.';
        } else {
          group.classList.remove('has-error');
        }
      });

      if (firstInvalid) {
        firstInvalid.focus();
        firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      return ok;
    };

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (!validateCurrentStep()) return;
        if (currentStep < totalSteps) {
          currentStep++;
          updateUI();
        }
      });
    }

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (currentStep > 1) {
          currentStep--;
          updateUI();
        }
      });
    }

    form.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && ev.target.tagName !== 'TEXTAREA') {
        ev.preventDefault();
        if (currentStep < totalSteps && nextBtn) {
          nextBtn.click();
        } else if (currentStep === totalSteps && submitBtn) {
          submitBtn.click();
        }
      }
    });

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();

      if (!validateForm(form)) {
        setFormState(form, 'error', 'Certains champs sont invalides. Vérifiez les étapes précédentes.');
        const invalid = form.querySelector('.is-invalid');
        if (invalid) {
          const parentStep = invalid.closest('[data-step]');
          if (parentStep) {
            currentStep = parseInt(parentStep.dataset.step, 10);
            updateUI();
          }
        }
        return;
      }

      submitForm(form);
    });

    updateUI();
  };

  /* ============================================================
     10. RECHERCHE FAQ
     ============================================================ */

  const normalizeText = (s) => {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const initFAQSearch = () => {
    const searchInput = $('#slg-faq-search');
    if (!searchInput) return;

    const items = $$('.slg-accordion__item');
    const noResults = $('#slg-faq-no-results');

    if (items.length === 0) return;

    const indexed = items.map((item) => {
      const q = item.dataset.slgQuestion || item.textContent;
      const a = item.dataset.slgAnswer || '';
      return {
        el: item,
        search: normalizeText(`${q} ${a}`)
      };
    });

    const filter = () => {
      const term = normalizeText(searchInput.value);
      let visibleCount = 0;

      indexed.forEach(({ el, search }) => {
        const match = !term || search.includes(term);
        el.style.display = match ? '' : 'none';
        if (match) visibleCount++;
      });

      if (noResults) {
        noResults.classList.toggle('is-visible', visibleCount === 0);
        noResults.hidden = visibleCount > 0;
      }
    };

    searchInput.addEventListener('input', filter);
    searchInput.addEventListener('search', filter);
  };

  /* ============================================================
     11. ACCORDÉON (FAQ + solutions) — CORRIGÉ
     ============================================================ */

  const initAccordions = () => {
    const triggers = $$('.slg-accordion__trigger');
    if (triggers.length === 0) return;

    triggers.forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const expanded = trigger.getAttribute('aria-expanded') === 'true';
        const panelId = trigger.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;

        // Si mode "single", fermer les autres
        const group = trigger.closest('.slg-accordion');
        if (group && group.dataset.slgAccordion === 'single') {
          $$('.slg-accordion__trigger', group).forEach((other) => {
            if (other === trigger) return;
            other.setAttribute('aria-expanded', 'false');
            const otherPanelId = other.getAttribute('aria-controls');
            const otherPanel = otherPanelId ? document.getElementById(otherPanelId) : null;
            if (otherPanel) {
              otherPanel.style.maxHeight = '0px';
            }
          });
        }

        // Basculer l'état courant
        if (expanded) {
          trigger.setAttribute('aria-expanded', 'false');
          if (panel) panel.style.maxHeight = '0px';
        } else {
          trigger.setAttribute('aria-expanded', 'true');
          if (panel) {
            panel.style.maxHeight = panel.scrollHeight + 'px';
          }
        }
      });
    });

    // Recaler la hauteur des panels ouverts au resize
    window.addEventListener('resize', () => {
      $$('.slg-accordion__trigger[aria-expanded="true"]').forEach((trigger) => {
        const panelId = trigger.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        if (panel) panel.style.maxHeight = panel.scrollHeight + 'px';
      });
    });
  };

  /* ============================================================
     12. INITIALISATION GLOBALE
     ============================================================ */

  const init = () => {
    // Formulaires simples (contact, mini-formulaire accueil)
    $$('form.slg-form[data-slg-ajax="true"]').forEach((form) => {
      if (form.dataset.slgMultistep === 'true') return;
      initSimpleForm(form);
    });

    // Formulaires multi-étapes (devis)
    $$('form.slg-form[data-slg-multistep="true"]').forEach(initMultistepForm);

    // Recherche FAQ
    initFAQSearch();

    // Accordéons (FAQ, solutions)
    initAccordions();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  /* ============================================================
     13. API PUBLIQUE
     ============================================================ */

  window.slg = window.slg || {};
  window.slg.form = {
    normalizePhone,
    isValidEmail,
    isValidPhone,
    sanitize,
    validateField,
    validateForm,
    setFieldError,
    clearFieldError,
    setFormState,
    submitForm,
    initSimpleForm,
    initMultistepForm,
    initFAQSearch,
    initAccordions,
    FORM_ENDPOINT,
    THANK_YOU_URL,
    LIMITS
  };
})();