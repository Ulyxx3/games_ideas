(function () {
    'use strict';

    var csrfMeta = document.querySelector('meta[name="csrf-token"]');
    var csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';
    var prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
    // Élastique overscroll mobile (haut/bas) + Pull-to-Refresh animé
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
            '<span class="ptr-icon">' +
            '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
            '<path d="M21 12a9 9 0 1 1-2.64-6.36"/>' +
            '<path d="M21 3v6h-6"/>' +
            '</svg>' +
            '</span>' +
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
            if (target.closest('dialog[open], .mobile-drawer, .profile-dropdown, .custom-select-menu, input, textarea, select, canvas')) {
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
            ptrEl.classList.remove('is-dragging', 'is-ready');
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
                setTimeout(function () {
                    window.location.reload();
                }, 360);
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
    // Dropdown Profil Discord & Tiroir mobile (menu burger)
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
        closeMobileDrawer();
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
        mobileDrawerBackdrop.hidden = false;
        mobileDrawer.classList.add('is-open');
        mobileDrawer.setAttribute('aria-hidden', 'false');
        mobileMenuBtn.setAttribute('aria-expanded', 'true');
        document.body.classList.add('drawer-open');
    }

    function closeMobileDrawer() {
        if (!mobileDrawer || !mobileDrawerBackdrop || !mobileMenuBtn) {
            return;
        }
        mobileDrawer.classList.remove('is-open');
        mobileDrawer.setAttribute('aria-hidden', 'true');
        mobileDrawerBackdrop.hidden = true;
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
        document.body.classList.remove('drawer-open');
    }

    if (mobileMenuBtn && mobileDrawer) {
        mobileMenuBtn.addEventListener('click', function (ev) {
            ev.stopPropagation();
            if (mobileDrawer.classList.contains('is-open')) {
                closeMobileDrawer();
            } else {
                openMobileDrawer();
            }
        });
    }
    if (closeMobileDrawerBtn) {
        closeMobileDrawerBtn.addEventListener('click', closeMobileDrawer);
    }
    if (mobileDrawerBackdrop) {
        mobileDrawerBackdrop.addEventListener('click', closeMobileDrawer);
    }
    window.addEventListener('resize', function () {
        if (window.innerWidth > 860 && mobileDrawer && mobileDrawer.classList.contains('is-open')) {
            closeMobileDrawer();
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
            box.classList.remove('is-open');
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
                    menu.hidden = false;
                    wrap.classList.add('is-open');
                    trigger.setAttribute('aria-expanded', 'true');
                    var selectedBtn = menu.querySelector('.discord-select-option.is-selected') || optionButtons[0];
                    if (selectedBtn) {
                        selectedBtn.focus();
                    }
                } else {
                    menu.hidden = true;
                    wrap.classList.remove('is-open');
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

    window.syncDiscordSelects = function () {
        discordSelectSyncers.forEach(function (fn) {
            fn();
        });
    };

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
            closeMobileDrawer();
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
    // Repli propre si une image de jeu échoue à charger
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
            placeholder.textContent = '🎮 Image indisponible';
            parent.replaceChild(placeholder, img);
        });
    }

    document.querySelectorAll('.game-cover-img').forEach(attachImageFallback);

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

    document.querySelectorAll('img.avatar').forEach(attachAvatarFallback);

    // -------------------------------------------------------------------------
    // Aperçus d'images avant upload
    // -------------------------------------------------------------------------
    var createAvatarInput = document.getElementById('createAvatarInput');
    var createAvatarPreview = document.getElementById('createAvatarPreview');
    if (createAvatarInput && createAvatarPreview) {
        createAvatarInput.addEventListener('change', function () {
            var file = createAvatarInput.files && createAvatarInput.files[0];
            if (!file) {
                createAvatarPreview.innerHTML = '<span>?</span>';
                return;
            }
            var reader = new FileReader();
            reader.onload = function (ev) {
                createAvatarPreview.innerHTML = '';
                var img = document.createElement('img');
                img.src = ev.target.result;
                img.alt = 'Aperçu';
                createAvatarPreview.appendChild(img);
            };
            reader.readAsDataURL(file);
        });
    }

    function syncCoverUploader(boxEl) {
        if (boxEl && typeof boxEl._syncCover === 'function') {
            boxEl._syncCover();
        }
    }

    function initCoverUploaders() {
        document.querySelectorAll('.cover-upload-box[data-cover-uploader]').forEach(function (boxEl) {
            var fileInput = boxEl.querySelector('.cover-upload-input');
            var previewImg = boxEl.querySelector('.cover-upload-preview');
            var clearBtn = boxEl.querySelector('.cover-upload-clear');
            var formScope = boxEl.closest('form') || document;
            var urlInput = formScope.querySelector('[data-cover-url-input]');
            var syncToken = 0;

            function showPreview(src) {
                if (!previewImg) {
                    return;
                }
                previewImg.src = src;
                previewImg.hidden = false;
                boxEl.classList.add('has-preview');
                if (clearBtn) {
                    clearBtn.hidden = false;
                }
            }

            function clearPreview() {
                if (previewImg) {
                    previewImg.hidden = true;
                    previewImg.removeAttribute('src');
                }
                boxEl.classList.remove('has-preview');
                if (clearBtn) {
                    clearBtn.hidden = true;
                }
            }

            function sync() {
                var token = ++syncToken;
                var file = fileInput && fileInput.files && fileInput.files[0];
                if (file) {
                    var reader = new FileReader();
                    reader.onload = function (ev) {
                        if (token !== syncToken) {
                            return;
                        }
                        showPreview(ev.target.result);
                    };
                    reader.readAsDataURL(file);
                    return;
                }

                var rawUrl = urlInput ? urlInput.value.trim() : '';
                if (rawUrl !== '') {
                    showPreview(rawUrl);
                    return;
                }

                clearPreview();
            }

            boxEl._syncCover = sync;

            if (previewImg) {
                previewImg.addEventListener('error', function () {
                    var hasLocalFile = fileInput && fileInput.files && fileInput.files.length > 0;
                    if (!hasLocalFile) {
                        clearPreview();
                    }
                });
            }

            boxEl.addEventListener('click', function (ev) {
                if (ev.target.closest('.cover-upload-clear') || ev.target === fileInput) {
                    return;
                }
                if (fileInput) {
                    fileInput.click();
                }
            });

            boxEl.addEventListener('keydown', function (ev) {
                if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === boxEl) {
                    ev.preventDefault();
                    if (fileInput) {
                        fileInput.click();
                    }
                }
            });

            boxEl.addEventListener('dragenter', function (ev) {
                ev.preventDefault();
                boxEl.classList.add('is-dragover');
            });

            boxEl.addEventListener('dragover', function (ev) {
                ev.preventDefault();
                boxEl.classList.add('is-dragover');
            });

            boxEl.addEventListener('dragleave', function (ev) {
                if (ev.relatedTarget && boxEl.contains(ev.relatedTarget)) {
                    return;
                }
                boxEl.classList.remove('is-dragover');
            });

            boxEl.addEventListener('drop', function (ev) {
                ev.preventDefault();
                boxEl.classList.remove('is-dragover');
                if (!fileInput || !ev.dataTransfer || !ev.dataTransfer.files || ev.dataTransfer.files.length === 0) {
                    return;
                }
                if (typeof DataTransfer !== 'undefined') {
                    var dt = new DataTransfer();
                    dt.items.add(ev.dataTransfer.files[0]);
                    fileInput.files = dt.files;
                }
                sync();
            });

            if (fileInput) {
                fileInput.addEventListener('change', sync);
            }

            if (urlInput) {
                urlInput.addEventListener('input', sync);
                urlInput.addEventListener('change', sync);
            }

            if (clearBtn) {
                clearBtn.addEventListener('click', function (ev) {
                    ev.preventDefault();
                    ev.stopPropagation();
                    if (fileInput && fileInput.files && fileInput.files.length > 0) {
                        fileInput.value = '';
                        sync();
                        return;
                    }
                    if (urlInput && urlInput.value.trim() !== '') {
                        urlInput.value = '';
                    }
                    sync();
                });
            }

            sync();
        });
    }

    initCoverUploaders();

    // -------------------------------------------------------------------------
    // Helper API JSON & utilitaires
    // -------------------------------------------------------------------------
    function normalizeSearch(str) {
        var s = String(str || '').toLowerCase().trim();
        if (typeof s.normalize === 'function') {
            s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        }
        return s;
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

    // -------------------------------------------------------------------------
    // Votes en direct & pilules glissantes (Intéressé / Pas intéressé / Possession)
    // -------------------------------------------------------------------------
    var INTEREST_TONES = { '1': 'tone-yes', '2': 'tone-maybe', '0': 'tone-no' };
    var OWNED_TONES = { '1': 'tone-owned', '2': 'tone-family' };

    function syncRowPillIndicator(rowEl, toneMap, animate) {
        if (!rowEl) {
            return;
        }
        var indicator = rowEl.querySelector('.vote-pill-indicator');
        if (!indicator) {
            return;
        }
        if (!animate) {
            indicator.classList.remove('is-ready');
        }
        var activeBtn = rowEl.querySelector('.vote-btn.is-active');
        Object.keys(toneMap).forEach(function (k) {
            indicator.classList.remove(toneMap[k]);
        });

        if (!activeBtn || activeBtn.offsetWidth === 0 || activeBtn.offsetHeight === 0) {
            indicator.classList.remove('is-visible');
        } else {
            var val = activeBtn.dataset.voteInterest !== undefined
                ? activeBtn.dataset.voteInterest
                : activeBtn.dataset.voteOwned;
            var tone = toneMap[String(val)];
            if (tone) {
                indicator.classList.add(tone);
            }
            indicator.style.transform = 'translate3d(' + activeBtn.offsetLeft + 'px, ' + activeBtn.offsetTop + 'px, 0)';
            indicator.style.width = activeBtn.offsetWidth + 'px';
            indicator.style.height = activeBtn.offsetHeight + 'px';
            indicator.classList.add('is-visible');
        }

        if (!animate && !prefersReducedMotion) {
            void indicator.offsetWidth;
            window.requestAnimationFrame(function () {
                indicator.classList.add('is-ready');
            });
        }
    }

    function syncVoteIndicators(controlsEl, animate) {
        if (!controlsEl) {
            return;
        }
        controlsEl.classList.add('has-pill-indicators');
        syncRowPillIndicator(controlsEl.querySelector('.vote-interest-row'), INTEREST_TONES, animate);
        syncRowPillIndicator(controlsEl.querySelector('.vote-owned-row'), OWNED_TONES, animate);
    }

    function syncAllVoteIndicators(animate) {
        document.querySelectorAll('.vote-controls').forEach(function (ctrl) {
            syncVoteIndicators(ctrl, animate);
        });
    }

    syncAllVoteIndicators(false);

    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () {
            syncAllVoteIndicators(false);
        });
    }

    var resizeVoteTimer = 0;
    window.addEventListener('resize', function () {
        if (resizeVoteTimer) {
            window.cancelAnimationFrame(resizeVoteTimer);
        }
        resizeVoteTimer = window.requestAnimationFrame(function () {
            syncAllVoteIndicators(false);
        });
    });

    function updateVoteUI(controlsEl, interested, owned) {
        controlsEl.dataset.interested = interested === null ? '' : String(interested);
        controlsEl.dataset.owned = String(owned);

        var btnYes = controlsEl.querySelector('[data-vote-interest="1"]');
        var btnMaybe = controlsEl.querySelector('[data-vote-interest="2"]');
        var btnNo = controlsEl.querySelector('[data-vote-interest="0"]');
        var btnOwned = controlsEl.querySelector('[data-vote-owned="1"]');
        var btnFamily = controlsEl.querySelector('[data-vote-owned="2"]');

        if (btnYes) {
            var yesActive = interested === 1;
            btnYes.classList.toggle('is-active', yesActive);
            btnYes.setAttribute('aria-pressed', yesActive ? 'true' : 'false');
        }
        if (btnMaybe) {
            var maybeActive = interested === 2;
            btnMaybe.classList.toggle('is-active', maybeActive);
            btnMaybe.setAttribute('aria-pressed', maybeActive ? 'true' : 'false');
        }
        if (btnNo) {
            var noActive = interested === 0;
            btnNo.classList.toggle('is-active', noActive);
            btnNo.setAttribute('aria-pressed', noActive ? 'true' : 'false');
        }
        if (btnOwned) {
            var ownedActive = owned === 1;
            btnOwned.classList.toggle('is-active', ownedActive);
            btnOwned.setAttribute('aria-pressed', ownedActive ? 'true' : 'false');
            btnOwned.textContent = ownedActive ? '✅ J\'ai le jeu' : '⬜ J\'ai le jeu';
        }
        if (btnFamily) {
            var familyActive = owned === 2;
            btnFamily.classList.toggle('is-active', familyActive);
            btnFamily.setAttribute('aria-pressed', familyActive ? 'true' : 'false');
            btnFamily.textContent = familyActive ? '✅ Famille Steam' : '⬜ Famille Steam';
        }

        syncVoteIndicators(controlsEl, !prefersReducedMotion);
    }

    var inFlightVoteByGame = {};
    var pendingVoteByGame = {};

    function flushVoteRequest(controlsEl, gameId, nextInterested, nextOwned) {
        inFlightVoteByGame[gameId] = true;
        var statusEl = controlsEl.querySelector('.vote-status');

        if (statusEl) {
            statusEl.classList.remove('is-error');
            statusEl.textContent = 'Enregistrement...';
        }

        var fd = new FormData();
        fd.append('action', 'vote');
        fd.append('game_id', gameId);
        fd.append('interested', nextInterested === null ? '' : String(nextInterested));
        fd.append('owned', String(nextOwned));

        postApi(fd).then(function (data) {
            if (!data.ok) {
                throw new Error(data.error || 'Erreur lors du vote.');
            }
            if (!pendingVoteByGame[gameId]) {
                updateVoteUI(controlsEl, data.interested, data.owned);
            }

            var votersPanel = document.querySelector('[data-voters-panel="' + gameId + '"]');
            var votersContent = votersPanel ? votersPanel.querySelector('.voters-content') : null;
            if (votersContent) {
                if (typeof votersPanel._cleanupMorph === 'function') {
                    votersPanel._cleanupMorph();
                }
                var wasExpanded = votersPanel.classList.contains('is-expanded');
                votersContent.innerHTML = data.voters_html;
                votersContent.querySelectorAll('img.avatar').forEach(attachAvatarFallback);

                var newTrigger = votersContent.querySelector('.voters-compact-trigger');
                if (wasExpanded && newTrigger) {
                    newTrigger.setAttribute('aria-expanded', 'true');
                } else {
                    votersPanel.classList.remove('is-expanded');
                }
            }

            var gameRow = controlsEl.closest('.game-row');
            if (gameRow && hideVotedActive) {
                gameRow.classList.toggle('is-just-voted', data.interested !== null);
            }
            syncHideVotedControls();

            if (statusEl && !pendingVoteByGame[gameId]) {
                statusEl.textContent = 'Enregistré';
                setTimeout(function () {
                    if (statusEl.textContent === 'Enregistré') {
                        statusEl.textContent = '';
                    }
                }, 1400);
            }
        }).catch(function (err) {
            if (statusEl) {
                statusEl.classList.add('is-error');
                statusEl.textContent = err.message || 'Erreur réseau.';
            }
        }).finally(function () {
            delete inFlightVoteByGame[gameId];
            var queued = pendingVoteByGame[gameId];
            if (queued) {
                delete pendingVoteByGame[gameId];
                flushVoteRequest(queued.controlsEl, gameId, queued.nextInterested, queued.nextOwned);
            }
        });
    }

    function sendVote(controlsEl, nextInterested, nextOwned) {
        var gameId = String(controlsEl.dataset.gameId || '');
        if (!gameId) {
            return;
        }
        updateVoteUI(controlsEl, nextInterested, nextOwned);
        if (inFlightVoteByGame[gameId]) {
            pendingVoteByGame[gameId] = {
                controlsEl: controlsEl,
                nextInterested: nextInterested,
                nextOwned: nextOwned
            };
            return;
        }
        flushVoteRequest(controlsEl, gameId, nextInterested, nextOwned);
    }

    // -------------------------------------------------------------------------
    // Filtrer les jeux déjà votés + recherche rapide sur index.php
    // -------------------------------------------------------------------------
    var HIDE_VOTED_STORAGE_KEY = 'games_ideas_hide_voted';
    var listSearchInput = document.getElementById('listSearch');
    var clearListSearchBtn = document.getElementById('clearListSearchBtn');
    var noSearchResultsNotice = document.getElementById('noSearchResultsNotice');
    var toggleHideVotedInput = document.getElementById('toggleHideVotedInput');
    var toggleHideVotedLabel = toggleHideVotedInput
        ? toggleHideVotedInput.closest('.discord-switch').querySelector('.discord-switch-label')
        : null;
    var reapplyHideVotedBtn = document.getElementById('reapplyHideVotedBtn');
    var allVotedNotice = document.getElementById('allVotedNotice');
    var showAllGamesBtn = document.getElementById('showAllGamesBtn');
    var hideVotedActive = false;

    try {
        hideVotedActive = sessionStorage.getItem(HIDE_VOTED_STORAGE_KEY) === '1';
    } catch (err) {
        hideVotedActive = false;
    }

    function persistHideVoted() {
        try {
            sessionStorage.setItem(HIDE_VOTED_STORAGE_KEY, hideVotedActive ? '1' : '0');
        } catch (err) {
            // Ignore si sessionStorage bloqué
        }
    }

    function countUnvotedGames() {
        var count = 0;
        document.querySelectorAll('.game-row .vote-controls').forEach(function (ctrl) {
            if (ctrl.dataset.interested === '') {
                count++;
            }
        });
        return count;
    }

    function syncHideVotedControls() {
        if (toggleHideVotedInput) {
            var unvoted = countUnvotedGames();
            toggleHideVotedInput.checked = hideVotedActive;
            if (toggleHideVotedLabel) {
                toggleHideVotedLabel.textContent = 'Masquer déjà votés (' + unvoted + ' restant' + (unvoted > 1 ? 's' : '') + ')';
            }
        }

        if (reapplyHideVotedBtn) {
            var justVotedVisible = document.querySelectorAll('.game-row.is-just-voted:not([hidden])').length;
            reapplyHideVotedBtn.hidden = !hideVotedActive || justVotedVisible === 0;
            if (!reapplyHideVotedBtn.hidden) {
                reapplyHideVotedBtn.textContent = 'Masquer les nouveaux votés (' + justVotedVisible + ')';
            }
        }

        var visibleRows = document.querySelectorAll('.game-row:not([hidden])').length;
        var hasSearch = listSearchInput && normalizeSearch(listSearchInput.value) !== '';

        if (noSearchResultsNotice) {
            noSearchResultsNotice.hidden = !(hasSearch && visibleRows === 0);
        }
        if (allVotedNotice) {
            allVotedNotice.hidden = !(hideVotedActive && !hasSearch && visibleRows === 0);
        }
    }

    function applyIndexFilters(resetJustVoted) {
        var q = listSearchInput ? normalizeSearch(listSearchInput.value) : '';

        document.querySelectorAll('.game-row').forEach(function (row) {
            if (resetJustVoted) {
                row.classList.remove('is-just-voted');
            }

            var ctrl = row.querySelector('.vote-controls');
            var hasInterestVote = ctrl && ctrl.dataset.interested !== '';
            var hiddenByVoted = hideVotedActive && hasInterestVote && !row.classList.contains('is-just-voted');

            var hiddenBySearch = false;
            if (q !== '') {
                var titleNode = row.querySelector('.game-title');
                var descNode = row.querySelector('.game-desc');
                var tagNodes = row.querySelectorAll('.tag-name');
                var tagsText = [];
                tagNodes.forEach(function (tn) {
                    tagsText.push(tn.textContent);
                });
                var hay = normalizeSearch(
                    (titleNode ? titleNode.textContent : '') + ' ' +
                    (descNode ? descNode.textContent : '') + ' ' +
                    tagsText.join(' ')
                );
                hiddenBySearch = hay.indexOf(q) === -1;
            }

            row.hidden = !!(hiddenByVoted || hiddenBySearch);
            if (!row.hidden && row.classList.contains('anim-reveal') && !row.classList.contains('is-visible')) {
                var rect = row.getBoundingClientRect();
                if (rect.top < window.innerHeight + 120) {
                    row.classList.add('is-visible');
                }
            }
        });
        syncHideVotedControls();
        syncAllVoteIndicators(false);
    }

    function initCardReveal() {
        var rows = document.querySelectorAll('.game-row');
        if (prefersReducedMotion || rows.length === 0) {
            return;
        }
        var observer = null;
        if ('IntersectionObserver' in window) {
            observer = new IntersectionObserver(function (entries) {
                entries.forEach(function (entry) {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                        observer.unobserve(entry.target);
                    }
                });
            }, { rootMargin: '60px 0px', threshold: 0.03 });
        }

        var aboveIdx = 0;
        var vpHeight = window.innerHeight || 900;
        rows.forEach(function (row) {
            row.classList.add('anim-reveal');
            if (row.hidden) {
                if (observer) {
                    observer.observe(row);
                }
                return;
            }
            var rect = row.getBoundingClientRect();
            if (rect.top < vpHeight + 40) {
                row.style.setProperty('--reveal-delay', (Math.min(aboveIdx, 5) * 28) + 'ms');
                aboveIdx++;
                window.requestAnimationFrame(function () {
                    row.classList.add('is-visible');
                });
            } else if (observer) {
                observer.observe(row);
            } else {
                row.classList.add('is-visible');
            }
        });
    }

    initCardReveal();

    if (listSearchInput) {
        listSearchInput.addEventListener('input', function () {
            applyIndexFilters(false);
        });
    }

    if (clearListSearchBtn && listSearchInput) {
        clearListSearchBtn.addEventListener('click', function () {
            listSearchInput.value = '';
            applyIndexFilters(false);
            listSearchInput.focus();
        });
    }

    if (toggleHideVotedInput) {
        toggleHideVotedInput.checked = hideVotedActive;
        toggleHideVotedInput.addEventListener('change', function () {
            hideVotedActive = !!toggleHideVotedInput.checked;
            persistHideVoted();
            applyIndexFilters(true);
        });
        applyIndexFilters(true);
    }

    if (reapplyHideVotedBtn) {
        reapplyHideVotedBtn.addEventListener('click', function () {
            applyIndexFilters(true);
        });
    }

    if (showAllGamesBtn) {
        showAllGamesBtn.addEventListener('click', function () {
            hideVotedActive = false;
            persistHideVoted();
            applyIndexFilters(true);
        });
    }

    document.addEventListener('click', function (ev) {
        var adminLoginBtn = ev.target.closest('.js-admin-login-trigger');
        if (adminLoginBtn) {
            var adminModal = document.getElementById('adminLoginModal');
            var adminUidInput = document.getElementById('adminLoginUserId');
            var adminTitle = document.getElementById('adminLoginTitle');
            var adminPassInput = document.getElementById('adminPasswordInput');
            if (adminModal && adminUidInput && typeof adminModal.showModal === 'function') {
                adminUidInput.value = adminLoginBtn.dataset.userId || '';
                if (adminTitle) {
                    adminTitle.textContent = 'Connexion — ' + (adminLoginBtn.dataset.pseudo || 'Admin');
                }
                if (adminPassInput) {
                    adminPassInput.value = '';
                }
                adminModal.showModal();
                if (adminPassInput) {
                    adminPassInput.focus();
                }
            }
            return;
        }

        function relRect(el, box) {
            var r = el.getBoundingClientRect();
            return {
                x: r.left - box.left,
                y: r.top - box.top,
                w: r.width,
                h: r.height
            };
        }

        function toggleVotersPanelSmooth(panel) {
            if (!panel) {
                return;
            }
            if (typeof panel._cleanupMorph === 'function') {
                panel._cleanupMorph();
            }

            var votersContent = panel.querySelector('.voters-content');
            var nextExpanded = !panel.classList.contains('is-expanded');
            var compactTrig = panel.querySelector('.voters-compact-trigger');
            if (compactTrig) {
                compactTrig.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
            }

            if (prefersReducedMotion || !votersContent) {
                panel.classList.toggle('is-expanded', nextExpanded);
                return;
            }

            var startBox = votersContent.getBoundingClientRect();
            var startHeight = startBox.height;
            var fromMap = {};

            if (nextExpanded) {
                votersContent.querySelectorAll('.voter-ring[data-voter-id]').forEach(function (ring) {
                    var uid = ring.getAttribute('data-voter-id');
                    var av = ring.querySelector('.avatar');
                    if (!uid || !av) {
                        return;
                    }
                    var cs = window.getComputedStyle(ring);
                    var dot = ring.querySelector('.voter-ring-dot[data-voter-dot]');
                    fromMap[uid] = {
                        ringRect: relRect(ring, startBox),
                        ringColor: cs.borderColor,
                        ringStyle: cs.borderStyle || 'solid',
                        avatarEl: av,
                        dotEl: dot,
                        dotRect: dot ? relRect(dot, startBox) : null,
                        dotType: dot ? dot.getAttribute('data-owned-type') : null
                    };
                });
            } else {
                votersContent.querySelectorAll('.voter-chip[data-voter-id]').forEach(function (chip) {
                    var uid = chip.getAttribute('data-voter-id');
                    var av = chip.querySelector('.avatar');
                    if (!uid || !av) {
                        return;
                    }
                    var badge = chip.querySelector('[data-voter-badge]');
                    fromMap[uid] = {
                        avatarEl: av,
                        avatarRect: relRect(av, startBox),
                        badgeEl: badge,
                        badgeRect: badge ? relRect(badge, startBox) : null,
                        badgeText: badge ? badge.textContent.trim() : '',
                        badgeType: badge ? badge.getAttribute('data-owned-type') : null
                    };
                });
            }

            panel.classList.add('is-morphing');
            panel.classList.toggle('is-expanded', nextExpanded);

            var endBox = votersContent.getBoundingClientRect();
            var endHeight = endBox.height;
            var toMap = {};

            if (nextExpanded) {
                votersContent.querySelectorAll('.voter-chip[data-voter-id]').forEach(function (chip) {
                    var uid = chip.getAttribute('data-voter-id');
                    var av = chip.querySelector('.avatar');
                    if (!uid || !av) {
                        return;
                    }
                    var badge = chip.querySelector('[data-voter-badge]');
                    toMap[uid] = {
                        chipEl: chip,
                        avatarEl: av,
                        avatarRect: relRect(av, endBox),
                        badgeEl: badge,
                        badgeRect: badge ? relRect(badge, endBox) : null,
                        badgeText: badge ? badge.textContent.trim() : '',
                        badgeType: badge ? badge.getAttribute('data-owned-type') : null
                    };
                });
            } else {
                votersContent.querySelectorAll('.voter-ring[data-voter-id]').forEach(function (ring) {
                    var uid = ring.getAttribute('data-voter-id');
                    var av = ring.querySelector('.avatar');
                    if (!uid || !av) {
                        return;
                    }
                    var cs = window.getComputedStyle(ring);
                    var dot = ring.querySelector('.voter-ring-dot[data-voter-dot]');
                    toMap[uid] = {
                        ringEl: ring,
                        ringRect: relRect(ring, endBox),
                        ringColor: cs.borderColor,
                        ringStyle: cs.borderStyle || 'solid',
                        avatarEl: av,
                        dotEl: dot,
                        dotRect: dot ? relRect(dot, endBox) : null,
                        dotType: dot ? dot.getAttribute('data-owned-type') : null
                    };
                });
            }

            var hiddenEls = [];
            var fadeEls = [];

            if (nextExpanded) {
                Object.keys(toMap).forEach(function (uid) {
                    if (!fromMap[uid]) {
                        return;
                    }
                    toMap[uid].avatarEl.classList.add('is-morph-hidden');
                    hiddenEls.push(toMap[uid].avatarEl);
                    if (fromMap[uid].dotRect && toMap[uid].badgeRect && toMap[uid].badgeEl) {
                        toMap[uid].badgeEl.classList.add('is-morph-hidden');
                        hiddenEls.push(toMap[uid].badgeEl);
                    }
                });
                votersContent.querySelectorAll('.voter-group-title, .voter-name, .voters-collapse-hint').forEach(function (el, idx) {
                    el.classList.add('voter-morph-fade');
                    el.style.transitionDelay = (45 + idx * 18) + 'ms';
                    fadeEls.push(el);
                });
            } else {
                Object.keys(toMap).forEach(function (uid) {
                    if (!fromMap[uid]) {
                        return;
                    }
                    toMap[uid].ringEl.classList.add('is-morph-hidden');
                    hiddenEls.push(toMap[uid].ringEl);
                });
                votersContent.querySelectorAll('.voters-expand-hint').forEach(function (el) {
                    el.classList.add('voter-morph-fade');
                    el.style.transitionDelay = '90ms';
                    fadeEls.push(el);
                });
            }

            votersContent.style.height = startHeight + 'px';
            votersContent.style.overflow = nextExpanded ? 'hidden' : 'visible';

            var layer = document.createElement('div');
            layer.className = 'voter-morph-layer';
            layer.setAttribute('aria-hidden', 'true');
            votersContent.appendChild(layer);

            var avatarAnimations = [];
            var badgeAnimations = [];

            Object.keys(toMap).forEach(function (uid) {
                var from = fromMap[uid];
                var to = toMap[uid];
                if (!from) {
                    return;
                }

                var avatarClone = from.avatarEl.cloneNode(true);
                avatarClone.removeAttribute('id');

                var ghostAvatar = document.createElement('div');
                ghostAvatar.className = 'voter-morph-avatar';
                ghostAvatar.appendChild(avatarClone);

                if (nextExpanded) {
                    ghostAvatar.style.transform = 'translate3d(' + from.ringRect.x + 'px, ' + from.ringRect.y + 'px, 0)';
                    ghostAvatar.style.width = from.ringRect.w + 'px';
                    ghostAvatar.style.height = from.ringRect.h + 'px';
                    ghostAvatar.style.padding = '2px';
                    ghostAvatar.style.border = '2.5px ' + from.ringStyle + ' ' + from.ringColor;
                } else {
                    ghostAvatar.style.transform = 'translate3d(' + from.avatarRect.x + 'px, ' + from.avatarRect.y + 'px, 0)';
                    ghostAvatar.style.width = from.avatarRect.w + 'px';
                    ghostAvatar.style.height = from.avatarRect.h + 'px';
                    ghostAvatar.style.padding = '0px';
                    ghostAvatar.style.border = '0px ' + to.ringStyle + ' transparent';
                }

                layer.appendChild(ghostAvatar);
                avatarAnimations.push({
                    el: ghostAvatar,
                    to: to,
                    nextExpanded: nextExpanded
                });

                if (nextExpanded && from.dotRect && to.badgeRect) {
                    var badgeType = to.badgeType === 'family' ? 'family' : 'owned';
                    var ghostBadge = document.createElement('div');
                    ghostBadge.className = 'voter-morph-badge is-' + badgeType;
                    var badgeLabel = document.createElement('span');
                    badgeLabel.className = 'voter-morph-badge-label';
                    badgeLabel.textContent = to.badgeText || (badgeType === 'family' ? 'Famille' : 'Possède');
                    ghostBadge.appendChild(badgeLabel);

                    ghostBadge.style.transform = 'translate3d(' + from.dotRect.x + 'px, ' + from.dotRect.y + 'px, 0)';
                    ghostBadge.style.width = from.dotRect.w + 'px';
                    ghostBadge.style.height = from.dotRect.h + 'px';
                    ghostBadge.style.borderRadius = '999px';
                    ghostBadge.style.backgroundColor = from.dotType === 'family' ? 'var(--family)' : 'var(--owned)';
                    ghostBadge.style.border = '2px solid var(--surface)';
                    badgeLabel.style.opacity = '0';
                    badgeLabel.style.transform = 'scale(0.35)';

                    layer.appendChild(ghostBadge);
                    badgeAnimations.push({
                        el: ghostBadge,
                        label: badgeLabel,
                        toRect: to.badgeRect,
                        toType: badgeType,
                        expanding: true
                    });
                } else if (!nextExpanded && from.badgeRect && to.dotRect) {
                    var collapseType = from.badgeType === 'family' ? 'family' : 'owned';
                    var ghostCollapseBadge = document.createElement('div');
                    ghostCollapseBadge.className = 'voter-morph-badge is-' + collapseType;
                    var collapseLabel = document.createElement('span');
                    collapseLabel.className = 'voter-morph-badge-label';
                    collapseLabel.textContent = from.badgeText || (collapseType === 'family' ? 'Famille' : 'Possède');
                    ghostCollapseBadge.appendChild(collapseLabel);

                    ghostCollapseBadge.style.transform = 'translate3d(' + from.badgeRect.x + 'px, ' + from.badgeRect.y + 'px, 0)';
                    ghostCollapseBadge.style.width = from.badgeRect.w + 'px';
                    ghostCollapseBadge.style.height = from.badgeRect.h + 'px';
                    ghostCollapseBadge.style.borderRadius = '4px';
                    ghostCollapseBadge.style.backgroundColor = collapseType === 'family' ? 'var(--family-soft)' : 'var(--owned-soft)';
                    ghostCollapseBadge.style.border = '0px solid var(--surface)';
                    collapseLabel.style.opacity = '1';
                    collapseLabel.style.transform = 'scale(1)';

                    layer.appendChild(ghostCollapseBadge);
                    badgeAnimations.push({
                        el: ghostCollapseBadge,
                        label: collapseLabel,
                        toRect: to.dotRect,
                        toType: to.dotType === 'family' ? 'family' : 'owned',
                        expanding: false
                    });
                }
            });

            void votersContent.offsetHeight;

            votersContent.style.transition = 'height 310ms var(--ease-smooth)';
            votersContent.style.height = endHeight + 'px';

            avatarAnimations.forEach(function (item) {
                var el = item.el;
                el.style.transition = 'transform 310ms var(--ease-spring), width 290ms var(--ease-smooth), height 290ms var(--ease-smooth), padding 240ms var(--ease-smooth), border-width 220ms ease, border-color 200ms ease';
                if (item.nextExpanded) {
                    el.style.transform = 'translate3d(' + item.to.avatarRect.x + 'px, ' + item.to.avatarRect.y + 'px, 0)';
                    el.style.width = item.to.avatarRect.w + 'px';
                    el.style.height = item.to.avatarRect.h + 'px';
                    el.style.padding = '0px';
                    el.style.borderWidth = '0px';
                    el.style.borderColor = 'transparent';
                } else {
                    el.style.transform = 'translate3d(' + item.to.ringRect.x + 'px, ' + item.to.ringRect.y + 'px, 0)';
                    el.style.width = item.to.ringRect.w + 'px';
                    el.style.height = item.to.ringRect.h + 'px';
                    el.style.padding = '2px';
                    el.style.borderWidth = '2.5px';
                    el.style.borderColor = item.to.ringColor;
                }
            });

            badgeAnimations.forEach(function (item) {
                var el = item.el;
                var lbl = item.label;
                el.style.transition = 'transform 310ms var(--ease-spring), width 300ms var(--ease-spring), height 280ms var(--ease-smooth), border-radius 260ms var(--ease-smooth), background-color 240ms ease, border-width 200ms ease';
                el.style.transform = 'translate3d(' + item.toRect.x + 'px, ' + item.toRect.y + 'px, 0)';
                el.style.width = item.toRect.w + 'px';
                el.style.height = item.toRect.h + 'px';
                if (item.expanding) {
                    el.style.borderRadius = '4px';
                    el.style.backgroundColor = item.toType === 'family' ? 'var(--family-soft)' : 'var(--owned-soft)';
                    el.style.borderWidth = '0px';
                    el.style.borderColor = 'transparent';
                    lbl.style.transition = 'opacity 180ms ease 85ms, transform 240ms var(--ease-spring) 85ms';
                    lbl.style.opacity = '1';
                    lbl.style.transform = 'scale(1)';
                } else {
                    el.style.borderRadius = '999px';
                    el.style.backgroundColor = item.toType === 'family' ? 'var(--family)' : 'var(--owned)';
                    el.style.borderWidth = '2px';
                    el.style.borderColor = 'var(--surface)';
                    lbl.style.transition = 'opacity 95ms ease 0ms, transform 140ms ease 0ms';
                    lbl.style.opacity = '0';
                    lbl.style.transform = 'scale(0.35)';
                }
            });

            fadeEls.forEach(function (el) {
                el.classList.add('is-visible');
            });

            var cleaned = false;
            var timer = null;
            function cleanupMorph() {
                if (cleaned) {
                    return;
                }
                cleaned = true;
                if (timer) {
                    clearTimeout(timer);
                    timer = null;
                }
                if (layer.parentNode) {
                    layer.parentNode.removeChild(layer);
                }
                hiddenEls.forEach(function (el) {
                    el.classList.remove('is-morph-hidden');
                });
                fadeEls.forEach(function (el) {
                    el.classList.remove('voter-morph-fade', 'is-visible');
                    el.style.transitionDelay = '';
                });
                panel.classList.remove('is-morphing');
                votersContent.style.height = '';
                votersContent.style.overflow = '';
                votersContent.style.transition = '';
                panel._cleanupMorph = null;
            }

            panel._cleanupMorph = cleanupMorph;
            timer = setTimeout(cleanupMorph, 350);
        }

        var votersToggle = ev.target.closest('[data-voters-toggle]');
        if (votersToggle) {
            if (window.matchMedia && !window.matchMedia('(max-width: 960px)').matches) {
                return;
            }
            var panel = votersToggle.closest('.voters-panel');
            if (panel) {
                toggleVotersPanelSmooth(panel);
            }
            return;
        }

        var interestBtn = ev.target.closest('[data-vote-interest]');
        if (interestBtn) {
            var controls = interestBtn.closest('.vote-controls');
            if (!controls) {
                return;
            }
            var clickedVal = Number(interestBtn.dataset.voteInterest);
            var currentRaw = controls.dataset.interested;
            var currentInterested = currentRaw === '' ? null : Number(currentRaw);
            var currentOwned = Number(controls.dataset.owned || 0);
            var nextInterested = (currentInterested === clickedVal) ? null : clickedVal;
            sendVote(controls, nextInterested, currentOwned);
            return;
        }

        var ownedBtn = ev.target.closest('[data-vote-owned]');
        if (ownedBtn) {
            var controlsOwned = ownedBtn.closest('.vote-controls');
            if (!controlsOwned) {
                return;
            }
            var clickedOwned = Number(ownedBtn.dataset.voteOwned);
            var rawInt = controlsOwned.dataset.interested;
            var curInt = rawInt === '' ? null : Number(rawInt);
            var curOwned = Number(controlsOwned.dataset.owned || 0);
            var nextOwned = curOwned === clickedOwned ? 0 : clickedOwned;
            sendVote(controlsOwned, curInt, nextOwned);
        }
    });

    // -------------------------------------------------------------------------
    // Fermeture des modales & confirmation anti-missclick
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
    var confirmModalMessage = document.getElementById('confirmModalMessage');
    var confirmCancelBtn = document.getElementById('confirmCancelBtn');
    var confirmCloseBtn = document.getElementById('confirmCloseBtn');
    var confirmOkBtn = document.getElementById('confirmOkBtn');

    function askConfirm(message, confirmLabel) {
        if (!confirmModal || !confirmModalMessage || !confirmOkBtn || !confirmCancelBtn || typeof confirmModal.showModal !== 'function') {
            return Promise.resolve(window.confirm(message));
        }
        return new Promise(function (resolve) {
            confirmModalMessage.textContent = message;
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

            function onConfirm() {
                cleanup(true);
            }
            function onCancel() {
                cleanup(false);
            }
            function onEscape(ev) {
                ev.preventDefault();
                cleanup(false);
            }
            function onBackdropClick(ev) {
                if (ev.target === confirmModal) {
                    cleanup(false);
                }
            }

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

    window.askConfirm = askConfirm;
    window.postApi = postApi;

    // -------------------------------------------------------------------------
    // Modal : Mon profil (modifier pseudo et photo de profil)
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
        var isIndexPage = document.querySelector('.games-list') !== null;
        if (isIndexPage) {
            setTimeout(function () {
                window.location.reload();
            }, 350);
        } else if (profileModal && profileModal.open) {
            setTimeout(function () {
                if (profileModal.open) {
                    closeDialogSmooth(profileModal);
                }
            }, 450);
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
                finishProfileUpdate({
                    pseudo: data.pseudo,
                    avatar_html: data.avatar_html
                });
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
        finishProfileUpdate({
            avatar: data.avatar,
            avatar_html: data.avatar_html
        });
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

    // -------------------------------------------------------------------------
    // Tags sur les jeux (ajout rapide, création de tag manquant, suppression)
    // -------------------------------------------------------------------------
    var allTags = Array.isArray(window.__ALL_TAGS__) ? window.__ALL_TAGS__ : [];
    var gameTagsModal = document.getElementById('gameTagsModal');
    var gameTagsModalTitle = document.getElementById('gameTagsModalTitle');
    var gameTagsActiveStrip = document.getElementById('gameTagsActiveStrip');
    var gameTagsModalList = document.getElementById('gameTagsModalList');
    var quickCreateTagForm = document.getElementById('quickCreateTagForm');
    var tagModalGameId = document.getElementById('tagModalGameId');
    var quickTagNameInput = document.getElementById('quickTagNameInput');
    var quickTagSubmitBtn = document.getElementById('quickTagSubmitBtn');
    var toggleTagDeleteModeBtn = document.getElementById('toggleTagDeleteModeBtn');
    var tagModalFeedback = document.getElementById('tagModalFeedback');
    var addGameTagsList = document.getElementById('addGameTagsList');
    var addGameTagSearch = document.getElementById('addGameTagSearch');
    var addGameTagsCount = document.getElementById('addGameTagsCount');
    var editGameTagsList = document.getElementById('editGameTagsList');
    var editGameTagSearch = document.getElementById('editGameTagSearch');
    var editGameTagsCount = document.getElementById('editGameTagsCount');

    var tagDeleteMode = false;
    var modalGameId = 0;
    var modalFormTarget = null;
    var modalActiveTagIds = [];
    var tagModalDirty = false;
    var editModalTagsDirty = false;

    function parseTagIds(str) {
        if (!str) {
            return [];
        }
        return String(str).split(',').map(function (s) {
            return Number(s.trim());
        }).filter(function (n) {
            return n > 0;
        });
    }

    function updateSelectedCount(containerEl, countEl) {
        if (!containerEl || !countEl) {
            return;
        }
        var count = containerEl.querySelectorAll('input[type="checkbox"]:checked').length;
        countEl.textContent = count > 0 ? '(' + count + ' sélectionné' + (count > 1 ? 's' : '') + ')' : '';
    }

    function filterCheckboxList(containerEl, query) {
        if (!containerEl) {
            return;
        }
        var q = normalizeSearch(query);
        containerEl.querySelectorAll('.tag-check').forEach(function (lbl) {
            var match = q === '' || normalizeSearch(lbl.textContent).indexOf(q) !== -1;
            lbl.hidden = !match;
        });
    }

    function createInlineTagAddButton(targetMode) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tag-add-inline-btn js-open-form-tag-modal';
        btn.dataset.tagTarget = targetMode;
        btn.title = 'Créer ou gérer des tags';
        btn.setAttribute('aria-label', 'Créer ou gérer des tags');
        btn.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
        return btn;
    }

    function getCheckedTagIds(containerEl) {
        if (!containerEl) {
            return [];
        }
        var ids = [];
        containerEl.querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
            var v = Number(cb.value);
            if (v > 0) {
                ids.push(v);
            }
        });
        return ids;
    }

    function renderTagCheckboxes(containerEl, selectedIds, searchInputEl, countEl, targetMode) {
        if (!containerEl) {
            return;
        }
        var selectedSet = {};
        selectedIds.forEach(function (id) {
            selectedSet[id] = true;
        });

        containerEl.innerHTML = '';
        if (allTags.length === 0) {
            var empty = document.createElement('span');
            empty.className = 'muted';
            empty.textContent = 'Aucun tag pour l\'instant.';
            containerEl.appendChild(empty);
            if (targetMode) {
                containerEl.appendChild(createInlineTagAddButton(targetMode));
            }
            updateSelectedCount(containerEl, countEl);
            return;
        }

        allTags.forEach(function (t) {
            var lbl = document.createElement('label');
            lbl.className = 'tag-check';
            var cb = document.createElement('input');
            cb.type = 'checkbox';
            cb.name = 'tag_ids[]';
            cb.value = String(t.id);
            cb.checked = !!selectedSet[t.id];
            var sp = document.createElement('span');
            sp.textContent = t.name;
            lbl.appendChild(cb);
            lbl.appendChild(sp);
            containerEl.appendChild(lbl);
        });

        if (targetMode) {
            containerEl.appendChild(createInlineTagAddButton(targetMode));
        }

        if (searchInputEl) {
            filterCheckboxList(containerEl, searchInputEl.value);
        }
        updateSelectedCount(containerEl, countEl);
    }

    function refreshAddGameTagsList() {
        if (!addGameTagsList) {
            return;
        }
        renderTagCheckboxes(addGameTagsList, getCheckedTagIds(addGameTagsList), addGameTagSearch, addGameTagsCount, 'add');
    }

    function refreshEditGameTagsList() {
        if (!editGameTagsList) {
            return;
        }
        renderTagCheckboxes(editGameTagsList, getCheckedTagIds(editGameTagsList), editGameTagSearch, editGameTagsCount, 'edit');
    }

    if (addGameTagSearch && addGameTagsList) {
        addGameTagSearch.addEventListener('input', function () {
            filterCheckboxList(addGameTagsList, addGameTagSearch.value);
        });
    }
    if (addGameTagsList) {
        addGameTagsList.addEventListener('change', function () {
            updateSelectedCount(addGameTagsList, addGameTagsCount);
        });
        updateSelectedCount(addGameTagsList, addGameTagsCount);
    }
    if (editGameTagSearch && editGameTagsList) {
        editGameTagSearch.addEventListener('input', function () {
            filterCheckboxList(editGameTagsList, editGameTagSearch.value);
        });
    }
    if (editGameTagsList) {
        editGameTagsList.addEventListener('change', function () {
            editModalTagsDirty = true;
            updateSelectedCount(editGameTagsList, editGameTagsCount);
        });
    }

    function updateGameTagsDOM(gameId, tagsHtml, tagIds) {
        var row = document.getElementById('game-' + gameId);
        if (!row) {
            return;
        }
        var tagsWrap = row.querySelector('[data-game-tags="' + gameId + '"]');
        if (tagsWrap && typeof tagsHtml === 'string') {
            var existingIds = {};
            tagsWrap.querySelectorAll('.js-remove-game-tag[data-tag-id]').forEach(function (b) {
                existingIds[b.dataset.tagId] = true;
            });
            tagsWrap.innerHTML = tagsHtml;
            tagsWrap.querySelectorAll('.tag-pill').forEach(function (pill) {
                var btn = pill.querySelector('.js-remove-game-tag[data-tag-id]');
                if (btn && !existingIds[btn.dataset.tagId]) {
                    pill.classList.add('tag-pill-enter');
                }
            });
        }
        if (Array.isArray(tagIds)) {
            var joined = tagIds.join(',');
            var editBtn = row.querySelector('.js-edit-game');
            if (editBtn) {
                editBtn.dataset.tagIds = joined;
            }
            var openTagBtn = row.querySelector('.js-open-tag-modal');
            if (openTagBtn) {
                openTagBtn.dataset.tagIds = joined;
            }
        }
        if (listSearchInput && normalizeSearch(listSearchInput.value) !== '') {
            applyIndexFilters(false);
        }
    }

    function removeTagFromAllCardsDOM(tagId) {
        var targetId = Number(tagId);
        document.querySelectorAll('.js-remove-game-tag[data-tag-id="' + targetId + '"]').forEach(function (btn) {
            var pill = btn.closest('.tag-pill');
            if (pill) {
                pill.remove();
            }
        });
        document.querySelectorAll('.js-open-tag-modal, .js-edit-game').forEach(function (btn) {
            var updated = parseTagIds(btn.dataset.tagIds).filter(function (id) {
                return id !== targetId;
            });
            btn.dataset.tagIds = updated.join(',');
        });
    }

    function syncDeleteModeButton() {
        if (!toggleTagDeleteModeBtn) {
            return;
        }
        toggleTagDeleteModeBtn.classList.toggle('is-active', tagDeleteMode);
        toggleTagDeleteModeBtn.textContent = tagDeleteMode ? '✓ Terminer la suppression' : '🗑️ Supprimer des tags';
    }

    function toggleTagOnModalGame(gameId, tagId, attach) {
        tagModalDirty = true;
        if (modalFormTarget) {
            var nextIds = modalActiveTagIds.filter(function (id) {
                return Number(id) !== Number(tagId);
            });
            if (attach) {
                nextIds.push(Number(tagId));
            }
            if (modalFormTarget === 'edit') {
                editModalTagsDirty = true;
                renderTagCheckboxes(editGameTagsList, nextIds, editGameTagSearch, editGameTagsCount, 'edit');
            } else {
                renderTagCheckboxes(addGameTagsList, nextIds, addGameTagSearch, addGameTagsCount, 'add');
            }
            renderTagModalPills(0, nextIds);
            return;
        }
        var fd = new FormData();
        fd.append('action', 'toggle_game_tag');
        fd.append('game_id', String(gameId));
        fd.append('tag_id', String(tagId));
        fd.append('attach', attach ? '1' : '0');
        postApi(fd).then(function (data) {
            if (!data.ok) {
                throw new Error(data.error || 'Erreur lors de la mise à jour du tag.');
            }
            var newIds = (data.game_tags || []).map(function (gt) { return Number(gt.id); });
            updateGameTagsDOM(gameId, data.game_tags_html, newIds);
            renderTagModalPills(gameId, newIds);
        }).catch(function (err) {
            if (tagModalFeedback) {
                tagModalFeedback.className = 'modal-feedback is-error';
                tagModalFeedback.textContent = err.message;
            }
        });
    }

    function renderTagModalPills(gameId, activeTagIds) {
        modalGameId = gameId;
        modalActiveTagIds = Array.isArray(activeTagIds) ? activeTagIds.slice() : [];

        var activeSet = {};
        modalActiveTagIds.forEach(function (id) {
            activeSet[id] = true;
        });

        if (gameTagsActiveStrip) {
            gameTagsActiveStrip.innerHTML = '';
            var activeList = allTags.filter(function (t) { return !!activeSet[t.id]; });
            if (activeList.length === 0) {
                var noneEl = document.createElement('span');
                noneEl.className = 'muted';
                noneEl.textContent = 'Aucun tag sur ce jeu.';
                gameTagsActiveStrip.appendChild(noneEl);
            } else {
                activeList.forEach(function (t) {
                    var chip = document.createElement('button');
                    chip.type = 'button';
                    chip.className = 'tag-toggle-pill is-active';
                    chip.title = 'Cliquer pour retirer de ce jeu';
                    chip.textContent = t.name + ' ×';
                    chip.addEventListener('click', function () {
                        toggleTagOnModalGame(gameId, t.id, false);
                    });
                    gameTagsActiveStrip.appendChild(chip);
                });
            }
        }

        if (!gameTagsModalList) {
            return;
        }

        var rawQuery = quickTagNameInput ? quickTagNameInput.value : '';
        var q = normalizeSearch(rawQuery);
        var exactExists = q !== '' && allTags.some(function (t) { return normalizeSearch(t.name) === q; });

        if (quickTagSubmitBtn) {
            quickTagSubmitBtn.textContent = exactExists ? 'Appliquer' : '+ Créer';
        }

        gameTagsModalList.innerHTML = '';
        if (allTags.length === 0) {
            var empty = document.createElement('span');
            empty.className = 'muted';
            empty.textContent = 'Aucun tag existant. Tape un nom au-dessus pour en créer un !';
            gameTagsModalList.appendChild(empty);
            return;
        }

        var filtered = q === ''
            ? allTags
            : allTags.filter(function (t) { return normalizeSearch(t.name).indexOf(q) !== -1; });

        if (filtered.length === 0) {
            var noRes = document.createElement('span');
            noRes.className = 'muted';
            noRes.textContent = 'Aucun tag trouvé — clique sur « + Créer » pour l\'ajouter.';
            gameTagsModalList.appendChild(noRes);
            return;
        }

        filtered.forEach(function (t) {
            var isOn = !!activeSet[t.id];

            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'tag-toggle-pill' + (isOn ? ' is-active' : '');
            btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
            btn.textContent = (isOn ? '✓ ' : '') + t.name;
            btn.addEventListener('click', function () {
                toggleTagOnModalGame(gameId, t.id, !isOn);
            });

            if (!tagDeleteMode) {
                gameTagsModalList.appendChild(btn);
                return;
            }

            var wrap = document.createElement('span');
            wrap.className = 'tag-modal-item';

            var delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'tag-delete-global';
            delBtn.title = 'Supprimer ce tag définitivement';
            delBtn.setAttribute('aria-label', 'Supprimer le tag ' + t.name);
            delBtn.textContent = '🗑️';
            delBtn.addEventListener('click', function () {
                askConfirm(
                    'Voulez-vous vraiment supprimer définitivement le tag « ' + t.name + ' » de tous les jeux ? Cette action est irréversible.',
                    'Oui, supprimer'
                ).then(function (confirmed) {
                    if (!confirmed) {
                        return;
                    }
                    var fd = new FormData();
                    fd.append('action', 'delete_tag');
                    fd.append('tag_id', String(t.id));
                    postApi(fd).then(function (data) {
                        if (!data.ok) {
                            throw new Error(data.error || 'Impossible de supprimer ce tag.');
                        }
                        if (Array.isArray(data.all_tags)) {
                            allTags = data.all_tags;
                            refreshAddGameTagsList();
                            refreshEditGameTagsList();
                        }
                        removeTagFromAllCardsDOM(t.id);
                        var remainingActive = modalActiveTagIds.filter(function (id) {
                            return Number(id) !== Number(t.id);
                        });
                        renderTagModalPills(gameId, remainingActive);
                        if (tagModalFeedback) {
                            tagModalFeedback.className = 'modal-feedback is-success';
                            tagModalFeedback.textContent = 'Tag « ' + t.name + ' » supprimé.';
                        }
                    }).catch(function (err) {
                        if (tagModalFeedback) {
                            tagModalFeedback.className = 'modal-feedback is-error';
                            tagModalFeedback.textContent = err.message;
                        }
                    });
                });
            });

            wrap.appendChild(btn);
            wrap.appendChild(delBtn);
            gameTagsModalList.appendChild(wrap);
        });
    }

    if (quickTagNameInput) {
        quickTagNameInput.addEventListener('input', function () {
            if (modalGameId > 0 || modalFormTarget) {
                renderTagModalPills(modalGameId, modalActiveTagIds);
            }
        });
    }

    if (toggleTagDeleteModeBtn) {
        toggleTagDeleteModeBtn.addEventListener('click', function () {
            tagDeleteMode = !tagDeleteMode;
            syncDeleteModeButton();
            if (modalGameId > 0 || modalFormTarget) {
                renderTagModalPills(modalGameId, modalActiveTagIds);
            }
        });
    }

    if (gameTagsModal) {
        gameTagsModal.addEventListener('close', function () {
            modalFormTarget = null;
        });
    }

    function syncTagsFromServer(gameId, onDone) {
        var fd = new FormData();
        fd.append('action', 'list_tags');
        if (gameId > 0) {
            fd.append('game_id', String(gameId));
        }
        postApi(fd).then(function (data) {
            if (!data.ok) {
                return;
            }
            if (Array.isArray(data.all_tags)) {
                allTags = data.all_tags;
                refreshAddGameTagsList();
                refreshEditGameTagsList();
            }
            var freshIds = Array.isArray(data.game_tags)
                ? data.game_tags.map(function (gt) { return Number(gt.id); })
                : null;
            if (typeof onDone === 'function') {
                onDone(freshIds);
            }
        }).catch(function () {
            // Garde l'état local si le rafraîchissement échoue
        });
    }

    if (quickCreateTagForm) {
        quickCreateTagForm.addEventListener('submit', function (ev) {
            ev.preventDefault();
            tagModalDirty = true;
            var gid = Number(tagModalGameId ? tagModalGameId.value : 0);
            var tagName = quickTagNameInput ? quickTagNameInput.value.trim() : '';
            if (!tagName) {
                if (tagModalFeedback) {
                    tagModalFeedback.className = 'modal-feedback is-error';
                    tagModalFeedback.textContent = 'Tape un nom de tag avant de cliquer sur Créer.';
                }
                if (quickTagNameInput) {
                    quickTagNameInput.focus();
                }
                return;
            }
            var fd = new FormData();
            fd.append('action', 'create_tag');
            fd.append('name', tagName);
            if (gid > 0) {
                fd.append('game_id', String(gid));
            }
            postApi(fd).then(function (data) {
                if (!data.ok) {
                    throw new Error(data.error || 'Impossible de créer ce tag.');
                }
                if (quickTagNameInput) {
                    quickTagNameInput.value = '';
                }
                if (Array.isArray(data.all_tags)) {
                    allTags = data.all_tags;
                }
                if (gid > 0 && Array.isArray(data.game_tags)) {
                    refreshAddGameTagsList();
                    refreshEditGameTagsList();
                    var newIds = data.game_tags.map(function (gt) { return Number(gt.id); });
                    updateGameTagsDOM(gid, data.game_tags_html, newIds);
                    renderTagModalPills(gid, newIds);
                } else if (gid === 0 && modalFormTarget && data.tag) {
                    var createdId = Number(data.tag.id);
                    if (createdId > 0 && modalActiveTagIds.indexOf(createdId) === -1) {
                        modalActiveTagIds.push(createdId);
                    }
                    if (modalFormTarget === 'edit') {
                        editModalTagsDirty = true;
                        renderTagCheckboxes(editGameTagsList, modalActiveTagIds, editGameTagSearch, editGameTagsCount, 'edit');
                        refreshAddGameTagsList();
                    } else {
                        renderTagCheckboxes(addGameTagsList, modalActiveTagIds, addGameTagSearch, addGameTagsCount, 'add');
                        refreshEditGameTagsList();
                    }
                    renderTagModalPills(0, modalActiveTagIds);
                } else {
                    refreshAddGameTagsList();
                    refreshEditGameTagsList();
                }
                if (tagModalFeedback) {
                    tagModalFeedback.className = 'modal-feedback is-success';
                    tagModalFeedback.textContent = 'Tag « ' + data.tag.name + ' » ajouté !';
                }
            }).catch(function (err) {
                if (tagModalFeedback) {
                    tagModalFeedback.className = 'modal-feedback is-error';
                    tagModalFeedback.textContent = err.message;
                }
            });
        });
    }

    // -------------------------------------------------------------------------
    // Modal : Modifier ou supprimer un jeu
    // -------------------------------------------------------------------------
    var editGameModal = document.getElementById('editGameModal');
    var editGameForm = document.getElementById('editGameForm');
    var editGameFeedback = document.getElementById('editGameFeedback');

    document.addEventListener('click', function (ev) {
        var removeTagBtn = ev.target.closest('.js-remove-game-tag');
        if (removeTagBtn) {
            var rgid = Number(removeTagBtn.dataset.gameId);
            var rtid = Number(removeTagBtn.dataset.tagId);
            var pillEl = removeTagBtn.closest('.tag-pill');
            var tagNameNode = pillEl ? pillEl.querySelector('.tag-name') : null;
            var tagLabel = tagNameNode ? tagNameNode.textContent : 'ce tag';

            askConfirm(
                'Voulez-vous vraiment retirer le tag « ' + tagLabel + ' » de ce jeu ?',
                'Retirer'
            ).then(function (confirmed) {
                if (!confirmed) {
                    return;
                }
                var rfd = new FormData();
                rfd.append('action', 'toggle_game_tag');
                rfd.append('game_id', String(rgid));
                rfd.append('tag_id', String(rtid));
                rfd.append('attach', '0');
                postApi(rfd).then(function (data) {
                    if (!data.ok) {
                        throw new Error(data.error || 'Suppression du tag impossible.');
                    }
                    var newIds = (data.game_tags || []).map(function (gt) { return Number(gt.id); });
                    updateGameTagsDOM(rgid, data.game_tags_html, newIds);
                }).catch(function (err) {
                    window.alert(err.message);
                });
            });
            return;
        }

        var openTagBtn = ev.target.closest('.js-open-tag-modal');
        if (openTagBtn && gameTagsModal) {
            var tgid = Number(openTagBtn.dataset.gameId);
            var row = document.getElementById('game-' + tgid);
            var titleNode = row ? row.querySelector('.game-title') : null;
            var initialTagIds = parseTagIds(openTagBtn.dataset.tagIds);
            modalFormTarget = null;
            if (tagModalGameId) {
                tagModalGameId.value = String(tgid);
            }
            if (gameTagsModalTitle) {
                gameTagsModalTitle.textContent = 'Tags — ' + (titleNode ? titleNode.textContent : 'Jeu');
            }
            if (quickTagNameInput) {
                quickTagNameInput.value = '';
            }
            if (tagModalFeedback) {
                tagModalFeedback.textContent = '';
                tagModalFeedback.className = 'modal-feedback';
            }
            tagDeleteMode = false;
            tagModalDirty = false;
            syncDeleteModeButton();
            renderTagModalPills(tgid, initialTagIds);
            gameTagsModal.showModal();
            syncTagsFromServer(tgid, function (freshIds) {
                if (!tagModalDirty && modalGameId === tgid) {
                    renderTagModalPills(tgid, freshIds !== null ? freshIds : initialTagIds);
                }
            });
            return;
        }

        var openFormTagBtn = ev.target.closest('.js-open-form-tag-modal');
        if (openFormTagBtn && gameTagsModal) {
            var targetMode = openFormTagBtn.dataset.tagTarget === 'edit' ? 'edit' : 'add';
            var targetList = targetMode === 'edit' ? editGameTagsList : addGameTagsList;
            var checkedIds = getCheckedTagIds(targetList);
            modalFormTarget = targetMode;
            modalGameId = 0;
            if (tagModalGameId) {
                tagModalGameId.value = '0';
            }
            if (gameTagsModalTitle) {
                gameTagsModalTitle.textContent = targetMode === 'edit'
                    ? 'Tags du jeu (modification)'
                    : 'Tags du nouveau jeu';
            }
            if (quickTagNameInput) {
                quickTagNameInput.value = '';
            }
            if (tagModalFeedback) {
                tagModalFeedback.textContent = '';
                tagModalFeedback.className = 'modal-feedback';
            }
            tagDeleteMode = false;
            tagModalDirty = false;
            syncDeleteModeButton();
            renderTagModalPills(0, checkedIds);
            gameTagsModal.classList.remove('is-closing');
            gameTagsModal.showModal();
            if (quickTagNameInput && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) {
                quickTagNameInput.focus();
            }
            return;
        }

        var editBtn = ev.target.closest('.js-edit-game');
        if (editBtn && editGameModal) {
            var editGid = Number(editBtn.dataset.gameId || 0);
            var editInitialTagIds = parseTagIds(editBtn.dataset.tagIds);
            editModalTagsDirty = false;
            document.getElementById('editGameId').value = editBtn.dataset.gameId || '';
            document.getElementById('editGameTitle').value = editBtn.dataset.title || '';
            document.getElementById('editGamePrice').value = editBtn.dataset.price || '0.00';
            document.getElementById('editGameDesc').value = editBtn.dataset.description || '';
            document.getElementById('editGameImageUrl').value = editBtn.dataset.imageUrl || '';
            var storeUrlField = document.getElementById('editGameStoreUrl');
            if (storeUrlField) {
                storeUrlField.value = editBtn.dataset.storeUrl || '';
            }
            if (editGameTagSearch) {
                editGameTagSearch.value = '';
            }
            renderTagCheckboxes(editGameTagsList, editInitialTagIds, editGameTagSearch, editGameTagsCount, 'edit');
            var fileField = document.getElementById('editGameFile');
            if (fileField) {
                fileField.value = '';
            }
            syncCoverUploader(document.getElementById('editGameCoverUploader'));
            if (editGameFeedback) {
                editGameFeedback.textContent = '';
                editGameFeedback.className = 'modal-feedback';
            }
            editGameModal.showModal();
            syncTagsFromServer(editGid, function (freshIds) {
                if (!editModalTagsDirty) {
                    renderTagCheckboxes(editGameTagsList, freshIds !== null ? freshIds : editInitialTagIds, editGameTagSearch, editGameTagsCount, 'edit');
                }
            });
            return;
        }

        var delBtn = ev.target.closest('.js-delete-game');
        if (delBtn) {
            var gid = delBtn.dataset.gameId;
            var title = delBtn.dataset.title || 'ce jeu';
            askConfirm(
                'Voulez-vous vraiment supprimer définitivement « ' + title + ' » et tous ses votes ? Cette action est irréversible.',
                'Oui, supprimer'
            ).then(function (confirmed) {
                if (!confirmed) {
                    return;
                }
                var fd = new FormData();
                fd.append('action', 'delete_game');
                fd.append('game_id', gid);
                postApi(fd).then(function (data) {
                    if (!data.ok) {
                        throw new Error(data.error || 'Suppression impossible.');
                    }
                    var row = document.getElementById('game-' + gid);
                    if (row) {
                        row.remove();
                    }
                    var countEl = document.querySelector('.games-count');
                    if (countEl) {
                        var remaining = document.querySelectorAll('.game-row').length;
                        countEl.textContent = remaining + (remaining > 1 ? ' jeux' : ' jeu');
                    }
                    syncHideVotedControls();
                }).catch(function (err) {
                    window.alert(err.message);
                });
            });
        }
    });

    if (editGameForm) {
        editGameForm.addEventListener('submit', function (ev) {
            ev.preventDefault();
            var fd = new FormData(editGameForm);
            fd.append('action', 'edit_game');

            postApi(fd).then(function (data) {
                if (!data.ok) {
                    throw new Error(data.error || 'Modification impossible.');
                }
                if (Array.isArray(data.all_tags)) {
                    allTags = data.all_tags;
                    refreshAddGameTagsList();
                    refreshEditGameTagsList();
                }
                var g = data.game;
                var row = document.getElementById('game-' + g.id);
                if (row) {
                    var titleEl = row.querySelector('.game-title');
                    var descEl = row.querySelector('.game-desc');
                    var priceEl = row.querySelector('.price-pill');
                    var linksEl = row.querySelector('.game-links');
                    var coverEl = row.querySelector('.game-cover');
                    var editBtn = row.querySelector('.js-edit-game');
                    var delBtn = row.querySelector('.js-delete-game');

                    if (titleEl) {
                        titleEl.textContent = g.title;
                    }
                    if (descEl) {
                        descEl.innerHTML = '';
                        var lines = String(g.description).split(/\r?\n/);
                        lines.forEach(function (line, idx) {
                            descEl.appendChild(document.createTextNode(line));
                            if (idx < lines.length - 1) {
                                descEl.appendChild(document.createElement('br'));
                            }
                        });
                    }
                    if (priceEl) {
                        priceEl.textContent = g.price_formatted;
                        priceEl.classList.toggle('price-free', Number(g.price) <= 0);
                    }
                    if (coverEl) {
                        coverEl.innerHTML = '';
                        if (g.image_url) {
                            var img = document.createElement('img');
                            img.className = 'game-cover-img';
                            img.src = g.image_url;
                            img.alt = g.title;
                            img.loading = 'lazy';
                            attachImageFallback(img);
                            coverEl.appendChild(img);
                        } else {
                            var ph = document.createElement('div');
                            ph.className = 'game-cover-placeholder';
                            ph.textContent = '🎮 Aucune image';
                            coverEl.appendChild(ph);
                        }
                    }
                    if (linksEl) {
                        linksEl.innerHTML = '';
                        if (g.store_url) {
                            var a = document.createElement('a');
                            a.className = 'game-store-link';
                            a.href = g.store_url;
                            a.target = '_blank';
                            a.rel = 'noopener noreferrer';
                            a.textContent = g.store_label || 'Voir la page du jeu ↗';
                            linksEl.appendChild(a);
                        }
                    }
                    if (editBtn) {
                        editBtn.dataset.title = g.title;
                        editBtn.dataset.description = g.description;
                        editBtn.dataset.price = g.price;
                        editBtn.dataset.imageUrl = g.image_url || '';
                        editBtn.dataset.storeUrl = g.store_url || '';
                    }
                    if (Array.isArray(g.tags)) {
                        var tagIds = g.tags.map(function (t) { return Number(t.id); });
                        updateGameTagsDOM(g.id, g.tags_html, tagIds);
                    }
                    if (delBtn) {
                        delBtn.dataset.title = g.title;
                    }
                }
                if (editGameModal) {
                    closeDialogSmooth(editGameModal);
                }
            }).catch(function (err) {
                if (editGameFeedback) {
                    editGameFeedback.className = 'modal-feedback is-error';
                    editGameFeedback.textContent = err.message;
                }
            });
        });
    }

    // -------------------------------------------------------------------------
    // Bouton flottant « Ajouter un jeu » & modale associée
    // -------------------------------------------------------------------------
    var floatingAddWrap = document.getElementById('floatingAddWrap');
    var openAddGameModalBtn = document.getElementById('openAddGameModalBtn');
    var addGameModal = document.getElementById('addGameModal');
    var addGameModalFeedback = document.getElementById('addGameModalFeedback');
    var addGameTitleInput = document.getElementById('addGameTitleInput');

    function syncFloatingAddTopbarOffset() {
        if (!floatingAddWrap) {
            return;
        }
        var topbar = document.querySelector('.topbar');
        if (topbar) {
            var h = Math.round(topbar.getBoundingClientRect().height);
            floatingAddWrap.style.setProperty('--topbar-h', h + 'px');
        }
    }

    if (floatingAddWrap) {
        syncFloatingAddTopbarOffset();
        window.addEventListener('resize', syncFloatingAddTopbarOffset);
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(syncFloatingAddTopbarOffset);
        }
    }

    function openAddGameModalDialog() {
        if (!addGameModal || typeof addGameModal.showModal !== 'function') {
            return;
        }
        syncCoverUploader(document.getElementById('addGameCoverUploader'));
        addGameModal.classList.remove('is-closing');
        if (!addGameModal.open) {
            addGameModal.showModal();
        }
        if (addGameTitleInput && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) {
            addGameTitleInput.focus();
        }
    }

    if (openAddGameModalBtn && addGameModal) {
        openAddGameModalBtn.addEventListener('click', function () {
            if (addGameModalFeedback) {
                addGameModalFeedback.className = 'modal-feedback';
                addGameModalFeedback.textContent = '';
                addGameModalFeedback.hidden = true;
            }
            openAddGameModalDialog();
        });
    }

    if (addGameModal && window.location.hash === '#add-game') {
        var pageErrorAlert = document.querySelector('.alert.alert-error');
        if (addGameModalFeedback && pageErrorAlert) {
            addGameModalFeedback.className = 'modal-feedback is-error';
            addGameModalFeedback.textContent = pageErrorAlert.textContent;
            addGameModalFeedback.hidden = false;
        }
        openAddGameModalDialog();
        if (window.history && typeof window.history.replaceState === 'function') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
    }
})();
