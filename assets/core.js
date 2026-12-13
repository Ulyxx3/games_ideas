(function () {
    'use strict';

    var csrfMeta = document.querySelector('meta[name="csrf-token"]');
    var csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';
    var prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    // -------------------------------------------------------------------------
    // Utilitaires communs
    // -------------------------------------------------------------------------
    function normalizeSearch(str) {
        var s = String(str || '').toLowerCase().trim();
        if (typeof s.normalize === 'function') {
            s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        }
        return s;
    }

    function debounce(fn, waitMs) {
        var timer = 0;
        return function () {
            var ctx = this;
            var args = arguments;
            if (timer) {
                clearTimeout(timer);
            }
            timer = setTimeout(function () {
                timer = 0;
                fn.apply(ctx, args);
            }, waitMs);
        };
    }

    function postApi(formData) {
        formData.append('csrf_token', csrfToken);
        return fetch('api.php', {
            method: 'POST',
            body: formData,
            credentials: 'same-origin'
        }).then(function (res) {
            return res.text().then(function (raw) {
                var data = null;
                try {
                    data = raw ? JSON.parse(raw) : null;
                } catch (err) {
                    throw new Error('Réponse serveur invalide (code ' + res.status + ').');
                }
                if (!res.ok && (!data || !data.error)) {
                    throw new Error('Erreur serveur (' + res.status + ').');
                }
                return data || {};
            });
        });
    }

    function svgIcon(name, size) {
        var s = size || 16;
        var head = '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
        switch (name) {
            case 'check':
                return head + '<polyline points="20 6 9 17 4 12"/></svg>';
            case 'check-circle':
                return head + '<circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>';
            case 'circle':
                return head + '<circle cx="12" cy="12" r="9"/></svg>';
            case 'users':
                return head + '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
            case 'x':
                return head + '<path d="M18 6L6 18M6 6l12 12"/></svg>';
            case 'plus':
                return head + '<path d="M12 5v14M5 12h14"/></svg>';
            case 'trash':
                return head + '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
            case 'alert':
                return head + '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
            case 'info':
                return head + '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>';
            case 'copy':
                return head + '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
            case 'volume-on':
                return head + '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
            case 'volume-off':
                return head + '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/></svg>';
            case 'wheel':
                return head + '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21M5.64 5.64l4.6 4.6M13.76 13.76l4.6 4.6M18.36 5.64l-4.6 4.6M10.24 13.76l-4.6 4.6"/></svg>';
            case 'refresh':
                return head + '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>';
            default:
                return '';
        }
    }

    function isPlayerLimitTag(tagName) {
        var norm = normalizeSearch(tagName);
        if (/\b\d+\s*[-–]\s*\d+\s*(?:j|joueurs?)?\b/.test(norm)) {
            return true;
        }
        if (/\b\d+\s*(?:j\s*)?(?:max|maximum|min|minimum)\b/.test(norm)) {
            return true;
        }
        if (/\b(?:max|maximum|min|minimum)\s*\d+\b/.test(norm)) {
            return true;
        }
        return /\bsolo\b/.test(norm);
    }

    function tagRoleColor(tagName) {
        if (isPlayerLimitTag(tagName)) {
            return '#00a8fc';
        }
        var norm = normalizeSearch(tagName);
        var groups = [
            ['#f23f42', ['horreur', 'sombre', 'zombie', 'rage']],
            ['#23a559', ['coop', 'groupe', 'detente', 'casual', 'humour', 'friendslop', 'cuisine']],
            ['#f0b232', ['pvp', 'competitif', 'fps', 'tps', 'battle royale', 'moba', 'action', 'combat', 'extraction', 'destruction', 'tactique']],
            ['#b967ff', ['rpg', 'fantasy', 'medieval', 'science fiction', 'espace', 'mecha', 'aventure', 'open world', 'rogue']],
            ['#eb459e', ['societe', 'plateform', 'platformer', 'sport', 'casse tete']],
            ['#5865f2', ['strategie', '4x', 'rts', 'gestion', 'simulation', 'construction', 'sandbox', 'survie']]
        ];
        for (var i = 0; i < groups.length; i++) {
            var words = groups[i][1];
            for (var j = 0; j < words.length; j++) {
                if (norm.indexOf(words[j]) !== -1) {
                    return groups[i][0];
                }
            }
        }
        var palette = ['#5865f2', '#23a559', '#00a8fc', '#b967ff', '#f0b232', '#eb459e', '#1abc9c', '#e67e22'];
        var hash = 0;
        for (var k = 0; k < norm.length; k++) {
            hash = ((hash << 5) - hash) + norm.charCodeAt(k);
            hash |= 0;
        }
        return palette[Math.abs(hash) % palette.length];
    }

    function updateGamesCountBadges(count) {
        var label = count + ' jeu' + (count > 1 ? 'x' : '');
        document.querySelectorAll('.topbar .games-count, .mobile-drawer .games-count').forEach(function (el) {
            el.textContent = label;
        });
    }

    function copyToClipboard(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            return navigator.clipboard.writeText(text);
        }
        return new Promise(function (resolve, reject) {
            try {
                var ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
                resolve();
            } catch (err) {
                reject(err);
            }
        });
    }

    // -------------------------------------------------------------------------
    // Moteur FLIP GPU-only générique
    // -------------------------------------------------------------------------
    function flipAnimate(elements, mutateFn, options) {
        var opts = options || {};
        var duration = opts.duration || 280;
        var easing = opts.easing || 'cubic-bezier(0.22, 1.12, 0.36, 1)';
        var list = Array.prototype.slice.call(elements || []).filter(function (el) {
            return el && el.isConnected;
        });

        if (prefersReducedMotion || list.length === 0) {
            mutateFn();
            return;
        }

        // Annuler proprement d'éventuelles transitions en cours
        list.forEach(function (el) {
            if (el._flipTimer) {
                clearTimeout(el._flipTimer);
                el._flipTimer = 0;
            }
            el.style.transition = 'none';
            el.style.transform = '';
        });

        var firstRects = new Map();
        list.forEach(function (el) {
            if (el.offsetParent !== null || el.getClientRects().length > 0) {
                firstRects.set(el, el.getBoundingClientRect());
            }
        });

        mutateFn();

        var moving = [];
        list.forEach(function (el) {
            var first = firstRects.get(el);
            if (!first || (el.offsetParent === null && el.getClientRects().length === 0)) {
                return;
            }
            var last = el.getBoundingClientRect();
            var dx = first.left - last.left;
            var dy = first.top - last.top;
            if (Math.abs(dx) < 0.75 && Math.abs(dy) < 0.75) {
                return;
            }
            moving.push({ el: el, dx: dx, dy: dy });
        });

        if (moving.length === 0) {
            return;
        }

        moving.forEach(function (item) {
            item.el.style.transition = 'none';
            item.el.style.transform = 'translate3d(' + item.dx.toFixed(1) + 'px, ' + item.dy.toFixed(1) + 'px, 0)';
            item.el.style.willChange = 'transform';
        });

        // Un seul reflow global pour démarrer toutes les transitions synchronisées
        void document.body.offsetWidth;

        moving.forEach(function (item) {
            var el = item.el;
            el.style.transition = 'transform ' + duration + 'ms ' + easing;
            el.style.transform = 'translate3d(0, 0, 0)';
            el._flipTimer = setTimeout(function () {
                el._flipTimer = 0;
                el.style.transition = '';
                el.style.transform = '';
                el.style.willChange = '';
            }, duration + 35);
        });
    }

    // -------------------------------------------------------------------------
    // Toasts Discord (remplace window.alert)
    // -------------------------------------------------------------------------
    function showToast(message, type, duration) {
        var stack = document.getElementById('toastStack');
        if (!stack) {
            stack = document.createElement('div');
            stack.id = 'toastStack';
            stack.className = 'toast-stack';
            stack.setAttribute('aria-live', 'polite');
            document.body.appendChild(stack);
        }

        var kind = type === 'error' ? 'error' : (type === 'info' ? 'info' : 'success');
        var iconName = kind === 'error' ? 'alert' : (kind === 'info' ? 'info' : 'check-circle');

        var toast = document.createElement('div');
        toast.className = 'discord-toast is-' + kind;
        toast.setAttribute('role', kind === 'error' ? 'alert' : 'status');

        var iconWrap = document.createElement('span');
        iconWrap.className = 'discord-toast-icon';
        iconWrap.innerHTML = svgIcon(iconName, 16);

        var msgEl = document.createElement('span');
        msgEl.className = 'discord-toast-msg';
        msgEl.textContent = message;

        var closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'discord-toast-close';
        closeBtn.setAttribute('aria-label', 'Fermer');
        closeBtn.innerHTML = svgIcon('x', 13);

        toast.appendChild(iconWrap);
        toast.appendChild(msgEl);
        toast.appendChild(closeBtn);
        stack.appendChild(toast);

        // Limiter à 4 toasts visibles simultanément
        while (stack.children.length > 4) {
            stack.removeChild(stack.firstElementChild);
        }

        var dismissed = false;
        var hideTimer = 0;
        function dismiss() {
            if (dismissed) {
                return;
            }
            dismissed = true;
            if (hideTimer) {
                clearTimeout(hideTimer);
            }
            toast.classList.add('is-leaving');
            setTimeout(function () {
                if (toast.parentNode) {
                    toast.parentNode.removeChild(toast);
                }
            }, prefersReducedMotion ? 10 : 180);
        }

        closeBtn.addEventListener('click', dismiss);
        hideTimer = setTimeout(dismiss, duration || (kind === 'error' ? 4600 : 3000));
    }

    // -------------------------------------------------------------------------
    // Tooltips Discord ([data-tooltip])
    // -------------------------------------------------------------------------
    function initDiscordTooltips() {
        var tipEl = document.getElementById('discordTooltip');
        if (!tipEl) {
            return;
        }
        var currentTarget = null;
        var showTimer = 0;

        function hideTip() {
            if (showTimer) {
                clearTimeout(showTimer);
                showTimer = 0;
            }
            currentTarget = null;
            tipEl.classList.remove('is-visible');
            tipEl.hidden = true;
        }

        function positionTip(target) {
            var text = target.getAttribute('data-tooltip');
            if (!text) {
                hideTip();
                return;
            }
            tipEl.textContent = text;
            tipEl.hidden = false;
            tipEl.classList.remove('is-bottom');

            var rect = target.getBoundingClientRect();
            var tipRect = tipEl.getBoundingClientRect();
            var gap = 8;
            var placeBottom = rect.top < (tipRect.height + 16);
            var top = placeBottom ? (rect.bottom + gap) : (rect.top - tipRect.height - gap);
            var left = rect.left + (rect.width / 2) - (tipRect.width / 2);
            left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));

            tipEl.classList.toggle('is-bottom', placeBottom);
            tipEl.style.left = Math.round(left) + 'px';
            tipEl.style.top = Math.round(top) + 'px';
            tipEl.classList.add('is-visible');
        }

        document.addEventListener('mouseover', function (ev) {
            var target = ev.target && typeof ev.target.closest === 'function'
                ? ev.target.closest('[data-tooltip]')
                : null;
            if (!target) {
                if (currentTarget) {
                    hideTip();
                }
                return;
            }
            if (target === currentTarget) {
                return;
            }
            currentTarget = target;
            if (showTimer) {
                clearTimeout(showTimer);
            }
            showTimer = setTimeout(function () {
                if (currentTarget === target && target.isConnected) {
                    positionTip(target);
                }
            }, 90);
        });

        document.addEventListener('mouseout', function (ev) {
            if (!currentTarget) {
                return;
            }
            var rel = ev.relatedTarget;
            if (!rel || !currentTarget.contains(rel)) {
                hideTip();
            }
        });

        document.addEventListener('focusin', function (ev) {
            var target = ev.target && typeof ev.target.closest === 'function'
                ? ev.target.closest('[data-tooltip]')
                : null;
            if (target && target.matches(':focus-visible')) {
                currentTarget = target;
                positionTip(target);
            }
        });

        document.addEventListener('focusout', hideTip);
        window.addEventListener('scroll', hideTip, { passive: true });
        document.addEventListener('pointerdown', hideTip, { passive: true });
    }

    initDiscordTooltips();

    // -------------------------------------------------------------------------
    // Indicateur glissant sur la barre de navigation (Discord Phoenix)
    // -------------------------------------------------------------------------
    function initNavIndicator() {
        var navEl = document.querySelector('.topbar-nav');
        var indicator = navEl ? navEl.querySelector('.nav-indicator') : null;
        if (!navEl || !indicator) {
            return;
        }

        var links = navEl.querySelectorAll('.nav-link');
        var activeLink = navEl.querySelector('.nav-link.is-active');
        var NAV_PREV_KEY = 'games_ideas_nav_prev';

        function placeIndicator(linkEl) {
            if (!linkEl) {
                return;
            }
            indicator.style.transform = 'translate3d(' + linkEl.offsetLeft + 'px, ' + linkEl.offsetTop + 'px, 0)';
            indicator.style.width = linkEl.offsetWidth + 'px';
            indicator.style.height = linkEl.offsetHeight + 'px';
        }

        var prevRect = null;
        try {
            var rawPrev = sessionStorage.getItem(NAV_PREV_KEY);
            sessionStorage.removeItem(NAV_PREV_KEY);
            if (rawPrev) {
                var parsed = JSON.parse(rawPrev);
                if (parsed && typeof parsed.ts === 'number' && (Date.now() - parsed.ts) < 3500) {
                    prevRect = parsed;
                }
            }
        } catch (err) {
            prevRect = null;
        }

        var hasMovedToActive = false;

        if (activeLink) {
            navEl.classList.add('has-indicator');
            var differsFromActive = prevRect && (
                Math.abs(prevRect.left - activeLink.offsetLeft) > 1 ||
                Math.abs(prevRect.top - activeLink.offsetTop) > 1 ||
                Math.abs(prevRect.width - activeLink.offsetWidth) > 1
            );
            if (differsFromActive && !prefersReducedMotion) {
                indicator.style.transform = 'translate3d(' + prevRect.left + 'px, ' + prevRect.top + 'px, 0)';
                indicator.style.width = prevRect.width + 'px';
                indicator.style.height = prevRect.height + 'px';
                void indicator.offsetWidth;
                indicator.classList.add('is-animated');
                window.requestAnimationFrame(function () {
                    hasMovedToActive = true;
                    placeIndicator(activeLink);
                });
            } else {
                hasMovedToActive = true;
                placeIndicator(activeLink);
                window.requestAnimationFrame(function () {
                    indicator.classList.add('is-animated');
                });
            }
        } else {
            indicator.style.opacity = '0';
        }

        if (document.fonts && document.fonts.ready && activeLink) {
            document.fonts.ready.then(function () {
                if (hasMovedToActive) {
                    placeIndicator(activeLink);
                }
            });
        }

        links.forEach(function (link) {
            link.addEventListener('click', function (ev) {
                if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button !== 0) {
                    return;
                }
                if (!activeLink || link === activeLink) {
                    return;
                }
                try {
                    sessionStorage.setItem(NAV_PREV_KEY, JSON.stringify({
                        left: activeLink.offsetLeft,
                        top: activeLink.offsetTop,
                        width: activeLink.offsetWidth,
                        height: activeLink.offsetHeight,
                        ts: Date.now()
                    }));
                } catch (err) {
                    // Ignore si sessionStorage bloqué
                }
            });
        });

        window.addEventListener('resize', function () {
            if (!activeLink) {
                return;
            }
            indicator.classList.remove('is-animated');
            placeIndicator(activeLink);
            window.requestAnimationFrame(function () {
                indicator.classList.add('is-animated');
            });
        });
    }

    initNavIndicator();

    // -------------------------------------------------------------------------
    // Élastique overscroll mobile (haut/bas) + Pull-to-Refresh doux
    // -------------------------------------------------------------------------
    function initMobileOverscroll() {
        if (!('ontouchstart' in window || (navigator.maxTouchPoints && navigator.maxTouchPoints > 0))) {
            return;
        }
        var targets = [
            document.querySelector('main'),
            document.querySelector('.site-footer')
        ].filter(Boolean);
        if (!targets.length) {
            return;
        }

        var ptrEl = document.createElement('div');
        ptrEl.className = 'ptr-indicator';
        ptrEl.setAttribute('aria-hidden', 'true');
        ptrEl.innerHTML =
            '<div class="ptr-pill">' +
            '<span class="ptr-icon">' + svgIcon('refresh', 16) + '</span>' +
            '<span class="ptr-label">Tirer pour actualiser</span>' +
            '</div>';
        document.body.appendChild(ptrEl);

        var ptrIconSvg = ptrEl.querySelector('.ptr-icon svg');
        var ptrLabel = ptrEl.querySelector('.ptr-label');

        var MAX_PULL_TOP = 110;
        var MAX_PULL_BOTTOM = 82;
        var REFRESH_THRESHOLD = 66;

        var startX = 0;
        var startY = 0;
        var startTarget = null;
        var pullMode = null;
        var anchorY = null;
        var currentPull = 0;
        var hasVibratedReady = false;
        var isRefreshing = false;
        var snapTimer = null;

        function rubberBand(distance, maxPull) {
            var sign = distance < 0 ? -1 : 1;
            return sign * maxPull * (1 - Math.exp(-Math.abs(distance) / (maxPull * 1.9)));
        }

        function canAncestorScroll(target, direction) {
            if (!target || typeof target.closest !== 'function') {
                return false;
            }
            if (target.closest('dialog[open], .mobile-drawer, .profile-dropdown, .discord-select-menu, input, textarea, select, canvas')) {
                return true;
            }
            var el = target;
            while (el && el !== document.body && el !== document.documentElement) {
                var cs = window.getComputedStyle(el);
                var oy = cs.overflowY;
                if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
                    if (direction === 'down' && el.scrollTop > 0) {
                        return true;
                    }
                    if (direction === 'up' && el.scrollTop + el.clientHeight < el.scrollHeight - 1) {
                        return true;
                    }
                }
                el = el.parentElement;
            }
            return false;
        }

        function resetPtrVisual() {
            ptrEl.classList.remove('is-dragging', 'is-ready', 'is-refreshing');
            ptrEl.style.opacity = '';
            ptrEl.style.transform = '';
            if (ptrIconSvg) {
                ptrIconSvg.style.transform = '';
            }
            if (ptrLabel) {
                ptrLabel.textContent = 'Tirer pour actualiser';
            }
        }

        function clearTargetTransforms() {
            targets.forEach(function (el) {
                el.classList.remove('is-rubber-snapping');
                el.style.transform = '';
            });
        }

        window.addEventListener('touchstart', function (ev) {
            if (isRefreshing) {
                return;
            }
            if (window.innerWidth > 960 || document.body.classList.contains('drawer-open') || document.querySelector('dialog[open]') || ev.touches.length !== 1) {
                startTarget = null;
                pullMode = null;
                anchorY = null;
                return;
            }
            if (snapTimer) {
                clearTimeout(snapTimer);
                snapTimer = null;
                clearTargetTransforms();
            }
            startX = ev.touches[0].clientX;
            startY = ev.touches[0].clientY;
            startTarget = ev.target;
            pullMode = null;
            anchorY = null;
            currentPull = 0;
            hasVibratedReady = false;

            var topbar = document.querySelector('.topbar');
            var ptrTop = topbar ? Math.max(0, Math.round(topbar.getBoundingClientRect().bottom)) : 10;
            ptrEl.style.setProperty('--ptr-top', ptrTop + 'px');
        }, { passive: true });

        window.addEventListener('touchmove', function (ev) {
            if (isRefreshing || !startTarget || ev.touches.length !== 1) {
                return;
            }
            if (window.innerWidth > 960 || document.body.classList.contains('drawer-open') || document.querySelector('dialog[open]')) {
                return;
            }

            var touch = ev.touches[0];
            var dx = touch.clientX - startX;
            var dy = touch.clientY - startY;

            if (!pullMode) {
                if (Math.abs(dy) <= 8 || Math.abs(dy) <= Math.abs(dx) * 1.15) {
                    return;
                }
                var atTop = window.scrollY <= 1;
                var atBottom = (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2);
                if (atTop && dy > 0 && !canAncestorScroll(startTarget, 'down')) {
                    pullMode = 'top';
                    anchorY = touch.clientY;
                } else if (atBottom && dy < 0 && !canAncestorScroll(startTarget, 'up')) {
                    pullMode = 'bottom';
                    anchorY = touch.clientY;
                } else {
                    startTarget = null;
                    return;
                }
            }

            var rawDelta = touch.clientY - anchorY;
            if ((pullMode === 'top' && rawDelta <= 0) || (pullMode === 'bottom' && rawDelta >= 0)) {
                pullMode = null;
                currentPull = 0;
                hasVibratedReady = false;
                clearTargetTransforms();
                resetPtrVisual();
                return;
            }

            if (ev.cancelable) {
                ev.preventDefault();
            }

            currentPull = rubberBand(rawDelta, pullMode === 'top' ? MAX_PULL_TOP : MAX_PULL_BOTTOM);
            targets.forEach(function (el) {
                el.classList.remove('is-rubber-snapping');
                el.style.transform = 'translate3d(0, ' + currentPull.toFixed(1) + 'px, 0)';
            });

            if (pullMode === 'top') {
                var progress = Math.min(1, currentPull / REFRESH_THRESHOLD);
                var ready = currentPull >= REFRESH_THRESHOLD;
                ptrEl.classList.add('is-dragging');
                ptrEl.classList.toggle('is-ready', ready);
                ptrEl.style.opacity = String(Math.min(1, currentPull / 38));
                var ptrY = Math.max(-36, Math.min(14, currentPull - 46));
                var scale = 0.85 + 0.15 * progress;
                ptrEl.style.transform = 'translate3d(-50%, ' + ptrY.toFixed(1) + 'px, 0) scale(' + scale.toFixed(3) + ')';
                if (ptrIconSvg) {
                    ptrIconSvg.style.transform = 'rotate(' + (progress * 200).toFixed(1) + 'deg)';
                }
                if (ptrLabel) {
                    ptrLabel.textContent = ready ? 'Relâcher pour actualiser' : 'Tirer pour actualiser';
                }
                if (ready && !hasVibratedReady) {
                    hasVibratedReady = true;
                    if (navigator.vibrate) {
                        try {
                            navigator.vibrate(10);
                        } catch (err) {
                            // Ignore si vibration refusée
                        }
                    }
                }
            }
        }, { passive: false });

        function finishSoftRefresh() {
            isRefreshing = false;
            resetPtrVisual();
            targets.forEach(function (el) {
                el.classList.add('is-rubber-snapping');
                el.style.transform = 'translate3d(0, 0, 0)';
            });
            snapTimer = setTimeout(function () {
                snapTimer = null;
                clearTargetTransforms();
            }, 400);
        }

        function endTouchPull() {
            if (isRefreshing) {
                return;
            }
            var mode = pullMode;
            var pulled = currentPull;
            startTarget = null;
            pullMode = null;
            anchorY = null;
            currentPull = 0;
            hasVibratedReady = false;

            if (mode === 'top' && pulled >= REFRESH_THRESHOLD) {
                isRefreshing = true;
                ptrEl.classList.remove('is-dragging', 'is-ready');
                ptrEl.classList.add('is-refreshing');
                ptrEl.style.opacity = '';
                ptrEl.style.transform = '';
                if (ptrIconSvg) {
                    ptrIconSvg.style.transform = '';
                }
                if (ptrLabel) {
                    ptrLabel.textContent = 'Actualisation…';
                }
                targets.forEach(function (el) {
                    el.classList.add('is-rubber-snapping');
                    el.style.transform = 'translate3d(0, 56px, 0)';
                });

                var softEv = new CustomEvent('app:soft-refresh', {
                    cancelable: true,
                    detail: { done: finishSoftRefresh }
                });
                window.dispatchEvent(softEv);
                if (!softEv.defaultPrevented) {
                    setTimeout(function () {
                        window.location.reload();
                    }, 360);
                }
                return;
            }

            if (pulled !== 0) {
                resetPtrVisual();
                targets.forEach(function (el) {
                    el.classList.add('is-rubber-snapping');
                    el.style.transform = 'translate3d(0, 0, 0)';
                });
                snapTimer = setTimeout(function () {
                    snapTimer = null;
                    clearTargetTransforms();
                }, 400);
            }
        }

        window.addEventListener('touchend', endTouchPull, { passive: true });
        window.addEventListener('touchcancel', endTouchPull, { passive: true });
    }

    initMobileOverscroll();

    // -------------------------------------------------------------------------
    // Thème Clair / Sombre (icônes SVG Discord)
    // -------------------------------------------------------------------------
    var themeBtn = document.getElementById('themeToggle');
    var SUN_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
    var MOON_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

    function syncThemeButton() {
        if (!themeBtn) {
            return;
        }
        var current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
        var icon = themeBtn.querySelector('.theme-icon');
        var label = themeBtn.querySelector('.theme-label');
        var inDropdown = themeBtn.classList.contains('discord-menu-item');
        if (icon) {
            icon.innerHTML = current === 'dark' ? SUN_SVG : MOON_SVG;
        }
        if (label) {
            if (inDropdown) {
                label.textContent = current === 'dark' ? 'Thème clair' : 'Thème sombre';
            } else {
                label.textContent = current === 'dark' ? 'Clair' : 'Sombre';
            }
        }
    }

    syncThemeButton();

    if (themeBtn) {
        themeBtn.addEventListener('click', function () {
            var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
            document.documentElement.dataset.theme = next;
            try {
                localStorage.setItem('theme', next);
            } catch (err) {
                // Ignore si localStorage bloqué
            }
            syncThemeButton();
        });
    }

    // -------------------------------------------------------------------------
    // Dropdown Profil Discord & Tiroir mobile (avec inert + focus restore)
    // -------------------------------------------------------------------------
    var profileMenuTrigger = document.getElementById('profileMenuTrigger');
    var profileDropdown = document.getElementById('profileDropdown');
    var mobileMenuBtn = document.getElementById('mobileMenuBtn');
    var mobileDrawer = document.getElementById('mobileDrawer');
    var mobileDrawerBackdrop = document.getElementById('mobileDrawerBackdrop');
    var closeMobileDrawerBtn = document.getElementById('closeMobileDrawer');

    function closeProfileDropdown() {
        if (!profileMenuTrigger || !profileDropdown) {
            return;
        }
        profileDropdown.hidden = true;
        profileMenuTrigger.setAttribute('aria-expanded', 'false');
    }

    function openProfileDropdown() {
        if (!profileMenuTrigger || !profileDropdown) {
            return;
        }
        closeAllDiscordSelects(null);
        closeMobileDrawer(false);
        profileDropdown.hidden = false;
        profileMenuTrigger.setAttribute('aria-expanded', 'true');
    }

    if (profileMenuTrigger && profileDropdown) {
        profileMenuTrigger.addEventListener('click', function (ev) {
            ev.stopPropagation();
            if (profileDropdown.hidden) {
                openProfileDropdown();
            } else {
                closeProfileDropdown();
            }
        });
        profileDropdown.addEventListener('click', function (ev) {
            ev.stopPropagation();
        });
    }

    function openMobileDrawer() {
        if (!mobileDrawer || !mobileDrawerBackdrop || !mobileMenuBtn) {
            return;
        }
        closeProfileDropdown();
        closeAllDiscordSelects(null);
        mobileDrawer.removeAttribute('inert');
        mobileDrawerBackdrop.hidden = false;
        mobileDrawer.classList.add('is-open');
        mobileDrawer.setAttribute('aria-hidden', 'false');
        mobileMenuBtn.setAttribute('aria-expanded', 'true');
        document.body.classList.add('drawer-open');
        if (closeMobileDrawerBtn) {
            closeMobileDrawerBtn.focus();
        }
    }

    function closeMobileDrawer(restoreFocus) {
        if (!mobileDrawer || !mobileDrawerBackdrop || !mobileMenuBtn) {
            return;
        }
        var wasOpen = mobileDrawer.classList.contains('is-open');
        mobileDrawer.classList.remove('is-open');
        mobileDrawer.setAttribute('aria-hidden', 'true');
        mobileDrawer.setAttribute('inert', '');
        mobileDrawerBackdrop.hidden = true;
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('drawer-open');
        if (restoreFocus && wasOpen) {
            mobileMenuBtn.focus();
        }
    }

    if (mobileMenuBtn && mobileDrawer) {
        mobileMenuBtn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            if (mobileDrawer.classList.contains('is-open')) {
                closeMobileDrawer(true);
            } else {
                openMobileDrawer();
            }
        });
    }
    if (closeMobileDrawerBtn) {
        closeMobileDrawerBtn.addEventListener('click', function () {
            closeMobileDrawer(true);
        });
    }
    if (mobileDrawerBackdrop) {
        mobileDrawerBackdrop.addEventListener('click', function () {
            closeMobileDrawer(true);
        });
    }
    window.addEventListener('resize', function () {
        if (window.innerWidth > 860 && mobileDrawer && mobileDrawer.classList.contains('is-open')) {
            closeMobileDrawer(false);
        }
    });

    // -------------------------------------------------------------------------
    // Selects personnalisés façon Discord (data-discord-select)
    // -------------------------------------------------------------------------
    var discordSelectSyncers = [];

    function closeAllDiscordSelects(exceptContainer) {
        document.querySelectorAll('.discord-select.is-open').forEach(function (box) {
            if (exceptContainer && box === exceptContainer) {
                return;
            }
            box.classList.remove('is-open', 'is-dropup');
            var trig = box.querySelector('.discord-select-trigger');
            var menu = box.querySelector('.discord-select-menu');
            if (trig) {
                trig.setAttribute('aria-expanded', 'false');
            }
            if (menu) {
                menu.hidden = true;
            }
        });
    }

    function initDiscordSelects() {
        var CHEVRON_SVG = '<svg class="discord-select-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
        var CHECK_SVG = '<span class="discord-select-check" aria-hidden="true"><svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg></span>';

        document.querySelectorAll('select[data-discord-select]').forEach(function (selectEl) {
            if (selectEl.dataset.discordSelectBound) {
                return;
            }
            selectEl.dataset.discordSelectBound = '1';

            var wrap = document.createElement('div');
            wrap.className = 'discord-select';

            selectEl.parentNode.insertBefore(wrap, selectEl);
            wrap.appendChild(selectEl);
            selectEl.classList.add('discord-select-native');
            selectEl.tabIndex = -1;
            selectEl.setAttribute('aria-hidden', 'true');

            var trigger = document.createElement('button');
            trigger.type = 'button';
            trigger.className = 'discord-select-trigger';
            trigger.setAttribute('aria-haspopup', 'listbox');
            trigger.setAttribute('aria-expanded', 'false');
            if (selectEl.getAttribute('aria-label')) {
                trigger.setAttribute('aria-label', selectEl.getAttribute('aria-label'));
            }

            var valueSpan = document.createElement('span');
            valueSpan.className = 'discord-select-value';
            trigger.appendChild(valueSpan);
            trigger.insertAdjacentHTML('beforeend', CHEVRON_SVG);

            var menu = document.createElement('div');
            menu.className = 'discord-select-menu';
            menu.setAttribute('role', 'listbox');
            menu.hidden = true;

            var optionButtons = [];
            Array.prototype.forEach.call(selectEl.options, function (opt) {
                var optBtn = document.createElement('button');
                optBtn.type = 'button';
                optBtn.className = 'discord-select-option';
                optBtn.setAttribute('role', 'option');
                optBtn.dataset.value = opt.value;

                var lblSpan = document.createElement('span');
                lblSpan.className = 'discord-select-option-label';
                lblSpan.textContent = opt.textContent;
                optBtn.appendChild(lblSpan);
                optBtn.insertAdjacentHTML('beforeend', CHECK_SVG);

                optBtn.addEventListener('click', function (ev) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    var changed = selectEl.value !== opt.value;
                    selectEl.value = opt.value;
                    syncThisSelect();
                    closeAllDiscordSelects(null);
                    trigger.focus();
                    if (changed) {
                        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });

                optBtn.addEventListener('keydown', function (ev) {
                    var idx = optionButtons.indexOf(optBtn);
                    if (ev.key === 'ArrowDown') {
                        ev.preventDefault();
                        var next = optionButtons[(idx + 1) % optionButtons.length];
                        if (next) { next.focus(); }
                    } else if (ev.key === 'ArrowUp') {
                        ev.preventDefault();
                        var prev = optionButtons[(idx - 1 + optionButtons.length) % optionButtons.length];
                        if (prev) { prev.focus(); }
                    } else if (ev.key === 'Escape') {
                        ev.preventDefault();
                        closeAllDiscordSelects(null);
                        trigger.focus();
                    } else if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
                        var ch = normalizeSearch(ev.key);
                        for (var step = 1; step <= optionButtons.length; step++) {
                            var cand = optionButtons[(idx + step) % optionButtons.length];
                            if (!cand.disabled && normalizeSearch(cand.textContent).indexOf(ch) === 0) {
                                cand.focus();
                                break;
                            }
                        }
                    }
                });

                optionButtons.push(optBtn);
                menu.appendChild(optBtn);
            });

            function syncThisSelect() {
                var selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
                valueSpan.textContent = selectedOpt ? selectedOpt.textContent : '';
                optionButtons.forEach(function (btn, idx) {
                    var nativeOpt = selectEl.options[idx];
                    var isSel = btn.dataset.value === selectEl.value;
                    btn.disabled = !!(nativeOpt && nativeOpt.disabled);
                    btn.classList.toggle('is-selected', isSel);
                    btn.setAttribute('aria-selected', isSel ? 'true' : 'false');
                });
            }

            trigger.addEventListener('click', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                var willOpen = menu.hidden;
                closeProfileDropdown();
                closeAllDiscordSelects(willOpen ? wrap : null);
                if (willOpen) {
                    var rect = trigger.getBoundingClientRect();
                    var spaceBelow = window.innerHeight - rect.bottom;
                    wrap.classList.toggle('is-dropup', spaceBelow < 240 && rect.top > spaceBelow);
                    menu.hidden = false;
                    wrap.classList.add('is-open');
                    trigger.setAttribute('aria-expanded', 'true');
                    var selectedBtn = menu.querySelector('.discord-select-option.is-selected') || optionButtons[0];
                    if (selectedBtn) {
                        selectedBtn.focus();
                    }
                } else {
                    menu.hidden = true;
                    wrap.classList.remove('is-open', 'is-dropup');
                    trigger.setAttribute('aria-expanded', 'false');
                }
            });

            selectEl.addEventListener('change', syncThisSelect);
            syncThisSelect();
            discordSelectSyncers.push(syncThisSelect);

            wrap.appendChild(trigger);
            wrap.appendChild(menu);
        });
    }

    initDiscordSelects();

    function syncDiscordSelects() {
        discordSelectSyncers.forEach(function (fn) {
            fn();
        });
    }
    window.syncDiscordSelects = syncDiscordSelects;

    document.addEventListener('click', function (ev) {
        if (!ev.target.closest('.discord-select')) {
            closeAllDiscordSelects(null);
        }
        if (!ev.target.closest('.profile-menu-wrap')) {
            closeProfileDropdown();
        }
    });

    document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') {
            closeProfileDropdown();
            closeAllDiscordSelects(null);
            closeMobileDrawer(true);
        }
    });

    // -------------------------------------------------------------------------
    // Zones d'upload d'image personnalisées (glisser-déposer + réinitialisation)
    // -------------------------------------------------------------------------
    function formatFileSize(bytes) {
        if (!bytes || bytes < 1024) {
            return (bytes || 0) + ' o';
        }
        if (bytes < 1024 * 1024) {
            return Math.round(bytes / 1024) + ' Ko';
        }
        return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' Mo';
    }

    function syncFileDropzone(inputEl) {
        if (!inputEl) {
            return;
        }
        var zone = inputEl.closest('[data-file-dropzone]');
        if (!zone) {
            return;
        }
        var titleEl = zone.querySelector('.file-dropzone-title');
        var subEl = zone.querySelector('.file-dropzone-sub');
        var clearBtn = zone.querySelector('.file-dropzone-clear');
        var file = inputEl.files && inputEl.files[0];

        if (file) {
            zone.classList.add('has-file');
            if (titleEl) {
                titleEl.textContent = file.name;
            }
            if (subEl) {
                subEl.textContent = formatFileSize(file.size) + ' · prêt à envoyer';
            }
            if (clearBtn) {
                clearBtn.hidden = false;
            }
        } else {
            zone.classList.remove('has-file');
            if (titleEl && zone.dataset.defaultTitle) {
                titleEl.textContent = zone.dataset.defaultTitle;
            }
            if (subEl && subEl.dataset.defaultHint) {
                subEl.textContent = subEl.dataset.defaultHint;
            }
            if (clearBtn) {
                clearBtn.hidden = true;
            }
        }
    }

    document.querySelectorAll('[data-file-dropzone]').forEach(function (zone) {
        var input = zone.querySelector('.file-dropzone-input');
        var titleEl = zone.querySelector('.file-dropzone-title');
        var clearBtn = zone.querySelector('.file-dropzone-clear');
        if (!input) {
            return;
        }
        if (titleEl) {
            zone.dataset.defaultTitle = titleEl.textContent;
        }

        zone.addEventListener('click', function (ev) {
            if (ev.target.closest('.file-dropzone-clear') || ev.target === input) {
                return;
            }
            input.click();
        });

        ['dragenter', 'dragover'].forEach(function (evtName) {
            zone.addEventListener(evtName, function (ev) {
                ev.preventDefault();
                zone.classList.add('is-dragover');
            });
        });

        ['dragleave', 'drop'].forEach(function (evtName) {
            zone.addEventListener(evtName, function (ev) {
                ev.preventDefault();
                zone.classList.remove('is-dragover');
            });
        });

        zone.addEventListener('drop', function (ev) {
            var dt = ev.dataTransfer;
            if (!dt || !dt.files || dt.files.length === 0) {
                return;
            }
            try {
                var transfer = new DataTransfer();
                transfer.items.add(dt.files[0]);
                input.files = transfer.files;
                input.dispatchEvent(new Event('change', { bubbles: true }));
            } catch (err) {
                // Fallback si DataTransfer non constructible
            }
        });

        input.addEventListener('change', function () {
            syncFileDropzone(input);
        });

        if (clearBtn) {
            clearBtn.addEventListener('click', function (ev) {
                ev.preventDefault();
                ev.stopPropagation();
                input.value = '';
                syncFileDropzone(input);
                input.dispatchEvent(new Event('change', { bubbles: true }));
            });
        }

        syncFileDropzone(input);
    });

    // -------------------------------------------------------------------------
    // Helpers images & avatars
    // -------------------------------------------------------------------------
    function attachImageFallback(img) {
        if (!img || img.dataset.fallbackBound) {
            return;
        }
        img.dataset.fallbackBound = '1';
        img.addEventListener('error', function () {
            var parent = img.parentElement;
            if (!parent) {
                return;
            }
            var placeholder = document.createElement('div');
            placeholder.className = 'game-cover-placeholder';
            placeholder.innerHTML = svgIcon('alert', 18) + '<span>Image indisponible</span>';
            parent.replaceChild(placeholder, img);
        });
    }

    function replaceBrokenAvatar(img) {
        var parent = img.parentElement;
        if (!parent) {
            return;
        }
        var span = document.createElement('span');
        span.className = (img.className ? img.className + ' ' : 'avatar ') + 'avatar-fallback';
        span.style.background = img.dataset.bg || '#4f46e5';
        span.setAttribute('aria-hidden', 'true');
        span.textContent = img.dataset.initials || '?';
        parent.replaceChild(span, img);
    }

    function attachAvatarFallback(img) {
        if (!img || img.tagName !== 'IMG' || img.dataset.avatarFallbackBound) {
            return;
        }
        img.dataset.avatarFallbackBound = '1';
        if (img.complete && img.naturalWidth === 0) {
            replaceBrokenAvatar(img);
            return;
        }
        img.addEventListener('error', function () {
            replaceBrokenAvatar(img);
        });
    }

    function createAvatarNode(user, sizeClass) {
        if (user.avatar) {
            var img = document.createElement('img');
            img.className = 'avatar ' + sizeClass;
            img.src = user.avatar;
            img.alt = user.pseudo || '';
            img.loading = 'lazy';
            img.dataset.initials = user.initials || '?';
            img.dataset.bg = user.color || '#4f46e5';
            attachAvatarFallback(img);
            return img;
        }
        var fallback = document.createElement('span');
        fallback.className = 'avatar avatar-fallback ' + sizeClass;
        fallback.style.background = user.color || '#4f46e5';
        fallback.setAttribute('aria-hidden', 'true');
        fallback.textContent = user.initials || '?';
        return fallback;
    }

    document.querySelectorAll('.game-cover-img').forEach(attachImageFallback);
    document.querySelectorAll('img.avatar').forEach(attachAvatarFallback);

    // -------------------------------------------------------------------------
    // Fermeture des modales & confirmation anti-missclick renforcée
    // -------------------------------------------------------------------------
    function closeDialogSmooth(dlg) {
        if (!dlg || typeof dlg.close !== 'function' || !dlg.open) {
            return;
        }
        if (prefersReducedMotion) {
            dlg.close();
            return;
        }
        if (dlg.dataset.closing === '1') {
            return;
        }
        dlg.dataset.closing = '1';
        dlg.classList.add('is-closing');
        setTimeout(function () {
            delete dlg.dataset.closing;
            dlg.classList.remove('is-closing');
            if (dlg.open) {
                dlg.close();
            }
        }, 155);
    }

    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-close-modal');
            var dlg = document.getElementById(id);
            closeDialogSmooth(dlg);
        });
    });

    document.querySelectorAll('dialog.modal').forEach(function (dlg) {
        if (dlg.id === 'confirmModal') {
            return;
        }
        dlg.addEventListener('click', function (ev) {
            if (ev.target === dlg) {
                closeDialogSmooth(dlg);
            }
        });
        dlg.addEventListener('cancel', function (ev) {
            if (!prefersReducedMotion) {
                ev.preventDefault();
                closeDialogSmooth(dlg);
            }
        });
    });

    var confirmModal = document.getElementById('confirmModal');
    var confirmModalTitle = document.getElementById('confirmModalTitle');
    var confirmModalMessage = document.getElementById('confirmModalMessage');
    var confirmModalImpact = document.getElementById('confirmModalImpact');
    var confirmCancelBtn = document.getElementById('confirmCancelBtn');
    var confirmCloseBtn = document.getElementById('confirmCloseBtn');
    var confirmOkBtn = document.getElementById('confirmOkBtn');

    function askConfirm(message, confirmLabel, options) {
        var opts = options || {};
        if (!confirmModal || !confirmModalMessage || !confirmOkBtn || !confirmCancelBtn || typeof confirmModal.showModal !== 'function') {
            var plainMsg = opts.impact ? (message + '\n\n' + opts.impact) : message;
            return Promise.resolve(window.confirm(plainMsg));
        }
        return new Promise(function (resolve) {
            if (confirmModalTitle) {
                confirmModalTitle.textContent = opts.title || 'Attention';
            }
            confirmModalMessage.textContent = message;
            if (confirmModalImpact) {
                if (opts.impact) {
                    confirmModalImpact.textContent = opts.impact;
                    confirmModalImpact.hidden = false;
                } else {
                    confirmModalImpact.textContent = '';
                    confirmModalImpact.hidden = true;
                }
            }
            confirmOkBtn.textContent = confirmLabel || 'Supprimer';

            function cleanup(result) {
                confirmOkBtn.removeEventListener('click', onConfirm);
                confirmCancelBtn.removeEventListener('click', onCancel);
                if (confirmCloseBtn) {
                    confirmCloseBtn.removeEventListener('click', onCancel);
                }
                confirmModal.removeEventListener('cancel', onEscape);
                confirmModal.removeEventListener('click', onBackdropClick);
                closeDialogSmooth(confirmModal);
                resolve(result);
            }

            function onConfirm() { cleanup(true); }
            function onCancel() { cleanup(false); }
            function onEscape(ev) { ev.preventDefault(); cleanup(false); }
            function onBackdropClick(ev) { if (ev.target === confirmModal) { cleanup(false); } }

            confirmOkBtn.addEventListener('click', onConfirm);
            confirmCancelBtn.addEventListener('click', onCancel);
            if (confirmCloseBtn) {
                confirmCloseBtn.addEventListener('click', onCancel);
            }
            confirmModal.addEventListener('cancel', onEscape);
            confirmModal.addEventListener('click', onBackdropClick);

            confirmModal.showModal();
            confirmCancelBtn.focus();
        });
    }

    // -------------------------------------------------------------------------
    // Modal : Mon profil (mise à jour DOM live sans recharger la page)
    // -------------------------------------------------------------------------
    var profileModal = document.getElementById('profileModal');
    var openProfileModal = document.getElementById('openProfileModal');
    var pseudoForm = document.getElementById('pseudoForm');
    var profilePseudoInput = document.getElementById('profilePseudoInput');
    var pseudoFeedback = document.getElementById('pseudoFeedback');
    var avatarForm = document.getElementById('avatarForm');
    var modalAvatarInput = document.getElementById('modalAvatarInput');
    var modalAvatarPreview = document.getElementById('modalAvatarPreview');
    var avatarFeedback = document.getElementById('avatarFeedback');
    var removeAvatarBtn = document.getElementById('removeAvatarBtn');

    if (openProfileModal && profileModal) {
        if (modalAvatarPreview && !modalAvatarPreview.dataset.initialHtml) {
            modalAvatarPreview.dataset.initialHtml = modalAvatarPreview.innerHTML;
        }
        openProfileModal.addEventListener('click', function () {
            closeProfileDropdown();
            if (pseudoFeedback) {
                pseudoFeedback.textContent = '';
                pseudoFeedback.className = 'modal-feedback';
            }
            if (avatarFeedback) {
                avatarFeedback.textContent = '';
                avatarFeedback.className = 'modal-feedback';
            }
            if (modalAvatarInput) {
                modalAvatarInput.value = '';
                syncFileDropzone(modalAvatarInput);
            }
            if (modalAvatarPreview && modalAvatarPreview.dataset.initialHtml) {
                modalAvatarPreview.innerHTML = modalAvatarPreview.dataset.initialHtml;
                modalAvatarPreview.querySelectorAll('img.avatar').forEach(attachAvatarFallback);
            }
            profileModal.showModal();
        });
    }

    function finishProfileUpdate(detail) {
        var topName = document.getElementById('currentUserName');
        if (topName && detail.pseudo) {
            topName.textContent = detail.pseudo;
        }
        document.querySelectorAll('[data-drawer-user-name]').forEach(function (el) {
            if (detail.pseudo) {
                el.textContent = detail.pseudo;
            }
        });
        if (profilePseudoInput && detail.pseudo) {
            profilePseudoInput.value = detail.pseudo;
        }
        var topAvatar = document.getElementById('currentUserAvatar');
        if (topAvatar && detail.avatar_html) {
            topAvatar.innerHTML = detail.avatar_html;
            topAvatar.querySelectorAll('img.avatar').forEach(attachAvatarFallback);
        }
        document.querySelectorAll('[data-drawer-user-avatar]').forEach(function (el) {
            if (detail.avatar_html) {
                el.innerHTML = detail.avatar_html;
                el.querySelectorAll('img.avatar').forEach(attachAvatarFallback);
            }
        });
        if (modalAvatarPreview && detail.avatar_html) {
            var previewHtml = detail.avatar_html.replace('avatar-sm', 'avatar-xl');
            modalAvatarPreview.innerHTML = previewHtml;
            modalAvatarPreview.dataset.initialHtml = previewHtml;
            modalAvatarPreview.querySelectorAll('img.avatar').forEach(attachAvatarFallback);
        }
        try {
            window.dispatchEvent(new CustomEvent('profile:updated', { detail: detail }));
        } catch (err) {
            // Ignore si CustomEvent indisponible
        }
        if (profileModal && profileModal.open) {
            setTimeout(function () {
                if (profileModal.open) {
                    closeDialogSmooth(profileModal);
                }
            }, 420);
        }
    }

    if (pseudoForm && profilePseudoInput) {
        pseudoForm.addEventListener('submit', function (ev) {
            ev.preventDefault();
            var fd = new FormData();
            fd.append('action', 'update_pseudo');
            fd.append('pseudo', profilePseudoInput.value.trim());

            postApi(fd).then(function (data) {
                if (!data.ok) {
                    throw new Error(data.error || 'Impossible de modifier le pseudo.');
                }
                if (pseudoFeedback) {
                    pseudoFeedback.className = 'modal-feedback is-success';
                    pseudoFeedback.textContent = 'Pseudo mis à jour !';
                }
                showToast('Pseudo mis à jour : ' + data.pseudo, 'success');
                finishProfileUpdate(data);
            }).catch(function (err) {
                if (pseudoFeedback) {
                    pseudoFeedback.className = 'modal-feedback is-error';
                    pseudoFeedback.textContent = err.message;
                }
            });
        });
    }

    if (modalAvatarInput && modalAvatarPreview) {
        modalAvatarInput.addEventListener('change', function () {
            var file = modalAvatarInput.files && modalAvatarInput.files[0];
            if (!file) {
                if (modalAvatarPreview.dataset.initialHtml) {
                    modalAvatarPreview.innerHTML = modalAvatarPreview.dataset.initialHtml;
                    modalAvatarPreview.querySelectorAll('img.avatar').forEach(attachAvatarFallback);
                }
                return;
            }
            var reader = new FileReader();
            reader.onload = function (ev) {
                modalAvatarPreview.innerHTML = '';
                var img = document.createElement('img');
                img.className = 'avatar avatar-xl';
                img.src = ev.target.result;
                img.alt = 'Aperçu';
                modalAvatarPreview.appendChild(img);
            };
            reader.readAsDataURL(file);
        });
    }

    function handleAvatarResult(data) {
        if (avatarFeedback) {
            avatarFeedback.className = 'modal-feedback is-success';
            avatarFeedback.textContent = 'Photo mise à jour !';
        }
        showToast('Photo de profil mise à jour', 'success');
        finishProfileUpdate(data);
    }

    if (avatarForm) {
        avatarForm.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (!modalAvatarInput || !modalAvatarInput.files || !modalAvatarInput.files[0]) {
                if (avatarFeedback) {
                    avatarFeedback.className = 'modal-feedback is-error';
                    avatarFeedback.textContent = 'Choisis d\'abord une image.';
                }
                return;
            }
            var fd = new FormData(avatarForm);
            fd.append('action', 'update_avatar');
            postApi(fd).then(function (data) {
                if (!data.ok) {
                    throw new Error(data.error || 'Impossible de mettre à jour la photo.');
                }
                handleAvatarResult(data);
            }).catch(function (err) {
                if (avatarFeedback) {
                    avatarFeedback.className = 'modal-feedback is-error';
                    avatarFeedback.textContent = err.message;
                }
            });
        });
    }

    if (removeAvatarBtn) {
        removeAvatarBtn.addEventListener('click', function () {
            askConfirm('Voulez-vous vraiment supprimer votre photo de profil ?', 'Supprimer').then(function (confirmed) {
                if (!confirmed) {
                    return;
                }
                var fd = new FormData();
                fd.append('action', 'update_avatar');
                fd.append('remove_avatar', '1');
                postApi(fd).then(function (data) {
                    if (!data.ok) {
                        throw new Error(data.error || 'Impossible de supprimer la photo.');
                    }
                    handleAvatarResult(data);
                }).catch(function (err) {
                    if (avatarFeedback) {
                        avatarFeedback.className = 'modal-feedback is-error';
                        avatarFeedback.textContent = err.message;
                    }
                });
            });
        });
    }

    // Export public
    window.AppCore = {
        csrfToken: csrfToken,
        prefersReducedMotion: prefersReducedMotion,
        normalizeSearch: normalizeSearch,
        debounce: debounce,
        postApi: postApi,
        svgIcon: svgIcon,
        isPlayerLimitTag: isPlayerLimitTag,
        tagRoleColor: tagRoleColor,
        updateGamesCountBadges: updateGamesCountBadges,
        copyToClipboard: copyToClipboard,
        flipAnimate: flipAnimate,
        showToast: showToast,
        syncDiscordSelects: syncDiscordSelects,
        syncFileDropzone: syncFileDropzone,
        attachImageFallback: attachImageFallback,
        attachAvatarFallback: attachAvatarFallback,
        createAvatarNode: createAvatarNode,
        closeDialogSmooth: closeDialogSmooth,
        askConfirm: askConfirm
    };

    window.askConfirm = askConfirm;
    window.postApi = postApi;
})();
