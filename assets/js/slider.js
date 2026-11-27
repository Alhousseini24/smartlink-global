/* ============================================================
   SMARTLINK GLOBAL — slider.js
   ------------------------------------------------------------
   Gestion des carrousels :
     • Hero Bootstrap 5.3 (pause accessible, progression, swipe)
     • Swiper pour témoignages, partenaires, réalisations, produits

   Comportement :
     • Le carrousel hero défile automatiquement toutes les 5 s.
     • Un bouton pause/play visible respecte WCAG 2.2.2.
     • Pause au survol (desktop) et pause quand le focus entre.
     • La barre de progression se synchronise avec le slide actif.
     • Si prefers-reduced-motion : autoplay désactivé par défaut.
   ============================================================ */

(() => {
  'use strict';

  if (window.__slgSliderLoaded) return;
  window.__slgSliderLoaded = true;

  const utils = window.slg?.utils || {};
  const $  = utils.$  || ((sel, ctx = document) => ctx.querySelector(sel));
  const $$ = utils.$$ || ((sel, ctx = document) => Array.from(ctx.querySelectorAll(sel)));
  const prefersReducedMotion =
    utils.prefersReducedMotion ||
    (() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const REDUCED = prefersReducedMotion();

  /* ============================================================
     1. HERO — BOOTSTRAP CARROUSEL
     ============================================================ */

  const initHeroCarousel = () => {
    const heroEl = $('.slg-hero .carousel');
    if (!heroEl) return;

    const BS = window.bootstrap;
    if (!BS?.Carousel) {
      // Bootstrap JS non chargé : on n'initialise pas, l'image 1 reste
      // visible via .carousel-item.active dans le HTML (dégradation).
      return;
    }

    // Récupère ou crée l'instance Bootstrap
    let carousel = BS.Carousel.getInstance(heroEl);
    if (!carousel) {
      carousel = new BS.Carousel(heroEl, {
        interval: 5000,
        ride: 'carousel',
        pause: false,           // on gère pause nous-mêmes
        wrap: true,
        touch: true,
        keyboard: true
      });
    }

    const isReduced = REDUCED;
    const pauseBtn  = $('#slg-hero-pause');
    const progressBar = $('.slg-hero__progress-bar');

    // --- État d'autoplay ---
    let userPaused = isReduced; // si reduced-motion, on démarre en pause
    let hoverPaused = false;
    let focusPaused = false;

    const updatePlaybackState = () => {
      const shouldPause = userPaused || hoverPaused || focusPaused;
      if (shouldPause) {
        carousel.pause();
        if (progressBar) progressBar.style.animationPlayState = 'paused';
        if (pauseBtn) {
          pauseBtn.setAttribute('aria-label', 'Lancer le diaporama');
          pauseBtn.innerHTML = '<i class="fa-solid fa-play" aria-hidden="true"></i>';
        }
      } else {
        carousel.cycle();
        if (progressBar) progressBar.style.animationPlayState = 'running';
        if (pauseBtn) {
          pauseBtn.setAttribute('aria-label', 'Mettre le diaporama en pause');
          pauseBtn.innerHTML = '<i class="fa-solid fa-pause" aria-hidden="true"></i>';
        }
      }
      // Annonce discrète pour lecteurs d'écran
      if (pauseBtn) {
        pauseBtn.setAttribute('aria-pressed', String(userPaused));
      }
    };

    // --- Bouton pause/play ---
    if (pauseBtn) {
      // État initial du bouton
      if (isReduced) {
        pauseBtn.innerHTML = '<i class="fa-solid fa-play" aria-hidden="true"></i>';
        pauseBtn.setAttribute('aria-label', 'Lancer le diaporama');
      } else {
        pauseBtn.innerHTML = '<i class="fa-solid fa-pause" aria-hidden="true"></i>';
        pauseBtn.setAttribute('aria-label', 'Mettre le diaporama en pause');
      }

      pauseBtn.addEventListener('click', () => {
        userPaused = !userPaused;
        updatePlaybackState();
      });
    }

    // --- Pause au survol (desktop) ---
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      heroEl.addEventListener('mouseenter', () => {
        hoverPaused = true;
        updatePlaybackState();
      });
      heroEl.addEventListener('mouseleave', () => {
        hoverPaused = false;
        updatePlaybackState();
      });
    }

    // --- Pause quand le focus entre dans le carrousel (clavier) ---
    heroEl.addEventListener('focusin', () => {
      focusPaused = true;
      updatePlaybackState();
    });
    heroEl.addEventListener('focusout', (ev) => {
      // Ignore si le focus va à un élément interne du carrousel
      if (heroEl.contains(ev.relatedTarget)) return;
      focusPaused = false;
      updatePlaybackState();
    });

    // --- Synchronisation de la barre de progression ---
    // La barre est réanimée à chaque changement de slide
    const restartProgressBar = () => {
      if (!progressBar) return;
      progressBar.style.animation = 'none';
      // Force le reflow pour redémarrer l'animation
      void progressBar.offsetWidth;
      progressBar.style.animation = 'slg-hero-progress 5s linear forwards';
      progressBar.style.animationPlayState =
        (userPaused || hoverPaused || focusPaused) ? 'paused' : 'running';
    };

    heroEl.addEventListener('slide.bs.carousel', restartProgressBar);
    restartProgressBar();

    // --- Pause du carrousel quand l'onglet n'est plus visible ---
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        carousel.pause();
        if (progressBar) progressBar.style.animationPlayState = 'paused';
      } else {
        updatePlaybackState();
      }
    });

    // --- État initial ---
    updatePlaybackState();

    // --- Annonce aria-live discrète du slide actif ---
    // Chaque slide porte aria-label sur lui-même (dans le HTML) ;
    // on met aussi à jour un live region pour les lecteurs d'écran.
    const live = $('#slg-hero-live');
    if (live) {
      heroEl.addEventListener('slid.bs.carousel', (ev) => {
        const active = ev.relatedTarget;
        const label = active?.getAttribute('data-slg-label') || '';
        if (label) live.textContent = label;
      });
    }
  };

  /* ============================================================
     2. SWIPER — TÉMOIGNAGES
     ------------------------------------------------------------
     Cible : .slg-swiper-testimonials (un ou plusieurs)
     ============================================================ */

  const initSwiperTestimonials = () => {
    if (typeof window.Swiper === 'undefined') return;
    const containers = $$('.slg-swiper-testimonials');
    if (containers.length === 0) return;

    containers.forEach((el) => {
      new window.Swiper(el, {
        slidesPerView: 1,
        spaceBetween: 24,
        loop: true,
        grabCursor: true,
        autoplay: REDUCED
          ? false
          : {
              delay: 6000,
              disableOnInteraction: false,
              pauseOnMouseEnter: true
            },
        pagination: {
          el: el.querySelector('.swiper-pagination'),
          clickable: true,
          bulletClass: 'slg-swiper-bullet',
          bulletActiveClass: 'slg-swiper-bullet--active'
        },
        navigation: {
          nextEl: el.querySelector('.swiper-button-next'),
          prevEl: el.querySelector('.swiper-button-prev')
        },
        breakpoints: {
          768: { slidesPerView: 1.2 },
          992: { slidesPerView: 2, spaceBetween: 28 },
          1200: { slidesPerView: 2.2, spaceBetween: 32 }
        },
        a11y: {
          enabled: true,
          prevSlideMessage: 'Témoignage précédent',
          nextSlideMessage: 'Témoignage suivant',
          paginationBulletMessage: 'Aller au témoignage {{index}}'
        }
      });
    });
  };

  /* ============================================================
     3. SWIPER — PARTENAIRES / MARQUES (défilement infini)
     ============================================================ */

  const initSwiperPartners = () => {
    if (typeof window.Swiper === 'undefined') return;
    const containers = $$('.slg-swiper-partners');
    if (containers.length === 0) return;

    containers.forEach((el) => {
      new window.Swiper(el, {
        slidesPerView: 2,
        spaceBetween: 32,
        loop: true,
        freeMode: true,
        speed: 5000,
        allowTouchMove: false,
        autoplay: REDUCED
          ? false
          : {
              delay: 0,
              disableOnInteraction: false
            },
        breakpoints: {
          576: { slidesPerView: 3, spaceBetween: 40 },
          768: { slidesPerView: 4, spaceBetween: 48 },
          992: { slidesPerView: 5, spaceBetween: 56 },
          1200: { slidesPerView: 6, spaceBetween: 64 }
        },
        a11y: {
          enabled: true,
          containerMessage: 'Marques partenaires de SmartLink Global'
        }
      });
    });
  };

  /* ============================================================
     4. SWIPER — RÉALISATIONS (galerie horizontale)
     ------------------------------------------------------------
     Utilisé sur realisations.html pour présenter une sélection
     de projets en carrousel horizontal.
     ============================================================ */

  const initSwiperPortfolio = () => {
    if (typeof window.Swiper === 'undefined') return;
    const containers = $$('.slg-swiper-portfolio');
    if (containers.length === 0) return;

    containers.forEach((el) => {
      new window.Swiper(el, {
        slidesPerView: 1.2,
        spaceBetween: 20,
        grabCursor: true,
        autoplay: REDUCED
          ? false
          : {
              delay: 5500,
              disableOnInteraction: false,
              pauseOnMouseEnter: true
            },
        pagination: {
          el: el.querySelector('.swiper-pagination'),
          clickable: true,
          bulletClass: 'slg-swiper-bullet',
          bulletActiveClass: 'slg-swiper-bullet--active'
        },
        navigation: {
          nextEl: el.querySelector('.swiper-button-next'),
          prevEl: el.querySelector('.swiper-button-prev')
        },
        breakpoints: {
          576: { slidesPerView: 1.4 },
          768: { slidesPerView: 2, spaceBetween: 24 },
          992: { slidesPerView: 3, spaceBetween: 28 },
          1200: { slidesPerView: 3.4, spaceBetween: 32 }
        },
        a11y: {
          enabled: true,
          prevSlideMessage: 'Réalisation précédente',
          nextSlideMessage: 'Réalisation suivante'
        }
      });
    });
  };

  /* ============================================================
     5. SWIPER — PRODUITS / ÉQUIPEMENTS (accueil)
     ------------------------------------------------------------
     Petit carrousel d'équipements mis en avant sur la page
     d'accueil (sans page produits dédiée).
     ============================================================ */

  const initSwiperEquipment = () => {
    if (typeof window.Swiper === 'undefined') return;
    const containers = $$('.slg-swiper-equipment');
    if (containers.length === 0) return;

    containers.forEach((el) => {
      new window.Swiper(el, {
        slidesPerView: 1,
        spaceBetween: 20,
        grabCursor: true,
        autoplay: REDUCED
          ? false
          : {
              delay: 5000,
              disableOnInteraction: false,
              pauseOnMouseEnter: true
            },
        pagination: {
          el: el.querySelector('.swiper-pagination'),
          clickable: true,
          bulletClass: 'slg-swiper-bullet',
          bulletActiveClass: 'slg-swiper-bullet--active'
        },
        navigation: {
          nextEl: el.querySelector('.swiper-button-next'),
          prevEl: el.querySelector('.swiper-button-prev')
        },
        breakpoints: {
          576: { slidesPerView: 2, spaceBetween: 24 },
          768: { slidesPerView: 2.5, spaceBetween: 24 },
          992: { slidesPerView: 3, spaceBetween: 28 },
          1200: { slidesPerView: 4, spaceBetween: 32 }
        },
        a11y: {
          enabled: true,
          prevSlideMessage: 'Équipement précédent',
          nextSlideMessage: 'Équipement suivant'
        }
      });
    });
  };

  /* ============================================================
     6. INITIALISATION GLOBALE
     ------------------------------------------------------------
     Chaque initialiseur vérifie la présence de son conteneur
     dans la page courante. Aucune erreur si absent.
     ============================================================ */

  const init = () => {
    initHeroCarousel();
    initSwiperTestimonials();
    initSwiperPartners();
    initSwiperPortfolio();
    initSwiperEquipment();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  /* ============================================================
     7. API PUBLIQUE
     ============================================================ */

  window.slg = window.slg || {};
  window.slg.slider = { init };
})();