/* ============================================================
   SMARTLINK GLOBAL — main.js
   ------------------------------------------------------------
   Comportements fonctionnels de base, chargés sur TOUTES les pages.
   Ne dépend d'AUCUNE bibliothèque externe (vanilla ES6+).

   Responsabilités :
     • Masquage du loader à window.load (+ timeout de secours)
     • Header intelligent (scroll, hide/show, transparence)
     • Barre de progression du scroll
     • Bouton retour en haut avec cercle de progression SVG
     • Année dynamique du copyright
     • Menu offcanvas mobile (fermeture au clic)
     • Lien actif automatique (aria-current, is-active)
     • Détection prefers-reduced-motion (classe sur <html>)
     • Détection de GSAP pour fallback
   ============================================================ */

(() => {
  'use strict';

  /* ============================================================
     1. GARDE-FOUS GLOBAUX
     ============================================================ */

  // Empêche la double exécution si le script est inclus deux fois
  if (window.__slgMainLoaded) return;
  window.__slgMainLoaded = true;

  /* ============================================================
     2. UTILITAIRES
     ============================================================ */

  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  // Détection prefers-reduced-motion
  const prefersReducedMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Throttle par requestAnimationFrame (pour le scroll)
  const rafThrottle = (fn) => {
    let ticking = false;
    return (...args) => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        fn.apply(this, args);
        ticking = false;
      });
    };
  };

  // Débounce classique
  const debounce = (fn, wait = 150) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  };

  // Clamp
  const clamp = (val, min, max) => Math.min(Math.max(val, min), max);

  /* ============================================================
     3. PREFERS-REDUCED-MOTION (classe sur <html>)
     ------------------------------------------------------------
     Permet aux CSS et autres scripts de tester facilement
     document.documentElement.classList.contains('slg-reduced-motion')
     ============================================================ */

  const setReducedMotionClass = () => {
    document.documentElement.classList.toggle(
      'slg-reduced-motion',
      prefersReducedMotion()
    );
  };

  setReducedMotionClass();
  window
    .matchMedia('(prefers-reduced-motion: reduce)')
    .addEventListener('change', setReducedMotionClass);

  /* ============================================================
     4. LOADER — masquage après window.load
     ------------------------------------------------------------
     - Masqué en fondu quand TOUTES les ressources sont chargées.
     - Timeout de secours (3 s) si window.load traîne (réseau lent).
     - Respect de prefers-reduced-motion : masquage immédiat.
     ============================================================ */

  const initLoader = () => {
    const loader = $('#slg-loader');
    if (!loader) return;

    const hide = () => {
      loader.classList.add('is-hidden');
      // Retire l'élément du DOM après la transition (allège le DOM)
      setTimeout(() => loader.remove(), 600);
    };

    if (prefersReducedMotion()) {
      hide();
      return;
    }

    // Timeout de secours : jamais plus de 3 s de loader
    const fallback = setTimeout(hide, 3000);

    if (document.readyState === 'complete') {
      clearTimeout(fallback);
      hide();
    } else {
      window.addEventListener('load', () => {
        clearTimeout(fallback);
        hide();
      }, { once: true });
    }
  };

  /* ============================================================
     5. HEADER INTELLIGENT
     ------------------------------------------------------------
     - Fond transparent en haut de page (sur le hero).
     - Fond blanc + flou après 40 px de scroll (classe is-scrolled).
     - Cache le header quand on descend (> 300 px), réapparaît
       quand on remonte de 20 px ou plus.
     - Se désactive si le menu offcanvas est ouvert (pour ne pas
       faire disparaître le burger).
     ============================================================ */

  const initHeader = () => {
    const header = $('#slg-header');
    if (!header) return;

    let lastY = window.scrollY;
    const SCROLL_THRESHOLD = 40;
    const HIDE_THRESHOLD = 300;
    const SHOW_UP_DELTA = 20;

    const update = rafThrottle(() => {
      const y = window.scrollY;
      const goingDown = y > lastY;

      // 1) Fond blanc après le seuil
      if (y > SCROLL_THRESHOLD) {
        header.classList.add('is-scrolled');
        header.classList.remove('slg-header--transparent');
      } else {
        header.classList.remove('is-scrolled');
        // Sur la page d'accueil, la navbar est transparente en haut
        if (document.body.classList.contains('slg-page-home')) {
          header.classList.add('slg-header--transparent');
        }
      }

      // 2) Cache / réaffiche
      // Ne pas cacher si le menu offcanvas est ouvert
      const isMenuOpen = document.body.classList.contains('slg-menu-open');

      if (
        goingDown &&
        y > HIDE_THRESHOLD &&
        !isMenuOpen
      ) {
        header.classList.add('is-hidden');
      } else if (
        (!goingDown && lastY - y > SHOW_UP_DELTA) ||
        y < SCROLL_THRESHOLD
      ) {
        header.classList.remove('is-hidden');
      }

      lastY = y;
    });

    window.addEventListener('scroll', update, { passive: true });
    update(); // état initial
  };

  /* ============================================================
     6. BARRE DE PROGRESSION DU SCROLL
     ============================================================ */

  const initProgressBar = () => {
    const bar = $('#slg-progress-bar');
    if (!bar) return;

    const update = rafThrottle(() => {
      const docHeight = document.documentElement.scrollHeight;
      const winHeight = window.innerHeight;
      const scrollable = docHeight - winHeight;
      const percent = scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0;
      bar.style.width = clamp(percent, 0, 100) + '%';
    });

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', debounce(update, 200), { passive: true });
    update();
  };

  /* ============================================================
     7. BOUTON RETOUR EN HAUT (avec cercle de progression SVG)
     ============================================================ */

  const initBackToTop = () => {
    const btn = $('#slg-back-top');
    if (!btn) return;

    // Cercle SVG de progression
    const R = 22;
    const CIRC = 2 * Math.PI * R; // circonférence
    const ringSVG = `
      <svg class="slg-back-top__ring" viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="${R}" stroke-dasharray="${CIRC}" stroke-dashoffset="${CIRC}"/>
      </svg>
    `;
    btn.insertAdjacentHTML('afterbegin', ringSVG);
    const ringCircle = btn.querySelector('circle');

    const update = rafThrottle(() => {
      const y = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const percent = docHeight > 0 ? clamp(y / docHeight, 0, 1) : 0;

      // Apparition du bouton à partir de 400 px
      if (y > 400) {
        btn.classList.add('is-visible');
      } else {
        btn.classList.remove('is-visible');
      }

      // Progression du cercle (0 → 1)
      if (ringCircle) {
        ringCircle.style.strokeDashoffset = String(CIRC * (1 - percent));
      }
    });

    window.addEventListener('scroll', update, { passive: true });
    update();

    // Retour en haut (respecte prefers-reduced-motion)
    btn.addEventListener('click', () => {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      });
    });
  };

  /* ============================================================
     8. ANNÉE DYNAMIQUE DU COPYRIGHT
     ============================================================ */

  const initCopyrightYear = () => {
    const yearEl = $('#slg-year');
    if (!yearEl) return;
    yearEl.textContent = String(new Date().getFullYear());
  };

  /* ============================================================
     9. MENU OFFCANVAS MOBILE
     ------------------------------------------------------------
     - Ajoute une classe sur <body> quand le menu s'ouvre (utile
       pour bloquer le scroll et gérer l'accessibilité).
     - Ferme le menu au clic sur un lien interne.
     - Ne dépend pas de Bootstrap JS (garde-fou : si Bootstrap
       n'est pas chargé, le bouton ne fera rien, mais le site
       reste utilisable).
     ============================================================ */

  const initOffcanvasMenu = () => {
    const offcanvasEl = $('#slg-offcanvas');
    const burger = $('#slg-burger');
    if (!offcanvasEl || !burger) return;

    // Bloque/débloque le scroll du body
    const lockScroll = (lock) => {
      if (lock) {
        document.body.style.overflow = 'hidden';
        document.body.classList.add('slg-menu-open');
      } else {
        document.body.style.overflow = '';
        document.body.classList.remove('slg-menu-open');
      }
    };

    offcanvasEl.addEventListener('show.bs.offcanvas', () => {
      lockScroll(true);
      burger.setAttribute('aria-expanded', 'true');
    });

    offcanvasEl.addEventListener('hidden.bs.offcanvas', () => {
      lockScroll(false);
      burger.setAttribute('aria-expanded', 'false');
    });

    // Fermeture au clic sur un lien interne
    $$('a[href]', offcanvasEl).forEach((link) => {
      link.addEventListener('click', () => {
        const bs = window.bootstrap?.Offcanvas;
        if (bs) {
          const instance = bs.getInstance(offcanvasEl);
          if (instance) instance.hide();
        }
      });
    });
  };

  /* ============================================================
     10. LIEN ACTIF AUTOMATIQUE
     ------------------------------------------------------------
     Met à jour aria-current et la classe .is-active sur :
       - les liens de la navbar desktop
       - les liens du menu offcanvas
       - les liens du footer
     Basé sur l'URL courante (sans query string ni hash).
     ============================================================ */

  const initActiveLinks = () => {
    // Nettoie l'URL de la page courante
    const normalize = (href) => {
      try {
        const url = new URL(href, window.location.origin);
        let path = url.pathname;
        // Considère "/" et "/index.html" comme équivalents
        if (path === '/index.html') path = '/';
        if (path.endsWith('/')) path = path.slice(0, -1) || '/';
        return path;
      } catch {
        return '';
      }
    };

    const currentPath = normalize(window.location.href);

    const links = $$(
      '.slg-navbar__link, .slg-offcanvas__link, .slg-footer__list a'
    );

    links.forEach((link) => {
      const href = link.getAttribute('href');
      if (!href) return;

      const linkPath = normalize(href);

      // Cas particulier : lien vers index quand on est sur une autre page
      if (linkPath === '/' && currentPath === '/') {
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
        return;
      }

      // Correspondance exacte ou sous-page (ex. /solutions/xxx.html
      // active /solutions.html)
      if (
        linkPath !== '/' &&
        (currentPath === linkPath ||
          currentPath.startsWith(linkPath + '/') ||
          currentPath.startsWith(linkPath.replace('.html', '')))
      ) {
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
      }
    });
  };

  /* ============================================================
     11. DÉTECTION DE GSAP (fallback)
     ------------------------------------------------------------
     Si GSAP n'est pas chargé (CDN bloqué, réseau lent), on
     ajoute une classe sur <html> pour que le CSS sache que
     les mots du hero doivent être visibles.
     ============================================================ */

  const initGsapFallback = () => {
    // On attend un tick pour laisser GSAP s'initialiser (scripts defer)
    setTimeout(() => {
      const hasGsap = typeof window.gsap !== 'undefined';
      document.documentElement.classList.toggle('slg-no-gsap', !hasGsap);
    }, 0);
  };

  /* ============================================================
     12. INITIALISATION GLOBALE
     ============================================================ */

  const init = () => {
    initLoader();
    initHeader();
    initProgressBar();
    initBackToTop();
    initCopyrightYear();
    initOffcanvasMenu();
    initActiveLinks();
    initGsapFallback();
  };

  // On attend que le DOM soit prêt
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  /* ============================================================
     13. API PUBLIQUE (utile aux autres scripts)
     ============================================================ */

  window.slg = window.slg || {};
  window.slg.utils = {
    $,
    $$,
    prefersReducedMotion,
    rafThrottle,
    debounce,
    clamp
  };
})();