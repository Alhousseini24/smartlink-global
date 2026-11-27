/* ============================================================
   SMARTLINK GLOBAL — animations.js
   ------------------------------------------------------------
   Animations premium du site (AOS, GSAP + ScrollTrigger).

   Ce fichier est chargé sur TOUTES les pages. Il fonctionne
   en dégradation gracieuse :
     • Si GSAP absent → aucun effet bloquant, contenu visible.
     • Si prefers-reduced-motion → animations non essentielles
       neutralisées, contenu visible immédiatement.
     • Si AOS absent → classes CSS .slg-reveal prennent le relais.

   Responsabilités :
     1. Initialisation AOS (révélations au scroll)
     2. Détection GSAP + fallback
     3. Révélation mot par mot du titre hero
     4. Cascade d'apparition du contenu hero
     5. Parallaxe légère sur images décoratives
     6. Compteurs animés
     7. Timeline qui se dessine au scroll
     8. Tilt 3D des cartes (desktop uniquement)
     9. Apparitions custom (IntersectionObserver)
   ============================================================ */

(() => {
  'use strict';

  // Garde-fou anti-double chargement
  if (window.__slgAnimationsLoaded) return;
  window.__slgAnimationsLoaded = true;

  /* ============================================================
     1. UTILITAIRES PARTAGÉS (récupérés depuis main.js)
     ============================================================ */

  const utils = window.slg?.utils || {};
  const $  = utils.$  || ((sel, ctx = document) => ctx.querySelector(sel));
  const $$ = utils.$$ || ((sel, ctx = document) => Array.from(ctx.querySelectorAll(sel)));

  const prefersReducedMotion =
    utils.prefersReducedMotion ||
    (() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const rafThrottle =
    utils.rafThrottle ||
    ((fn) => {
      let ticking = false;
      return (...args) => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          fn.apply(this, args);
          ticking = false;
        });
      };
    });

  const clamp = utils.clamp || ((v, min, max) => Math.min(Math.max(v, min), max));

  // Détection de GSAP et de ScrollTrigger
  const HAS_GSAP      = typeof window.gsap !== 'undefined';
  const HAS_ST        = HAS_GSAP && typeof window.ScrollTrigger !== 'undefined';
  const REDUCED       = prefersReducedMotion();

  /* ============================================================
     2. INITIALISATION AOS
     ------------------------------------------------------------
     AOS gère les attributs data-aos="fade-up" etc. dans le HTML.
     Configuration :
       - once: true (les animations ne se rejouent pas au retour)
       - duration: 800 ms (sobre, premium)
       - easing: ease-out-cubic (cohérent avec --slg-ease-out)
       - offset: 80 px (déclenche un peu avant le bord)
     Si l'utilisateur préfère réduire les animations, on désactive.
     ============================================================ */

  const initAOS = () => {
    if (typeof window.AOS === 'undefined') return;

    if (REDUCED) {
      // Force l'affichage immédiat : AOS ajoutera .aos-animate à tous
      window.AOS.init({
        disable: true,
        once: true
      });
      // Ajoute la classe manuellement pour que les éléments soient visibles
      $$('[data-aos]').forEach((el) => el.classList.add('aos-animate'));
      return;
    }

    window.AOS.init({
      duration: 800,
      easing: 'ease-out-cubic',
      once: true,
      offset: 80,
      delay: 0,
      anchorPlacement: 'top-bottom',
      disable: false
    });
  };

  /* ============================================================
     3. RÉVÉLATION MOT PAR MOT DU TITRE HERO
     ------------------------------------------------------------
     Le HTML du titre hero est :
       <h1 class="slg-hero__title" data-slg-split-words>
         Sécurisez vos infrastructures avec les meilleures
         technologies de sécurité
       </h1>

     On découpe chaque mot dans :
       <span class="slg-word"><span>mot</span></span>
     Puis GSAP anime les enfants de translateY(105%) → 0 en
     cascade, avec un léger stagger.
     ============================================================ */

  const splitWords = (el) => {
    if (!el || el.dataset.slgSplit === 'done') return;
    // On conserve les espaces et la mise en forme en découpant sur les espaces
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    words.forEach((word, i) => {
      const outer = document.createElement('span');
      outer.className = 'slg-word';
      const inner = document.createElement('span');
      inner.textContent = word;
      outer.appendChild(inner);
      el.appendChild(outer);
      if (i < words.length - 1) {
        el.appendChild(document.createTextNode(' '));
      }
    });
    el.dataset.slgSplit = 'done';
  };

  const initHeroWords = () => {
    // Cible le titre de chaque slide du carrousel
    const heroTitles = $$('.slg-hero [data-slg-split-words]');
    if (heroTitles.length === 0) return;

    heroTitles.forEach((title) => splitWords(title));

    if (!HAS_GSAP || REDUCED) {
      // Fallback : rend visibles immédiatement tous les mots
      $$('.slg-hero__title .slg-word > span').forEach((el) => {
        el.style.transform = 'none';
      });
      return;
    }

    // Animation déclenchée sur le slide actif initial + à chaque slide
    const animateSlide = (slide) => {
      const title = slide.querySelector('.slg-hero__title');
      if (!title) return;
      const words = title.querySelectorAll('.slg-word > span');
      if (!words.length) return;

      window.gsap.fromTo(
        words,
        { y: '105%' },
        {
          y: '0%',
          duration: 0.9,
          ease: 'power3.out',
          stagger: 0.05
        }
      );
    };

    // Slide initial (après un tick pour laisser Bootstrap démarrer)
    setTimeout(() => {
      const active = $('.slg-hero .carousel-item.active');
      if (active) animateSlide(active);
    }, 100);

    // Slides suivantes à chaque transition
    const carousel = $('.slg-hero .carousel');
    if (carousel) {
      carousel.addEventListener('slid.bs.carousel', (ev) => {
        const active = ev.relatedTarget;
        if (active) animateSlide(active);
      });
    }
  };

  /* ============================================================
     4. CASCADE D'APPARITION DU CONTENU HERO
     ------------------------------------------------------------
     Ordre : badge → titre → sous-titre → boutons.
     Le titre est géré par initHeroWords (mot par mot).
     On anime ici badge, sous-titre, boutons (fade-up en cascade).
     ============================================================ */

  const animateHeroContent = (slide) => {
    if (!slide) return;

    const badge    = slide.querySelector('.slg-hero__badge');
    const subtitle = slide.querySelector('.slg-hero__subtitle');
    const actions  = slide.querySelector('.slg-hero__actions');

    if (REDUCED || !HAS_GSAP) {
      [badge, subtitle, actions].forEach((el) => {
        if (el) { el.style.opacity = '1'; el.style.transform = 'none'; }
      });
      return;
    }

    const tl = window.gsap.timeline({ defaults: { ease: 'power3.out' } });

    if (badge) {
      tl.fromTo(badge,
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7 }
      );
    }
    if (subtitle) {
      tl.fromTo(subtitle,
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7 },
        '-=0.4'
      );
    }
    if (actions) {
      tl.fromTo(actions,
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7 },
        '-=0.4'
      );
    }
  };

  const initHeroCascade = () => {
    if (REDUCED || !HAS_GSAP) return;

    setTimeout(() => {
      animateHeroContent($('.slg-hero .carousel-item.active'));
    }, 100);

    const carousel = $('.slg-hero .carousel');
    if (carousel) {
      carousel.addEventListener('slid.bs.carousel', (ev) => {
        animateHeroContent(ev.relatedTarget);
      });
    }
  };

  /* ============================================================
     5. PARALLAXE LÉGÈRE SUR IMAGES DÉCORATIVES
     ------------------------------------------------------------
     Éléments ciblés :
       [data-slg-parallax="0.15"] → bouge 15 % de la vitesse du scroll
     Limité à 0.3 max pour ne pas provoquer de vertige.
     Désactivé sous prefers-reduced-motion et sur mobile (< 768 px).
     ============================================================ */

  const initParallax = () => {
    if (REDUCED || !HAS_GSAP) return;
    if (window.innerWidth < 768) return;

    const targets = $$('[data-slg-parallax]');
    if (targets.length === 0) return;

    targets.forEach((el) => {
      const speed = clamp(parseFloat(el.dataset.slgParallax) || 0.15, -0.3, 0.3);
      window.gsap.to(el, {
        yPercent: speed * 100,
        ease: 'none',
        scrollTrigger: {
          trigger: el,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
          invalidateOnRefresh: true
        }
      });
    });
  };

  /* ============================================================
     6. EXPOSITION DES FONCTIONS D'INITIALISATION
     ------------------------------------------------------------
     La partie 2/2 appellera ces fonctions + les siennes depuis
     un init() global défini en bas de la partie 2.
     ============================================================ */

  window.slg = window.slg || {};
  window.slg.animations = {
    // Exposé pour être appelé par animations.js partie 2/2
    initAOS,
    initHeroWords,
    initHeroCascade,
    initParallax,
    // Contexte partagé
    HAS_GSAP,
    HAS_ST,
    REDUCED,
    gsap: HAS_GSAP ? window.gsap : null
  };

  // NOTE : l'initialisation globale est déclenchée à la fin de la
  // partie 2/2 (qui appellera initAOS + les fonctions ci-dessus).
})();

