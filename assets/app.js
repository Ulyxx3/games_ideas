(function () {
    'use strict';

    var csrfMeta = document.querySelector('meta[name="csrf-token"]');
    var csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';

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

    var addGameFileInput = document.getElementById('addGameFileInput');
    var addGamePreviewWrap = document.getElementById('addGamePreviewWrap');
    var addGamePreviewImg = document.getElementById('addGamePreviewImg');
    if (addGameFileInput && addGamePreviewWrap && addGamePreviewImg) {
        addGameFileInput.addEventListener('change', function () {
            var file = addGameFileInput.files && addGameFileInput.files[0];
            if (!file) {
                addGamePreviewWrap.hidden = true;
                addGamePreviewImg.removeAttribute('src');
                return;
            }
            var reader = new FileReader();
            reader.onload = function (ev) {
                addGamePreviewImg.src = ev.target.result;
                addGamePreviewWrap.hidden = false;
            };
            reader.readAsDataURL(file);
        });
    }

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
    // Votes en direct (Intéressé / Pas intéressé / J'ai le jeu / Famille Steam)
    // -------------------------------------------------------------------------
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
        });
        syncHideVotedControls();
    }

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

        var votersToggle = ev.target.closest('[data-voters-toggle]');
        if (votersToggle) {
            if (window.matchMedia && !window.matchMedia('(max-width: 960px)').matches) {
                return;
            }
            var panel = votersToggle.closest('.voters-panel');
            if (panel) {
                var nextExpanded = !panel.classList.contains('is-expanded');
                panel.classList.toggle('is-expanded', nextExpanded);
                var compactTrig = panel.querySelector('.voters-compact-trigger');
                if (compactTrig) {
                    compactTrig.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
                }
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
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-close-modal');
            var dlg = document.getElementById(id);
            if (dlg && typeof dlg.close === 'function') {
                dlg.close();
            }
        });
    });

    document.querySelectorAll('dialog.modal').forEach(function (dlg) {
        if (dlg.id === 'confirmModal') {
            return;
        }
        dlg.addEventListener('click', function (ev) {
            if (ev.target === dlg && typeof dlg.close === 'function') {
                dlg.close();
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
                if (confirmModal.open) {
                    confirmModal.close();
                }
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
                    profileModal.close();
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

    function renderTagCheckboxes(containerEl, selectedIds, searchInputEl, countEl) {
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
            empty.textContent = 'Aucun tag pour l\'instant — crée-en ci-dessous.';
            containerEl.appendChild(empty);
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

        if (searchInputEl) {
            filterCheckboxList(containerEl, searchInputEl.value);
        }
        updateSelectedCount(containerEl, countEl);
    }

    function refreshAddGameTagsList() {
        if (!addGameTagsList) {
            return;
        }
        var checked = [];
        addGameTagsList.querySelectorAll('input[type="checkbox"]:checked').forEach(function (cb) {
            checked.push(Number(cb.value));
        });
        renderTagCheckboxes(addGameTagsList, checked, addGameTagSearch, addGameTagsCount);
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
            tagsWrap.innerHTML = tagsHtml;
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
            if (modalGameId > 0) {
                renderTagModalPills(modalGameId, modalActiveTagIds);
            }
        });
    }

    if (toggleTagDeleteModeBtn) {
        toggleTagDeleteModeBtn.addEventListener('click', function () {
            tagDeleteMode = !tagDeleteMode;
            syncDeleteModeButton();
            if (modalGameId > 0) {
                renderTagModalPills(modalGameId, modalActiveTagIds);
            }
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
                    refreshAddGameTagsList();
                }
                if (gid > 0 && Array.isArray(data.game_tags)) {
                    var newIds = data.game_tags.map(function (gt) { return Number(gt.id); });
                    updateGameTagsDOM(gid, data.game_tags_html, newIds);
                    renderTagModalPills(gid, newIds);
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
            renderTagCheckboxes(editGameTagsList, editInitialTagIds, editGameTagSearch, editGameTagsCount);
            var newTagsField = document.getElementById('editGameNewTags');
            if (newTagsField) {
                newTagsField.value = '';
            }
            var fileField = document.getElementById('editGameFile');
            if (fileField) {
                fileField.value = '';
                syncFileDropzone(fileField);
            }
            if (editGameFeedback) {
                editGameFeedback.textContent = '';
                editGameFeedback.className = 'modal-feedback';
            }
            editGameModal.showModal();
            syncTagsFromServer(editGid, function (freshIds) {
                if (!editModalTagsDirty) {
                    renderTagCheckboxes(editGameTagsList, freshIds !== null ? freshIds : editInitialTagIds, editGameTagSearch, editGameTagsCount);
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
                    editGameModal.close();
                }
            }).catch(function (err) {
                if (editGameFeedback) {
                    editGameFeedback.className = 'modal-feedback is-error';
                    editGameFeedback.textContent = err.message;
                }
            });
        });
    }
})();
