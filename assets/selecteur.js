(function () {
    'use strict';

    var Core = window.AppCore;
    var dataEl = document.getElementById('selectorData');
    if (!Core || !dataEl) {
        return;
    }

    var data;
    try {
        data = JSON.parse(dataEl.textContent || '{}');
    } catch (err) {
        return;
    }

    var normalizeSearch = Core.normalizeSearch;
    var createAvatarNode = Core.createAvatarNode;
    var postApi = Core.postApi;
    var showToast = Core.showToast;
    var flipAnimate = Core.flipAnimate;

    var currentUserId = Number(data.currentUserId || 0);
    var users = Array.isArray(data.users) ? data.users : [];
    var tags = Array.isArray(data.tags) ? data.tags : [];
    var games = Array.isArray(data.games) ? data.games : [];

    var usersById = {};
    var gamesById = {};
    var typeTags = [];

    function rebuildIndexes() {
        usersById = {};
        users.forEach(function (u) {
            usersById[u.id] = u;
        });

        gamesById = {};
        games.forEach(function (g) {
            gamesById[g.id] = g;
        });

        typeTags = [];
        tags.forEach(function (t) {
            var isLimit = typeof t.is_player_limit === 'boolean'
                ? t.is_player_limit
                : Core.isPlayerLimitTag(t.name);
            if (!isLimit) {
                typeTags.push(t);
            }
        });
    }

    rebuildIndexes();

    // DOM refs
    var vocalUsersList = document.getElementById('vocalUsersList');
    var vocalCountBadge = document.getElementById('vocalCountBadge');
    var vocalConstraintInfo = document.getElementById('vocalConstraintInfo');
    var vocalSelectAllBtn = document.getElementById('vocalSelectAllBtn');
    var vocalClearBtn = document.getElementById('vocalClearBtn');

    var typeTagsList = document.getElementById('typeTagsList');
    var typeTagSearch = document.getElementById('typeTagSearch');
    var typeTagModeAll = document.getElementById('typeTagModeAll');
    var clearTypeTagsBtn = document.getElementById('clearTypeTagsBtn');

    var includeSteamFamilyEl = document.getElementById('includeSteamFamily');
    var includeFreeGamesEl = document.getElementById('includeFreeGames');
    var includeFriendsPassEl = document.getElementById('includeFriendsPass');
    var strictNoDislikeEl = document.getElementById('strictNoDislike');

    var stepSummary1 = document.getElementById('stepSummary1');
    var stepSummary2 = document.getElementById('stepSummary2');
    var stepSummary3 = document.getElementById('stepSummary3');

    var wheelStage = document.getElementById('wheelStage');
    var wheelCanvas = document.getElementById('wheelCanvas');
    var wheelTicker = document.getElementById('wheelTicker');
    var wheelPointer = document.getElementById('wheelPointer');
    var wheelSoundToggleBtn = document.getElementById('wheelSoundToggle');
    var wheelEmptyMessage = document.getElementById('wheelEmptyMessage');
    var spinWheelBtn = document.getElementById('spinWheelBtn');
    var winnerBox = document.getElementById('winnerBox');
    var eligibleCountEl = document.getElementById('eligibleCount');
    var eligibleGamesList = document.getElementById('eligibleGamesList');
    var restoreExcludedBtn = document.getElementById('restoreExcludedBtn');

    var spinHistoryWrap = document.getElementById('spinHistoryWrap');
    var spinHistoryList = document.getElementById('spinHistoryList');
    var clearSpinHistoryBtn = document.getElementById('clearSpinHistoryBtn');
    var mobileSpinBar = document.getElementById('mobileSpinBar');
    var mobileSpinBtn = document.getElementById('mobileSpinBtn');
    var mobileSpinLabel = document.getElementById('mobileSpinLabel');

    // État
    var selectedVocalIds = {};
    if (currentUserId > 0 && usersById[currentUserId]) {
        selectedVocalIds[currentUserId] = true;
    }
    var selectedTypeTagIds = {};
    var excludedGameIds = {};
    var spinHistory = [];
    var eligibleItemCache = {};

    var wheelItems = [];
    var currentRotation = 0;
    var isSpinning = false;
    var candidateReqSeq = 0;
    var offscreenCanvas = document.createElement('canvas');
    var offscreenValid = false;
    var pointerTickTimer = 0;

    var soundEnabled = true;
    try {
        soundEnabled = localStorage.getItem('wheelSound') !== '0';
    } catch (err) {
        soundEnabled = true;
    }
    var audioCtx = null;

    // -------------------------------------------------------------------------
    // URL partageable
    // -------------------------------------------------------------------------
    function loadStateFromUrl() {
        if (typeof URLSearchParams === 'undefined') {
            return false;
        }
        var sp = new URLSearchParams(window.location.search);
        var modified = false;
        if (sp.has('vocal')) {
            selectedVocalIds = {};
            String(sp.get('vocal') || '').split(',').forEach(function (idStr) {
                var id = Number(idStr);
                if (id > 0 && usersById[id]) {
                    selectedVocalIds[id] = true;
                }
            });
            modified = true;
        }
        if (sp.has('tags')) {
            String(sp.get('tags') || '').split(',').forEach(function (idStr) {
                var id = Number(idStr);
                if (id > 0) {
                    selectedTypeTagIds[id] = true;
                }
            });
            modified = true;
        }
        if (typeTagModeAll && sp.has('tagMode')) {
            typeTagModeAll.checked = sp.get('tagMode') === 'and';
            modified = true;
        }
        if (sp.has('mode')) {
            var m = sp.get('mode');
            var radio = document.querySelector('input[name="selectorMode"][value="' + m + '"]');
            if (radio) {
                radio.checked = true;
                modified = true;
            }
        }
        return modified;
    }

    function syncStateToUrl() {
        if (typeof URLSearchParams === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') {
            return;
        }
        var sp = new URLSearchParams();
        var vIds = Object.keys(selectedVocalIds);
        if (!(vIds.length === 1 && Number(vIds[0]) === currentUserId)) {
            sp.set('vocal', vIds.join(','));
        }
        var tIds = Object.keys(selectedTypeTagIds);
        if (tIds.length > 0) {
            sp.set('tags', tIds.join(','));
        }
        if (typeTagModeAll && typeTagModeAll.checked) {
            sp.set('tagMode', 'and');
        }
        var mode = getSelectorMode();
        if (mode !== 'all_have') {
            sp.set('mode', mode);
        }
        var qs = sp.toString();
        window.history.replaceState(null, '', window.location.pathname + (qs ? ('?' + qs) : ''));
    }

    // -------------------------------------------------------------------------
    // Accordéons & résumés
    // -------------------------------------------------------------------------
    document.querySelectorAll('[data-step-toggle]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var card = btn.closest('.selector-card');
            if (!card) {
                return;
            }
            var collapsed = card.classList.toggle('is-collapsed');
            btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        });
    });

    function syncStepSummaries() {
        var vocalUsers = getSelectedVocalUsers();
        if (stepSummary1) {
            if (vocalUsers.length === 0) {
                stepSummary1.textContent = 'Aucun joueur';
            } else if (vocalUsers.length <= 3) {
                stepSummary1.textContent = vocalUsers.map(function (u) { return u.pseudo; }).join(', ');
            } else {
                stepSummary1.textContent = vocalUsers.length + ' joueurs';
            }
        }
        if (stepSummary2) {
            var tIds = Object.keys(selectedTypeTagIds).map(Number);
            if (tIds.length === 0) {
                stepSummary2.textContent = 'Tous les genres';
            } else {
                var names = tIds.map(function (id) {
                    var found = typeTags.filter(function (t) { return Number(t.id) === id; })[0];
                    return found ? found.name : null;
                }).filter(Boolean);
                stepSummary2.textContent = names.length <= 2 ? names.join(', ') : (names.length + ' genres');
            }
        }
        if (stepSummary3) {
            stepSummary3.textContent = getSelectorMode() === 'all_interested'
                ? 'Tous intéressés'
                : 'Jeu qu\'on a tous';
        }
    }

    // -------------------------------------------------------------------------
    // Son & contrôle verrouillage
    // -------------------------------------------------------------------------
    function syncSoundButton() {
        if (!wheelSoundToggleBtn) {
            return;
        }
        wheelSoundToggleBtn.innerHTML = Core.svgIcon(soundEnabled ? 'volume-on' : 'volume-off', 15)
            + '<span>' + (soundEnabled ? 'Son' : 'Muet') + '</span>';
        wheelSoundToggleBtn.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
    }

    function ensureAudioContext() {
        if (!soundEnabled) {
            return null;
        }
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) {
            return null;
        }
        if (!audioCtx) {
            try {
                audioCtx = new Ctx();
            } catch (err) {
                return null;
            }
        }
        if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
            audioCtx.resume().catch(function () {});
        }
        return audioCtx;
    }

    function playTickSound() {
        if (!soundEnabled || !audioCtx) {
            return;
        }
        try {
            var now = audioCtx.currentTime;
            var osc = audioCtx.createOscillator();
            var gain = audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(920, now);
            osc.frequency.exponentialRampToValueAtTime(340, now + 0.02);
            gain.gain.setValueAtTime(0.06, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now);
            osc.stop(now + 0.024);
        } catch (err) {
            // Ignore si audio bloqué
        }
    }

    function pulsePointerTick() {
        if (!wheelPointer || Core.prefersReducedMotion) {
            return;
        }
        wheelPointer.classList.remove('is-ticking');
        void wheelPointer.offsetWidth;
        wheelPointer.classList.add('is-ticking');
        if (pointerTickTimer) {
            clearTimeout(pointerTickTimer);
        }
        pointerTickTimer = setTimeout(function () {
            pointerTickTimer = 0;
            wheelPointer.classList.remove('is-ticking');
        }, 75);
    }

    function setControlsLocked(locked) {
        [
            vocalSelectAllBtn,
            vocalClearBtn,
            typeTagSearch,
            typeTagModeAll,
            clearTypeTagsBtn,
            includeSteamFamilyEl,
            includeFreeGamesEl,
            includeFriendsPassEl,
            strictNoDislikeEl,
            restoreExcludedBtn,
            mobileSpinBtn
        ].forEach(function (el) {
            if (el) {
                el.disabled = locked;
            }
        });
        document.querySelectorAll('input[name="selectorMode"]').forEach(function (radio) {
            radio.disabled = locked;
        });
        if (vocalUsersList) {
            vocalUsersList.querySelectorAll('button').forEach(function (btn) {
                btn.disabled = locked;
            });
        }
        if (typeTagsList) {
            typeTagsList.querySelectorAll('button').forEach(function (btn) {
                btn.disabled = locked;
            });
        }
        if (eligibleGamesList) {
            eligibleGamesList.querySelectorAll('button').forEach(function (btn) {
                btn.disabled = locked;
            });
        }
    }

    syncSoundButton();

    // -------------------------------------------------------------------------
    // Préchargement images pour la roue
    // -------------------------------------------------------------------------
    var imageCache = {};
    function getGameImage(url) {
        if (!url) {
            return null;
        }
        if (!imageCache[url]) {
            var img = new Image();
            img.loadedOk = false;
            img.failed = false;
            img.onload = function () {
                img.loadedOk = img.naturalWidth > 0;
                offscreenValid = false;
                if (!isSpinning) {
                    drawWheel();
                }
            };
            img.onerror = function () {
                img.failed = true;
            };
            img.src = url;
            imageCache[url] = img;
        }
        return imageCache[url];
    }

    function getSelectedVocalUsers() {
        return Object.keys(selectedVocalIds).map(function (id) {
            return usersById[Number(id)];
        }).filter(Boolean);
    }

    function getSelectorMode() {
        var checked = document.querySelector('input[name="selectorMode"]:checked');
        return checked ? checked.value : 'all_have';
    }

    function renderVocalUsers() {
        if (!vocalUsersList) {
            return;
        }
        vocalUsersList.innerHTML = '';

        users.forEach(function (u) {
            var active = !!selectedVocalIds[u.id];
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chip-filter-btn' + (active ? ' is-active' : '');
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            btn.appendChild(createAvatarNode(u, 'avatar-xs'));
            var name = document.createElement('span');
            name.textContent = u.pseudo;
            btn.appendChild(name);

            btn.addEventListener('click', function () {
                if (isSpinning) {
                    return;
                }
                if (selectedVocalIds[u.id]) {
                    delete selectedVocalIds[u.id];
                } else {
                    selectedVocalIds[u.id] = true;
                }
                renderVocalUsers();
                requestCandidatesFromServer();
            });
            vocalUsersList.appendChild(btn);
        });

        var count = getSelectedVocalUsers().length;
        if (vocalCountBadge) {
            vocalCountBadge.textContent = count + ' joueur' + (count > 1 ? 's' : '');
        }
        if (vocalConstraintInfo) {
            if (count === 0) {
                vocalConstraintInfo.textContent = 'Coche au moins 1 joueur présent dans le vocal pour calculer les jeux compatibles.';
            } else {
                vocalConstraintInfo.textContent = count + ' joueur' + (count > 1 ? 's' : '') + ' dans le vocal → les jeux incompatibles via tags min/max sont filtrés automatiquement.';
            }
        }
        syncStepSummaries();
    }

    function renderTypeTags() {
        if (!typeTagsList) {
            return;
        }
        typeTagsList.innerHTML = '';
        var q = typeTagSearch ? normalizeSearch(typeTagSearch.value) : '';

        if (typeTags.length === 0) {
            var none = document.createElement('span');
            none.className = 'muted';
            none.textContent = 'Aucun tag de genre créé pour le moment.';
            typeTagsList.appendChild(none);
            return;
        }

        var visibleCount = 0;
        typeTags.forEach(function (t) {
            var active = !!selectedTypeTagIds[t.id];
            if (!active && q !== '' && normalizeSearch(t.name).indexOf(q) === -1) {
                return;
            }
            visibleCount++;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chip-filter-btn' + (active ? ' is-active' : '');
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            var dot = document.createElement('span');
            dot.className = 'chip-tag-dot';
            dot.style.background = t.color || Core.tagRoleColor(t.name);
            btn.appendChild(dot);
            var lbl = document.createElement('span');
            lbl.textContent = t.name;
            btn.appendChild(lbl);

            btn.addEventListener('click', function () {
                if (isSpinning) {
                    return;
                }
                if (selectedTypeTagIds[t.id]) {
                    delete selectedTypeTagIds[t.id];
                } else {
                    selectedTypeTagIds[t.id] = true;
                }
                renderTypeTags();
                requestCandidatesFromServer();
            });
            typeTagsList.appendChild(btn);
        });

        if (visibleCount === 0 && q !== '') {
            var noMatch = document.createElement('span');
            noMatch.className = 'muted';
            noMatch.textContent = 'Aucun tag ne correspond.';
            typeTagsList.appendChild(noMatch);
        }

        if (clearTypeTagsBtn) {
            clearTypeTagsBtn.hidden = Object.keys(selectedTypeTagIds).length === 0;
        }
        syncStepSummaries();
    }

    function mapServerCandidates(rawCandidates) {
        var list = Array.isArray(rawCandidates) ? rawCandidates : [];
        var mapped = [];
        list.forEach(function (c) {
            var g = gamesById[Number(c.game_id)];
            if (!g) {
                return;
            }
            if (g.image_url) {
                getGameImage(g.image_url);
            }
            mapped.push({
                game: g,
                probability: Number(c.probability || 0),
                yesUsers: (c.yes_ids || []).map(function (id) { return usersById[id]; }).filter(Boolean),
                maybeUsers: (c.maybe_ids || []).map(function (id) { return usersById[id]; }).filter(Boolean),
                noUsers: (c.no_ids || []).map(function (id) { return usersById[id]; }).filter(Boolean),
                unvotedUsers: (c.unvoted_ids || []).map(function (id) { return usersById[id]; }).filter(Boolean),
                ownedUsers: (c.owned_ids || []).map(function (id) { return usersById[id]; }).filter(Boolean),
                familyUsers: (c.family_ids || []).map(function (id) { return usersById[id]; }).filter(Boolean),
                usedFreeAccess: !!c.used_free_access,
                usedFriendsPass: !!c.used_friends_pass,
                familyConflictCount: Number(c.family_conflict_count || 0)
            });
        });

        var totalProb = 0;
        mapped.forEach(function (item) { totalProb += item.probability; });
        if (totalProb > 0) {
            mapped.forEach(function (item) {
                item.sliceWeight = item.probability / totalProb;
            });
        }
        return mapped;
    }

    function applyWheelCandidates(candidates, useFlip) {
        wheelItems = mapServerCandidates(candidates);
        offscreenValid = false;

        if (winnerBox) {
            winnerBox.hidden = true;
        }
        if (wheelTicker) {
            wheelTicker.hidden = true;
            wheelTicker.textContent = '';
        }

        var vocalCount = getSelectedVocalUsers().length;
        var hasGames = wheelItems.length > 0;

        if (wheelStage) {
            wheelStage.hidden = !hasGames;
        }
        if (spinWheelBtn) {
            spinWheelBtn.disabled = !hasGames || isSpinning;
        }
        if (mobileSpinLabel) {
            mobileSpinLabel.textContent = hasGames
                ? ('Lancer la roue (' + wheelItems.length + ' jeu' + (wheelItems.length > 1 ? 'x' : '') + ')')
                : 'Lancer la roue';
        }
        if (mobileSpinBtn) {
            mobileSpinBtn.disabled = !hasGames || isSpinning;
        }
        syncMobileSpinBarVisibility();

        if (wheelEmptyMessage) {
            wheelEmptyMessage.hidden = hasGames;
            if (!hasGames) {
                if (vocalCount === 0) {
                    wheelEmptyMessage.textContent = 'Sélectionne au moins 1 joueur dans le vocal (étape 1) pour afficher la roue.';
                } else {
                    wheelEmptyMessage.textContent = 'Aucun jeu ne correspond à toutes ces conditions. Essayez de modifier les tags, de décocher l\'exclusion « Pas intéressé » ou de passer en mode « Juste tous intéressés ».';
                }
            }
        }

        drawWheel();
        renderEligibleList(useFlip);
    }

    var requestCandidatesFromServer = Core.debounce(function () {
        if (isSpinning) {
            return;
        }
        syncStateToUrl();
        syncStepSummaries();

        var vocalIds = Object.keys(selectedVocalIds);
        if (vocalIds.length === 0) {
            applyWheelCandidates([], true);
            return;
        }

        var seq = ++candidateReqSeq;
        var fd = new FormData();
        fd.append('action', 'selector_candidates');
        fd.append('vocal_ids', vocalIds.join(','));
        fd.append('type_tag_ids', Object.keys(selectedTypeTagIds).join(','));
        fd.append('excluded_ids', Object.keys(excludedGameIds).join(','));
        fd.append('mode', getSelectorMode());
        fd.append('include_family', includeSteamFamilyEl && !includeSteamFamilyEl.checked ? '0' : '1');
        fd.append('include_free', includeFreeGamesEl && !includeFreeGamesEl.checked ? '0' : '1');
        fd.append('include_friends_pass', includeFriendsPassEl && !includeFriendsPassEl.checked ? '0' : '1');
        fd.append('strict_no_dislike', strictNoDislikeEl && strictNoDislikeEl.checked ? '1' : '0');
        fd.append('require_all_tags', typeTagModeAll && typeTagModeAll.checked ? '1' : '0');

        postApi(fd).then(function (resp) {
            if (seq !== candidateReqSeq || !resp.ok) {
                return;
            }
            applyWheelCandidates(resp.candidates || [], true);
        }).catch(function (err) {
            showToast(err.message || 'Impossible de recalculer la roue.', 'error');
        });
    }, 55);

    // -------------------------------------------------------------------------
    // Rendu Canvas optimisé (offscreen canvas statique + rotation GPU-smooth)
    // -------------------------------------------------------------------------
    function sliceColor(idx, total) {
        var hue = Math.round((idx * 360 / Math.max(1, total) + 215) % 360);
        return 'hsl(' + hue + ', 58%, 38%)';
    }

    function truncateLabel(ctx, text, maxWidth) {
        if (ctx.measureText(text).width <= maxWidth) {
            return text;
        }
        var trimmed = text;
        while (trimmed.length > 1 && ctx.measureText(trimmed + '…').width > maxWidth) {
            trimmed = trimmed.slice(0, -1);
        }
        return trimmed + '…';
    }

    function rebuildOffscreenWheel() {
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var cssSize = 520;
        var targetPx = Math.round(cssSize * dpr);
        if (offscreenCanvas.width !== targetPx || offscreenCanvas.height !== targetPx) {
            offscreenCanvas.width = targetPx;
            offscreenCanvas.height = targetPx;
        }

        var ctx = offscreenCanvas.getContext('2d');
        if (!ctx) {
            return;
        }
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cssSize, cssSize);

        var cx = cssSize / 2;
        var cy = cssSize / 2;
        var radius = (cssSize / 2) - 10;

        if (wheelItems.length === 0) {
            ctx.restore();
            offscreenValid = true;
            return;
        }

        var startAngle = 0;

        wheelItems.forEach(function (item, idx) {
            var sliceAngle = 2 * Math.PI * (item.sliceWeight || (1 / wheelItems.length));
            var endAngle = startAngle + sliceAngle;
            var midAngle = startAngle + (sliceAngle / 2);

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, radius, startAngle, endAngle);
            ctx.closePath();
            ctx.clip();

            ctx.fillStyle = sliceColor(idx, wheelItems.length);
            ctx.fill();

            var img = item.game.image_url ? imageCache[item.game.image_url] : null;
            if (img && img.loadedOk && img.naturalWidth > 0 && img.naturalHeight > 0) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(midAngle);
                var isVeryWideSlice = sliceAngle > Math.PI * 1.2;
                var boxX = isVeryWideSlice ? -radius : radius * 0.14;
                var boxW = isVeryWideSlice ? 2 * radius : radius * 0.92;
                var chord = 2 * radius * Math.sin(Math.min(sliceAngle, Math.PI * 0.95) / 2);
                var boxH = isVeryWideSlice ? 2 * radius : Math.max(radius * 0.55, chord * 1.08);
                var imgRatio = img.naturalWidth / img.naturalHeight;
                var boxRatio = boxW / boxH;
                var drawW = boxW;
                var drawH = boxH;
                if (imgRatio > boxRatio) {
                    drawW = boxH * imgRatio;
                } else {
                    drawH = boxW / imgRatio;
                }
                var drawX = boxX + (boxW - drawW) / 2;
                var drawY = -drawH / 2;
                ctx.drawImage(img, drawX, drawY, drawW, drawH);
                ctx.restore();
            }

            ctx.fillStyle = 'rgba(15, 17, 23, 0.45)';
            ctx.fillRect(0, 0, cssSize, cssSize);

            if (sliceAngle >= 0.085) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(midAngle);
                var fontSize = sliceAngle >= 0.35 ? 14 : (sliceAngle >= 0.18 ? 12 : 10);
                ctx.font = '700 ' + fontSize + 'px "gg sans", "Noto Sans", system-ui, -apple-system, sans-serif';
                ctx.textAlign = 'right';
                ctx.textBaseline = 'middle';
                var label = truncateLabel(ctx, item.game.title, radius * 0.68);
                ctx.lineWidth = 3;
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
                ctx.strokeText(label, radius - 14, 0);
                ctx.fillStyle = '#ffffff';
                ctx.fillText(label, radius - 14, 0);
                ctx.restore();
            }

            ctx.restore();

            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + radius * Math.cos(startAngle), cy + radius * Math.sin(startAngle));
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
            ctx.lineWidth = 2;
            ctx.stroke();

            startAngle = endAngle;
        });

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.restore();
        offscreenValid = true;
    }

    function drawWheel() {
        if (!wheelCanvas) {
            return;
        }
        var ctx = wheelCanvas.getContext('2d');
        if (!ctx) {
            return;
        }

        if (!offscreenValid) {
            rebuildOffscreenWheel();
        }

        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var cssSize = 520;
        var targetPx = Math.round(cssSize * dpr);
        if (wheelCanvas.width !== targetPx || wheelCanvas.height !== targetPx) {
            wheelCanvas.width = targetPx;
            wheelCanvas.height = targetPx;
        }

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cssSize, cssSize);

        var cx = cssSize / 2;
        var cy = cssSize / 2;

        if (wheelItems.length === 0) {
            ctx.restore();
            return;
        }

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(currentRotation);
        ctx.drawImage(offscreenCanvas, -cx, -cy, cssSize, cssSize);
        ctx.restore();

        // Moyeu central fixe
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, 2 * Math.PI);
        ctx.fillStyle = '#1e1f22';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.font = '700 14px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText('🎮', cx, cy + 1);

        ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Liste des jeux éligibles (avec barre de proba Polls + FLIP)
    // -------------------------------------------------------------------------
    function renderEligibleList(useFlip) {
        if (eligibleCountEl) {
            eligibleCountEl.textContent = String(wheelItems.length);
        }
        if (restoreExcludedBtn) {
            restoreExcludedBtn.hidden = Object.keys(excludedGameIds).length === 0;
        }
        if (!eligibleGamesList) {
            return;
        }

        var existingRows = eligibleGamesList.querySelectorAll('.eligible-item');
        var mutate = function () {
            eligibleGamesList.innerHTML = '';

            if (wheelItems.length === 0) {
                var empty = document.createElement('p');
                empty.className = 'muted';
                empty.textContent = 'Aucun jeu éligible avec ces critères.';
                eligibleGamesList.appendChild(empty);
                return;
            }

            wheelItems.forEach(function (item) {
                var g = item.game;
                var pct = Math.round(item.probability * 1000) / 10;

                var row = eligibleItemCache[g.id];
                if (!row) {
                    row = document.createElement('div');
                    row.className = 'eligible-item';
                    row.dataset.gameId = String(g.id);
                    eligibleItemCache[g.id] = row;
                }
                row.innerHTML = '';

                var probFill = document.createElement('span');
                probFill.className = 'eligible-prob-bar';
                probFill.setAttribute('aria-hidden', 'true');
                probFill.style.width = Math.min(100, Math.max(2, pct)).toFixed(1) + '%';
                row.appendChild(probFill);

                if (g.image_url) {
                    var img = document.createElement('img');
                    img.className = 'eligible-thumb';
                    img.src = g.image_url;
                    img.alt = g.title;
                    img.loading = 'lazy';
                    img.addEventListener('error', function () {
                        img.remove();
                    });
                    row.appendChild(img);
                }

                var info = document.createElement('div');
                info.className = 'eligible-info';

                var title = document.createElement('div');
                title.className = 'eligible-title';
                title.textContent = g.title;
                info.appendChild(title);

                var meta = document.createElement('div');
                meta.className = 'eligible-meta';

                var pctSpan = document.createElement('span');
                pctSpan.className = 'eligible-pct';
                pctSpan.textContent = pct + '%';
                meta.appendChild(pctSpan);

                if (item.usedFreeAccess) {
                    var freeBadge = document.createElement('span');
                    freeBadge.className = 'badge-free';
                    freeBadge.textContent = 'Gratuit';
                    meta.appendChild(freeBadge);
                } else if (item.usedFriendsPass) {
                    var passBadge = document.createElement('span');
                    passBadge.className = 'badge-pass';
                    passBadge.setAttribute('data-tooltip', 'Accessible à 2 joueurs avec 1 seule copie grâce au Friends Pass');
                    passBadge.textContent = 'Friends Pass';
                    meta.appendChild(passBadge);
                }

                if (item.familyConflictCount >= 2) {
                    var warn = document.createElement('span');
                    warn.className = 'badge-warning';
                    warn.setAttribute('data-tooltip', item.familyConflictCount + ' joueurs utilisent Famille Steam (attention à la copie unique)');
                    warn.textContent = item.familyConflictCount + ' Famille';
                    meta.appendChild(warn);
                }

                info.appendChild(meta);
                row.appendChild(info);

                var exclBtn = document.createElement('button');
                exclBtn.type = 'button';
                exclBtn.className = 'btn-icon';
                exclBtn.setAttribute('data-tooltip', 'Retirer temporairement de la roue');
                exclBtn.setAttribute('aria-label', 'Retirer ' + g.title);
                exclBtn.innerHTML = Core.svgIcon('x', 13);
                exclBtn.addEventListener('click', function () {
                    if (isSpinning) {
                        return;
                    }
                    excludedGameIds[g.id] = true;
                    requestCandidatesFromServer();
                });
                row.appendChild(exclBtn);

                eligibleGamesList.appendChild(row);
            });
        };

        if (useFlip && existingRows.length > 0) {
            flipAnimate(existingRows, mutate, { duration: 250 });
        } else {
            mutate();
        }
    }

    // -------------------------------------------------------------------------
    // Célébration, carte gagnante, copie Discord & historique
    // -------------------------------------------------------------------------
    function launchWinnerConfetti() {
        if (!wheelStage || Core.prefersReducedMotion) {
            return;
        }
        var oldLayer = wheelStage.querySelector('.confetti-layer');
        if (oldLayer) {
            oldLayer.remove();
        }
        var layer = document.createElement('div');
        layer.className = 'confetti-layer';
        layer.setAttribute('aria-hidden', 'true');

        var colors = ['#5865f2', '#23a559', '#f0b232', '#eb459e', '#00a8fc', '#ffffff'];
        for (var i = 0; i < 28; i++) {
            var piece = document.createElement('span');
            piece.className = 'confetti-piece';
            piece.style.left = (15 + Math.random() * 70) + '%';
            piece.style.background = colors[i % colors.length];
            piece.style.setProperty('--dx', ((Math.random() - 0.5) * 220).toFixed(0) + 'px');
            piece.style.setProperty('--rot', ((Math.random() - 0.5) * 720).toFixed(0) + 'deg');
            piece.style.setProperty('--dur', (900 + Math.random() * 550).toFixed(0) + 'ms');
            piece.style.setProperty('--delay', (Math.random() * 140).toFixed(0) + 'ms');
            layer.appendChild(piece);
        }
        wheelStage.appendChild(layer);
        setTimeout(function () {
            if (layer.parentNode) {
                layer.remove();
            }
        }, 1650);
    }

    function formatDiscordShareText(item) {
        var g = item.game;
        var pct = Math.round(item.probability * 1000) / 10;
        var vocalNames = getSelectedVocalUsers().map(function (u) { return u.pseudo; });
        var lines = [
            '🎮 **Jeu choisi : ' + g.title + '** (' + pct + '% sur la roue)',
            '💰 Prix : ' + g.price_formatted
        ];
        if (vocalNames.length > 0) {
            lines.push('🎙️ Vocal (' + vocalNames.length + ') : ' + vocalNames.join(', '));
        }
        if (g.store_url) {
            lines.push('🔗 ' + g.store_url);
        }
        return lines.join('\n');
    }

    function renderSpinHistory() {
        if (!spinHistoryWrap || !spinHistoryList) {
            return;
        }
        if (spinHistory.length === 0) {
            spinHistoryWrap.hidden = true;
            spinHistoryList.innerHTML = '';
            return;
        }
        spinHistoryWrap.hidden = false;
        spinHistoryList.innerHTML = '';

        spinHistory.forEach(function (entry, idx) {
            var pill = document.createElement('span');
            pill.className = 'spin-history-pill' + (idx === 0 ? ' is-latest' : '');
            pill.textContent = '#' + (spinHistory.length - idx) + ' · ' + entry.title + ' (' + entry.pct + '%)';
            spinHistoryList.appendChild(pill);
        });
    }

    function renderWinnerBox(item) {
        if (!winnerBox) {
            return;
        }
        var g = item.game;
        var pct = Math.round(item.probability * 1000) / 10;

        spinHistory.unshift({ id: g.id, title: g.title, pct: pct });
        if (spinHistory.length > 6) {
            spinHistory.length = 6;
        }
        renderSpinHistory();

        winnerBox.innerHTML = '';
        winnerBox.classList.remove('is-celebrating');
        winnerBox.hidden = false;
        void winnerBox.offsetWidth;
        winnerBox.classList.add('is-celebrating');

        var top = document.createElement('div');
        top.className = 'winner-top';

        if (g.image_url) {
            var img = document.createElement('img');
            img.className = 'winner-cover';
            img.src = g.image_url;
            img.alt = g.title;
            top.appendChild(img);
        }

        var headInfo = document.createElement('div');
        headInfo.className = 'winner-info';

        var badge = document.createElement('div');
        badge.className = 'winner-badge';
        badge.textContent = '🎉 Jeu tiré au sort (' + pct + '% de chance)';
        headInfo.appendChild(badge);

        var title = document.createElement('h3');
        title.className = 'winner-title';
        title.textContent = g.title;
        headInfo.appendChild(title);

        var pills = document.createElement('div');
        pills.className = 'winner-pills';

        var pricePill = document.createElement('span');
        pricePill.className = 'price-pill' + (g.price <= 0 ? ' price-free' : '');
        pricePill.textContent = g.price_formatted;
        pills.appendChild(pricePill);

        var yesPill = document.createElement('span');
        yesPill.className = 'stat-pill stat-yes';
        yesPill.textContent = '👍 ' + item.yesUsers.length;
        pills.appendChild(yesPill);

        if (item.maybeUsers.length > 0) {
            var maybePill = document.createElement('span');
            maybePill.className = 'stat-pill stat-maybe';
            maybePill.textContent = '🤔 ' + item.maybeUsers.length;
            pills.appendChild(maybePill);
        }

        if (item.noUsers.length > 0) {
            var noPill = document.createElement('span');
            noPill.className = 'stat-pill stat-no';
            noPill.textContent = '👎 ' + item.noUsers.length;
            pills.appendChild(noPill);
        }

        if (item.usedFriendsPass) {
            var passPill = document.createElement('span');
            passPill.className = 'badge-pass';
            passPill.textContent = 'Friends Pass (1 copie pour 2)';
            pills.appendChild(passPill);
        }

        headInfo.appendChild(pills);

        var vocalNamesParts = [];
        if (item.yesUsers.length > 0) {
            vocalNamesParts.push('👍 ' + item.yesUsers.map(function (u) { return u.pseudo; }).join(', '));
        }
        if (item.maybeUsers.length > 0) {
            vocalNamesParts.push('🤔 ' + item.maybeUsers.map(function (u) { return u.pseudo; }).join(', '));
        }
        if (item.noUsers.length > 0) {
            vocalNamesParts.push('👎 ' + item.noUsers.map(function (u) { return u.pseudo; }).join(', '));
        }
        if (vocalNamesParts.length > 0) {
            var votersLine = document.createElement('div');
            votersLine.className = 'winner-voters';
            votersLine.textContent = vocalNamesParts.join(' · ');
            headInfo.appendChild(votersLine);
        }

        if (g.store_url) {
            var link = document.createElement('a');
            link.className = 'game-store-link';
            link.href = g.store_url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.textContent = g.store_label || 'Voir la page du jeu ↗';
            headInfo.appendChild(link);
        }

        top.appendChild(headInfo);
        winnerBox.appendChild(top);

        if (item.familyConflictCount >= 2) {
            var famWarn = document.createElement('div');
            famWarn.className = 'confirm-warning-box winner-family-warning';
            var famNames = item.familyUsers.map(function (u) { return u.pseudo; }).join(', ');
            famWarn.textContent = 'Attention Famille Steam : ' + item.familyConflictCount + ' joueurs du vocal (' + famNames + ') dépendent de Famille Steam sur ce jeu (impossible de jouer en même temps s\'il n\'y a qu\'une seule copie partagée).';
            winnerBox.appendChild(famWarn);
        }

        var actions = document.createElement('div');
        actions.className = 'winner-actions';

        var respinBtn = document.createElement('button');
        respinBtn.type = 'button';
        respinBtn.className = 'btn btn-primary';
        respinBtn.innerHTML = Core.svgIcon('refresh', 15) + '<span>Relancer</span>';
        respinBtn.addEventListener('click', function () {
            spinWheel();
        });
        actions.appendChild(respinBtn);

        var copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn btn-secondary';
        copyBtn.innerHTML = Core.svgIcon('copy', 15) + '<span>Copier pour Discord</span>';
        copyBtn.addEventListener('click', function () {
            Core.copyToClipboard(formatDiscordShareText(item)).then(function () {
                showToast('Résultat copié pour Discord !', 'success');
            }).catch(function () {
                showToast('Impossible de copier automatiquement.', 'error');
            });
        });
        actions.appendChild(copyBtn);

        var exclBtn = document.createElement('button');
        exclBtn.type = 'button';
        exclBtn.className = 'btn btn-ghost';
        exclBtn.textContent = 'Retirer ce jeu et relancer';
        exclBtn.addEventListener('click', function () {
            excludedGameIds[g.id] = true;
            var prevItems = wheelItems.filter(function (it) { return it.game.id !== g.id; });
            requestCandidatesFromServer();
            if (prevItems.length > 0) {
                setTimeout(function () {
                    if (!isSpinning && wheelItems.length > 0) {
                        spinWheel();
                    }
                }, 140);
            }
        });
        actions.appendChild(exclBtn);

        winnerBox.appendChild(actions);
    }

    function getSliceIndexAtPointer(rotation) {
        if (wheelItems.length === 0) {
            return -1;
        }
        var pointerAngle = -Math.PI / 2;
        var rel = ((pointerAngle - rotation) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        var accumAngle = 0;
        for (var i = 0; i < wheelItems.length; i++) {
            accumAngle += 2 * Math.PI * (wheelItems[i].sliceWeight || (1 / wheelItems.length));
            if (rel <= accumAngle + 1e-9 || i === wheelItems.length - 1) {
                return i;
            }
        }
        return wheelItems.length - 1;
    }

    function spinWheel() {
        if (isSpinning || wheelItems.length === 0) {
            return;
        }

        ensureAudioContext();
        isSpinning = true;
        setControlsLocked(true);
        if (spinWheelBtn) {
            spinWheelBtn.disabled = true;
        }
        if (winnerBox) {
            winnerBox.hidden = true;
        }
        if (wheelStage && window.innerWidth <= 960) {
            wheelStage.scrollIntoView({ behavior: Core.prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
        }

        var r = Math.random();
        var accum = 0;
        var winnerIdx = wheelItems.length - 1;
        var winnerStartOffset = 0;
        var winnerSliceAngle = 0;
        var offset = 0;

        for (var i = 0; i < wheelItems.length; i++) {
            var w = wheelItems[i].sliceWeight || (1 / wheelItems.length);
            var angle = 2 * Math.PI * w;
            if (r <= accum + w || i === wheelItems.length - 1) {
                winnerIdx = i;
                winnerStartOffset = offset;
                winnerSliceAngle = angle;
                break;
            }
            accum += w;
            offset += angle;
        }

        var jitter = (0.2 + Math.random() * 0.6) * winnerSliceAngle;
        var targetLocalAngle = winnerStartOffset + jitter;

        var pointerAngle = -Math.PI / 2;
        var desiredMod = ((pointerAngle - targetLocalAngle) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        var currentMod = ((currentRotation % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        var deltaMod = (desiredMod - currentMod + 2 * Math.PI) % (2 * Math.PI);

        var extraTurns = (5 + Math.floor(Math.random() * 3)) * 2 * Math.PI;
        var startRotation = currentRotation;
        var targetRotation = startRotation + extraTurns + deltaMod;

        var duration = Core.prefersReducedMotion ? 120 : 4500;
        var startTime = null;
        var lastTickSliceIdx = getSliceIndexAtPointer(currentRotation);
        if (wheelTicker && lastTickSliceIdx >= 0 && wheelItems[lastTickSliceIdx]) {
            wheelTicker.hidden = false;
            wheelTicker.textContent = wheelItems[lastTickSliceIdx].game.title;
        }

        function easeOutQuart(t) {
            return 1 - Math.pow(1 - t, 4);
        }

        function tick(ts) {
            if (startTime === null) {
                startTime = ts;
            }
            var elapsed = ts - startTime;
            var progress = Math.min(1, elapsed / duration);
            currentRotation = startRotation + (targetRotation - startRotation) * easeOutQuart(progress);
            drawWheel();

            var activeIdx = getSliceIndexAtPointer(currentRotation);
            if (activeIdx !== lastTickSliceIdx && activeIdx >= 0 && wheelItems[activeIdx]) {
                lastTickSliceIdx = activeIdx;
                if (wheelTicker) {
                    wheelTicker.textContent = wheelItems[activeIdx].game.title;
                }
                playTickSound();
                pulsePointerTick();
            }

            if (progress < 1) {
                window.requestAnimationFrame(tick);
            } else {
                currentRotation = targetRotation % (2 * Math.PI);
                drawWheel();
                isSpinning = false;
                setControlsLocked(false);
                if (spinWheelBtn) {
                    spinWheelBtn.disabled = wheelItems.length === 0;
                }
                if (mobileSpinBtn) {
                    mobileSpinBtn.disabled = wheelItems.length === 0;
                }
                if (wheelTicker && wheelItems[winnerIdx]) {
                    wheelTicker.textContent = '🎉 ' + wheelItems[winnerIdx].game.title;
                }
                renderWinnerBox(wheelItems[winnerIdx]);
                launchWinnerConfetti();
                if (winnerBox && typeof winnerBox.scrollIntoView === 'function') {
                    winnerBox.scrollIntoView({ behavior: Core.prefersReducedMotion ? 'auto' : 'smooth', block: 'nearest' });
                }
            }
        }

        window.requestAnimationFrame(tick);
    }

    // -------------------------------------------------------------------------
    // Barre sticky mobile « Lancer la roue »
    // -------------------------------------------------------------------------
    var wheelOnScreen = false;
    function syncMobileSpinBarVisibility() {
        if (!mobileSpinBar) {
            return;
        }
        var shouldShow = window.innerWidth <= 960 && !wheelOnScreen && wheelItems.length > 0;
        mobileSpinBar.hidden = !shouldShow;
    }

    if (mobileSpinBar && wheelStage && 'IntersectionObserver' in window) {
        var wheelObs = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                wheelOnScreen = entry.isIntersecting;
                syncMobileSpinBarVisibility();
            });
        }, { threshold: 0.15 });
        wheelObs.observe(wheelStage);
        window.addEventListener('resize', syncMobileSpinBarVisibility);
    }

    if (mobileSpinBtn) {
        mobileSpinBtn.addEventListener('click', spinWheel);
    }

    // -------------------------------------------------------------------------
    // Événements
    // -------------------------------------------------------------------------
    if (wheelSoundToggleBtn) {
        wheelSoundToggleBtn.addEventListener('click', function () {
            soundEnabled = !soundEnabled;
            try {
                localStorage.setItem('wheelSound', soundEnabled ? '1' : '0');
            } catch (err) {
                // Ignore
            }
            syncSoundButton();
        });
    }
    if (vocalSelectAllBtn) {
        vocalSelectAllBtn.addEventListener('click', function () {
            if (isSpinning) { return; }
            users.forEach(function (u) { selectedVocalIds[u.id] = true; });
            renderVocalUsers();
            requestCandidatesFromServer();
        });
    }
    if (vocalClearBtn) {
        vocalClearBtn.addEventListener('click', function () {
            if (isSpinning) { return; }
            selectedVocalIds = {};
            renderVocalUsers();
            requestCandidatesFromServer();
        });
    }
    if (typeTagSearch) {
        typeTagSearch.addEventListener('input', renderTypeTags);
    }
    if (typeTagModeAll) {
        typeTagModeAll.addEventListener('change', requestCandidatesFromServer);
    }
    if (clearTypeTagsBtn) {
        clearTypeTagsBtn.addEventListener('click', function () {
            if (isSpinning) { return; }
            selectedTypeTagIds = {};
            renderTypeTags();
            requestCandidatesFromServer();
        });
    }
    document.querySelectorAll('input[name="selectorMode"]').forEach(function (radio) {
        radio.addEventListener('change', requestCandidatesFromServer);
    });
    if (includeSteamFamilyEl) { includeSteamFamilyEl.addEventListener('change', requestCandidatesFromServer); }
    if (includeFreeGamesEl) { includeFreeGamesEl.addEventListener('change', requestCandidatesFromServer); }
    if (includeFriendsPassEl) { includeFriendsPassEl.addEventListener('change', requestCandidatesFromServer); }
    if (strictNoDislikeEl) { strictNoDislikeEl.addEventListener('change', requestCandidatesFromServer); }
    if (spinWheelBtn) { spinWheelBtn.addEventListener('click', spinWheel); }
    if (restoreExcludedBtn) {
        restoreExcludedBtn.addEventListener('click', function () {
            if (isSpinning) { return; }
            excludedGameIds = {};
            requestCandidatesFromServer();
        });
    }
    if (clearSpinHistoryBtn) {
        clearSpinHistoryBtn.addEventListener('click', function () {
            spinHistory = [];
            renderSpinHistory();
        });
    }

    window.addEventListener('profile:updated', function (ev) {
        var detail = ev && ev.detail ? ev.detail : {};
        var me = usersById[currentUserId];
        if (!me) {
            return;
        }
        if (detail.pseudo) {
            me.pseudo = detail.pseudo;
            var parts = String(detail.pseudo).trim().split(/\s+/);
            me.initials = parts.length >= 2
                ? (parts[0].slice(0, 1) + parts[1].slice(0, 1)).toUpperCase()
                : String(detail.pseudo).trim().slice(0, 2).toUpperCase();
        }
        if (Object.prototype.hasOwnProperty.call(detail, 'avatar')) {
            me.avatar = detail.avatar || null;
        }
        renderVocalUsers();
    });

    window.addEventListener('app:soft-refresh', function (ev) {
        if (isSpinning) {
            return;
        }
        ev.preventDefault();
        var fd = new FormData();
        fd.append('action', 'sync_state');
        fd.append('page', 'selecteur');
        postApi(fd).then(function (resp) {
            if (!resp.ok || !resp.payload) {
                return;
            }
            var p = resp.payload;
            users = Array.isArray(p.users) ? p.users : users;
            tags = Array.isArray(p.tags) ? p.tags : tags;
            games = Array.isArray(p.games) ? p.games : games;
            rebuildIndexes();
            Core.updateGamesCountBadges(games.length);
            renderVocalUsers();
            renderTypeTags();
            requestCandidatesFromServer();
            showToast('Sélecteur actualisé', 'info', 1800);
        }).finally(function () {
            if (ev.detail && typeof ev.detail.done === 'function') {
                ev.detail.done();
            }
        });
    });

    var urlModified = loadStateFromUrl();
    renderVocalUsers();
    renderTypeTags();
    if (!urlModified && Array.isArray(data.initialCandidates)) {
        applyWheelCandidates(data.initialCandidates, false);
    } else {
        requestCandidatesFromServer();
    }
})();