/* ============================================================
   SMARTLINK GLOBAL — animations.js (partie 2/2)
   ------------------------------------------------------------
   Suite de la partie 1/2. Comprend :
     7. Compteurs animés (IntersectionObserver + GSAP)
     8. Timeline qui se dessine au scroll (GSAP ScrollTrigger)
     9. Tilt 3D des cartes (desktop uniquement)
    10. Apparitions custom (IntersectionObserver fallback AOS)
    11. Lignes "connexion" qui se dessinent
    12. Initialisation globale
   ============================================================ */

(() => {
  'use strict';

  const ctx = window.slg?.animations;
  if (!ctx) {
    console.warn('[SmartLink Global] animations.js partie 1/2 non chargée. Abandon.');
    return;
  }

  const { HAS_GSAP, HAS_ST, REDUCED, gsap } = ctx;
  const utils = window.slg.utils || {};
  const $  = utils.$  || ((sel, ctx = document) => ctx.querySelector(sel));
  const $$ = utils.$$ || ((sel, ctx = document) => Array.from(ctx.querySelectorAll(sel)));
  const rafThrottle = utils.rafThrottle || ((fn) => fn);

  /* ============================================================
     7. COMPTEURS ANIMÉS
     ------------------------------------------------------------
     HTML cible :
       <span class="slg-counter" data-slg-count="500" data-slg-suffix="+">0</span>

     Attributs :
       data-slg-count  : valeur finale (nombre, peut être 24.5)
       data-slg-suffix : suffixe à ajouter après le nombre (+ %, etc.)
       data-slg-prefix : préfixe (optionnel)
       data-slg-decimals : nombre de décimales (0 par défaut)

     Comportement :
       - Déclenché quand le compteur entre dans le viewport.
       - GSAP anime la valeur numérique en douceur.
       - Si prefers-reduced-motion : affichage direct de la valeur finale.
       - Si GSAP absent : fallback avec une animation manuelle simple.
     ============================================================ */

  const formatNumber = (value, decimals = 0) => {
    const fixed = value.toFixed(decimals);
    // Ajoute les séparateurs de milliers (espace fine insécable)
    const [intPart, decPart] = fixed.split('.');
    const intFormatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
    return decPart ? `${intFormatted},${decPart}` : intFormatted;
  };

  const animateCounter = (el) => {
    if (el.dataset.slgCounted === 'done') return;
    el.dataset.slgCounted = 'done';

    const target    = parseFloat(el.dataset.slgCount) || 0;
    const prefix    = el.dataset.slgPrefix || '';
    const suffix    = el.dataset.slgSuffix || '';
    const decimals  = parseInt(el.dataset.slgDecimals, 10) || 0;

    const apply = (value) => {
      el.textContent = `${prefix}${formatNumber(value, decimals)}${suffix}`;
    };

    if (REDUCED) {
      apply(target);
      return;
    }

    el.classList.add('is-counting');

    if (HAS_GSAP) {
      const obj = { val: 0 };
      gsap.to(obj, {
        val: target,
        duration: 2,
        ease: 'power2.out',
        onUpdate: () => apply(obj.val),
        onComplete: () => {
          apply(target);
          el.classList.remove('is-counting');
        }
      });
    } else {
      // Fallback sans GSAP : requestAnimationFrame
      const start = performance.now();
      const duration = 1800;
      const step = (now) => {
        const t = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - t, 3); // ease-out cubic
        apply(target * eased);
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          apply(target);
          el.classList.remove('is-counting');
        }
      };
      requestAnimationFrame(step);
    }
  };

  const initCounters = () => {
    const counters = $$('.slg-counter[data-slg-count]');
    if (counters.length === 0) return;

    // Fallback : si IntersectionObserver indisponible, animer tout de suite
    if (typeof IntersectionObserver === 'undefined') {
      counters.forEach(animateCounter);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            animateCounter(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.4, rootMargin: '0px 0px -80px 0px' }
    );

    counters.forEach((el) => observer.observe(el));
  };

  /* ============================================================
     8. TIMELINE QUI SE DESSINE AU SCROLL
     ------------------------------------------------------------
     Cible :
       <div class="slg-timeline__progress"></div>
       (à l'intérieur de .slg-timeline)

     Effet : la ligne horizontale (desktop) ou verticale (mobile)
     est remplie de gauche à droite (ou de haut en bas) en fonction
     de la progression du scroll dans la section timeline.
     ============================================================ */

  const initTimeline = () => {
    const timelines = $$('.slg-timeline');
    if (timelines.length === 0) return;

    timelines.forEach((timeline) => {
      const progress = timeline.querySelector('.slg-timeline__progress');
      if (!progress) return;

      if (REDUCED) {
        // Affiche la ligne entièrement remplie
        progress.style.transform = 'scaleX(1)';
        if (window.innerWidth < 992) progress.style.transform = 'scaleY(1)';
        return;
      }

      if (!HAS_ST) {
        // Fallback sans GSAP : la ligne est simplement visible
        progress.style.transform = 'scaleX(1)';
        if (window.innerWidth < 992) progress.style.transform = 'scaleY(1)';
        return;
      }

      const isMobile = window.innerWidth < 992;

      gsap.fromTo(
        progress,
        { [isMobile ? 'scaleY' : 'scaleX']: 0 },
        {
          [isMobile ? 'scaleY' : 'scaleX']: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: timeline,
            start: 'top 80%',
            end: 'bottom 40%',
            scrub: 0.6,
            invalidateOnRefresh: true
          }
        }
      );
    });
  };

  /* ============================================================
     9. TILT 3D DES CARTES (desktop uniquement)
     ------------------------------------------------------------
     Cible : .slg-tilt (à ajouter sur les cartes premium)
     Effet : la carte s'incline légèrement en direction de la souris.
     Désactivé :
       - sous 992 px (tactile, sans intérêt)
       - sous prefers-reduced-motion
       - si l'utilisateur n'a pas de pointeur fin
     ============================================================ */

  const initTilt = () => {
    if (REDUCED) return;
    if (window.innerWidth < 992) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const cards = $$('.slg-tilt');
    if (cards.length === 0) return;

    const MAX_TILT = 6; // degrés max

    cards.forEach((card) => {
      const onMove = (ev) => {
        const rect = card.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        const cx = rect.width / 2;
        const cy = rect.height / 2;

        const rotateY = ((x - cx) / cx) * MAX_TILT;
        const rotateX = -((y - cy) / cy) * MAX_TILT;

        card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
      };

      const onEnter = () => {
        card.classList.add('is-tilting');
        card.style.transition = 'transform 0.1s linear';
      };

      const onLeave = () => {
        card.classList.remove('is-tilting');
        card.style.transition = 'transform 0.5s cubic-bezier(.4, 0, .2, 1)';
        card.style.transform = 'perspective(900px) rotateX(0) rotateY(0)';
      };

      card.addEventListener('mouseenter', onEnter);
      card.addEventListener('mousemove', onMove);
      card.addEventListener('mouseleave', onLeave);
    });
  };

  /* ============================================================
     10. APPARITIONS CUSTOM (IntersectionObserver)
     ------------------------------------------------------------
     Fallback pour les éléments .slg-reveal qui ne passent pas par
     AOS (utile pour les éléments ajoutés dynamiquement ou si AOS
     est indisponible).
     ============================================================ */

  const initReveal = () => {
    const elements = $$('.slg-reveal');
    if (elements.length === 0) return;

    if (REDUCED || typeof IntersectionObserver === 'undefined') {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -60px 0px' }
    );

    elements.forEach((el) => observer.observe(el));
  };

  /* ============================================================
     11. LIGNES "CONNEXION" QUI SE DESSINENT
     ------------------------------------------------------------
     Cible : .slg-line-draw et .slg-line-draw-v
     Effet : la ligne se remplit de gauche à droite (ou haut vers
     bas) quand elle entre dans le viewport.
     ============================================================ */

  const initDrawLines = () => {
    const lines = $$('.slg-line-draw, .slg-line-draw-v');
    if (lines.length === 0) return;

    if (REDUCED || typeof IntersectionObserver === 'undefined') {
      lines.forEach((el) => el.classList.add('is-drawn'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-drawn');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.3 }
    );

    lines.forEach((el) => observer.observe(el));
  };

  /* ============================================================
     12. APPARITION DE LA PAGE 404 (maillons qui se reconnectent)
     ============================================================ */

  const init404 = () => {
    const chain = $('.slg-404__chain');
    if (!chain) return;
    setTimeout(() => chain.classList.add('is-reconnected'), 600);
  };

  /* ============================================================
     13. INITIALISATION GLOBALE
     ============================================================ */

  const init = () => {
    ctx.initAOS();
    ctx.initHeroWords();
    ctx.initHeroCascade();
    ctx.initParallax();

    initCounters();
    initTimeline();
    initTilt();
    initReveal();
    initDrawLines();
    init404();

    // Rafraîchit les positions ScrollTrigger après chargement complet
    // (images, polices, etc.) pour éviter les déclenchements décalés
    if (HAS_ST) {
      window.addEventListener('load', () => {
        setTimeout(() => window.ScrollTrigger.refresh(), 200);
      }, { once: true });
    }
  };

  // Démarrage : attend que le DOM soit prêt
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  /* ============================================================
     14. API PUBLIQUE (pour usages avancés)
     ============================================================ */

  window.slg.animations.animateCounter = animateCounter;
  window.slg.animations.refresh = () => {
    if (HAS_ST) window.ScrollTrigger.refresh();
  };
})();