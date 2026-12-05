(function () {
    'use strict';

    var dataEl = document.getElementById('selectorData');
    if (!dataEl) {
        return;
    }

    var data;
    try {
        data = JSON.parse(dataEl.textContent || '{}');
    } catch (err) {
        return;
    }

    var currentUserId = Number(data.currentUserId || 0);
    var users = Array.isArray(data.users) ? data.users : [];
    var tags = Array.isArray(data.tags) ? data.tags : [];
    var games = Array.isArray(data.games) ? data.games : [];
    var votes = Array.isArray(data.votes) ? data.votes : [];
    var rules = Array.isArray(data.rules) ? data.rules : [];

    var usersById = {};
    users.forEach(function (u) {
        usersById[u.id] = u;
    });

    // votesByGame[gameId][userId] = { interested: null|0|1|2, owned: 0|1|2 }
    var votesByGame = {};
    votes.forEach(function (v) {
        if (!votesByGame[v.game_id]) {
            votesByGame[v.game_id] = {};
        }
        votesByGame[v.game_id][v.user_id] = {
            interested: v.interested,
            owned: v.owned
        };
    });

    function normalizeSearch(str) {
        var s = String(str || '').toLowerCase().trim();
        if (typeof s.normalize === 'function') {
            s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        }
        return s;
    }

    // Détection automatique des tags de nombre de joueurs (ex : "à 2 maximum", "à 4 max", "à 6 minimum")
    function parsePlayerCountTag(tagName) {
        var norm = normalizeSearch(tagName);
        var minPlayers = null;
        var maxPlayers = null;

        var mMax = norm.match(/\b(\d+)\s*(?:max|maximum)\b/) || norm.match(/\bmax(?:imum)?\s*(\d+)\b/);
        if (mMax) {
            maxPlayers = Number(mMax[1]);
        }

        var mMin = norm.match(/\b(\d+)\s*(?:min|minimum)\b/) || norm.match(/\bmin(?:imum)?\s*(\d+)\b/);
        if (mMin) {
            minPlayers = Number(mMin[1]);
        }

        return {
            isPlayerCount: minPlayers !== null || maxPlayers !== null,
            min: minPlayers,
            max: maxPlayers
        };
    }

    var tagInfoById = {};
    var typeTags = [];
    tags.forEach(function (t) {
        var parsed = parsePlayerCountTag(t.name);
        tagInfoById[t.id] = {
            id: t.id,
            name: t.name,
            isPlayerCount: parsed.isPlayerCount,
            min: parsed.min,
            max: parsed.max
        };
        if (!parsed.isPlayerCount) {
            typeTags.push(t);
        }
    });

    var gameLimitsById = {};
    var friendsPassByGameId = {};
    games.forEach(function (g) {
        var minReq = null;
        var maxAllowed = null;
        var typeTagIds = [];
        var hasPassTag = false;
        g.tag_ids.forEach(function (tid) {
            var info = tagInfoById[tid];
            if (!info) {
                return;
            }
            if (/\bfriends?\s*pass\b|\bpass\s*ami\b/i.test(info.name)) {
                hasPassTag = true;
            }
            if (info.isPlayerCount) {
                if (info.min !== null && (minReq === null || info.min > minReq)) {
                    minReq = info.min;
                }
                if (info.max !== null && (maxAllowed === null || info.max < maxAllowed)) {
                    maxAllowed = info.max;
                }
            } else {
                typeTagIds.push(tid);
            }
        });
        gameLimitsById[g.id] = {
            minPlayers: minReq,
            maxPlayers: maxAllowed,
            typeTagIds: typeTagIds
        };
        friendsPassByGameId[g.id] = hasPassTag || /\bfriends?\s*pass\b|\bpass\s*ami\b/i.test((g.title || '') + ' ' + (g.description || ''));
    });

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

    var wheelStage = document.getElementById('wheelStage');
    var wheelCanvas = document.getElementById('wheelCanvas');
    var wheelTicker = document.getElementById('wheelTicker');
    var wheelSoundToggleBtn = document.getElementById('wheelSoundToggle');
    var wheelEmptyMessage = document.getElementById('wheelEmptyMessage');
    var spinWheelBtn = document.getElementById('spinWheelBtn');
    var winnerBox = document.getElementById('winnerBox');
    var eligibleCountEl = document.getElementById('eligibleCount');
    var eligibleGamesList = document.getElementById('eligibleGamesList');
    var restoreExcludedBtn = document.getElementById('restoreExcludedBtn');

    // État
    var selectedVocalIds = {};
    if (currentUserId > 0 && usersById[currentUserId]) {
        selectedVocalIds[currentUserId] = true;
    }
    var selectedTypeTagIds = {};
    var excludedGameIds = {};

    var wheelItems = [];
    var currentRotation = 0;
    var isSpinning = false;
    var soundEnabled = true;
    try {
        soundEnabled = localStorage.getItem('wheelSound') !== '0';
    } catch (err) {
        soundEnabled = true;
    }
    var audioCtx = null;

    function syncSoundButton() {
        if (!wheelSoundToggleBtn) {
            return;
        }
        wheelSoundToggleBtn.textContent = soundEnabled ? '🔊 Son' : '🔇 Muet';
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
            restoreExcludedBtn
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

    // Préchargement des images des jeux pour la roue Canvas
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

    function createAvatarNode(user, sizeClass) {
        if (user.avatar) {
            var img = document.createElement('img');
            img.className = 'avatar ' + sizeClass;
            img.src = user.avatar;
            img.alt = user.pseudo;
            img.loading = 'lazy';
            img.addEventListener('error', function () {
                if (!img.parentElement) {
                    return;
                }
                var span = document.createElement('span');
                span.className = 'avatar avatar-fallback ' + sizeClass;
                span.style.background = user.color || '#4f46e5';
                span.setAttribute('aria-hidden', 'true');
                span.textContent = user.initials || '?';
                img.parentElement.replaceChild(span, img);
            });
            return img;
        }
        var fallback = document.createElement('span');
        fallback.className = 'avatar avatar-fallback ' + sizeClass;
        fallback.style.background = user.color || '#4f46e5';
        fallback.setAttribute('aria-hidden', 'true');
        fallback.textContent = user.initials || '?';
        return fallback;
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
                recomputeAndRender();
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
            btn.textContent = t.name;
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
                recomputeAndRender();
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
    }

    function computeEligibleGames() {
        var vocalUsers = getSelectedVocalUsers();
        var n = vocalUsers.length;
        if (n === 0) {
            return [];
        }

        var mode = getSelectorMode();
        var includeFamily = includeSteamFamilyEl ? includeSteamFamilyEl.checked : true;
        var includeFreeGames = includeFreeGamesEl ? includeFreeGamesEl.checked : true;
        var includeFriendsPass = includeFriendsPassEl ? includeFriendsPassEl.checked : true;
        var strictNoDislike = strictNoDislikeEl ? strictNoDislikeEl.checked : false;
        var requireAllTags = typeTagModeAll ? typeTagModeAll.checked : false;
        var activeTagIds = Object.keys(selectedTypeTagIds).map(Number);

        var eligible = [];

        function ruleMatchesGame(rule, game) {
            if (rule.game_id !== null && rule.game_id !== undefined && Number(rule.game_id) > 0) {
                return Number(rule.game_id) === Number(game.id);
            }
            var pattern = normalizeSearch(rule.title_pattern || '');
            return pattern !== '' && normalizeSearch(game.title).indexOf(pattern) !== -1;
        }

        function ruleAppliesToVocal(rule) {
            return rule.user_id === null || rule.user_id === undefined || !!selectedVocalIds[Number(rule.user_id)];
        }

        games.forEach(function (g) {
            if (excludedGameIds[g.id]) {
                return;
            }

            var blockedByRule = rules.some(function (r) {
                if (r.rule_type === 'hide_and_exclude') {
                    return r.user_id !== null && !!selectedVocalIds[Number(r.user_id)] && ruleMatchesGame(r, g);
                }
                if (r.rule_type === 'exclude_wheel') {
                    return ruleAppliesToVocal(r) && ruleMatchesGame(r, g);
                }
                return false;
            });
            if (blockedByRule) {
                return;
            }

            var limits = gameLimitsById[g.id] || { minPlayers: null, maxPlayers: null, typeTagIds: [] };
            if (limits.maxPlayers !== null && n > limits.maxPlayers) {
                return;
            }
            if (limits.minPlayers !== null && n < limits.minPlayers) {
                return;
            }

            if (activeTagIds.length > 0) {
                var matchTags = requireAllTags
                    ? activeTagIds.every(function (tid) { return g.tag_ids.indexOf(tid) !== -1; })
                    : activeTagIds.some(function (tid) { return g.tag_ids.indexOf(tid) !== -1; });
                if (!matchTags) {
                    return;
                }
            }

            var gVotes = votesByGame[g.id] || {};
            var yesUsers = [];
            var maybeUsers = [];
            var noUsers = [];
            var unvotedUsers = [];
            var ownedUsers = [];
            var familyUsers = [];

            vocalUsers.forEach(function (u) {
                var v = gVotes[u.id] || { interested: null, owned: 0 };
                var effectiveInterested = v.interested;

                for (var ri = 0; ri < rules.length; ri++) {
                    var r = rules[ri];
                    if (r.rule_type === 'force_interest' && Number(r.user_id) === Number(u.id) && ruleMatchesGame(r, g)) {
                        effectiveInterested = Number(r.weight_value);
                        break;
                    }
                }

                if (effectiveInterested === 1) {
                    yesUsers.push(u);
                } else if (effectiveInterested === 2) {
                    maybeUsers.push(u);
                } else if (effectiveInterested === 0) {
                    noUsers.push(u);
                } else {
                    unvotedUsers.push(u);
                }

                if (v.owned === 1) {
                    ownedUsers.push(u);
                } else if (v.owned === 2) {
                    familyUsers.push(u);
                }
            });

            if (strictNoDislike && noUsers.length > 0) {
                return;
            }

            // Score de pondération : Intéressé (+3), Moyennement (+1), Pas voté (+0.5), Pas intéressé (-3)
            var weight = (3 * yesUsers.length) + (1 * maybeUsers.length) + (0.5 * unvotedUsers.length) - (3 * noUsers.length);

            rules.forEach(function (r) {
                if (r.rule_type === 'wheel_bonus' && ruleAppliesToVocal(r) && ruleMatchesGame(r, g)) {
                    weight += Number(r.weight_value || 0);
                }
            });
            rules.forEach(function (r) {
                if (r.rule_type === 'wheel_multiplier' && ruleAppliesToVocal(r) && ruleMatchesGame(r, g)) {
                    weight *= Math.max(0, Number(r.weight_value === null ? 1 : r.weight_value));
                }
            });

            weight = Math.round(weight * 100) / 100;
            if (weight <= 0) {
                return;
            }

            var accessCount = ownedUsers.length + (includeFamily ? familyUsers.length : 0);
            var isFreeAccess = includeFreeGames && g.price <= 0;
            var isFriendsPassAccess = includeFriendsPass && !!friendsPassByGameId[g.id] && n === 2 && accessCount >= 1;
            var allHave = (accessCount === n) || isFreeAccess || isFriendsPassAccess;

            if (mode === 'all_have') {
                if (!allHave) {
                    return;
                }
            } else if (mode === 'all_interested') {
                if (noUsers.length > 0 || unvotedUsers.length > 0 || (yesUsers.length + maybeUsers.length) < n) {
                    return;
                }
            }

            eligible.push({
                game: g,
                weight: weight,
                yesUsers: yesUsers,
                maybeUsers: maybeUsers,
                noUsers: noUsers,
                unvotedUsers: unvotedUsers,
                ownedUsers: ownedUsers,
                familyUsers: familyUsers,
                allHave: allHave,
                usedFreeAccess: (accessCount < n) && isFreeAccess,
                usedFriendsPass: (accessCount < n) && !isFreeAccess && isFriendsPassAccess,
                familyConflictCount: (isFreeAccess || isFriendsPassAccess) ? 0 : (includeFamily ? familyUsers.length : 0)
            });
        });

        eligible.sort(function (a, b) {
            return (b.weight - a.weight)
                || (b.yesUsers.length - a.yesUsers.length)
                || (a.noUsers.length - b.noUsers.length)
                || a.game.title.localeCompare(b.game.title, 'fr');
        });

        var totalWeight = 0;
        eligible.forEach(function (item) {
            totalWeight += item.weight;
        });

        eligible.forEach(function (item) {
            item.probability = totalWeight > 0 ? (item.weight / totalWeight) : 0;
            if (item.game.image_url) {
                getGameImage(item.game.image_url);
            }
        });

        return eligible;
    }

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

    function drawWheel() {
        if (!wheelCanvas) {
            return;
        }
        var ctx = wheelCanvas.getContext('2d');
        if (!ctx) {
            return;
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
        var radius = (cssSize / 2) - 10;

        if (wheelItems.length === 0) {
            ctx.restore();
            return;
        }

        var totalWeight = 0;
        wheelItems.forEach(function (item) {
            totalWeight += item.weight;
        });

        var startAngle = currentRotation;

        wheelItems.forEach(function (item, idx) {
            var sliceAngle = (2 * Math.PI * item.weight) / totalWeight;
            var endAngle = startAngle + sliceAngle;
            var midAngle = startAngle + (sliceAngle / 2);

            ctx.save();
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, radius, startAngle, endAngle);
            ctx.closePath();
            ctx.clip();

            // Fond couleur par défaut
            ctx.fillStyle = sliceColor(idx, wheelItems.length);
            ctx.fill();

            // Image du jeu dans sa part (ratio conservé façon object-fit: cover)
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

            // Voile sombre pour garder le texte net
            ctx.fillStyle = 'rgba(15, 17, 23, 0.45)';
            ctx.fillRect(0, 0, cssSize, cssSize);

            // Titre lisible sur la part (masqué si part trop fine)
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

            // Bordure de part
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + radius * Math.cos(startAngle), cy + radius * Math.sin(startAngle));
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
            ctx.lineWidth = 2;
            ctx.stroke();

            startAngle = endAngle;
        });

        // Cercle extérieur
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Moyeu central
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, 2 * Math.PI);
        ctx.fillStyle = '#0f172a';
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

    function renderEligibleList() {
        if (eligibleCountEl) {
            eligibleCountEl.textContent = String(wheelItems.length);
        }
        if (restoreExcludedBtn) {
            restoreExcludedBtn.hidden = Object.keys(excludedGameIds).length === 0;
        }
        if (!eligibleGamesList) {
            return;
        }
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

            var row = document.createElement('div');
            row.className = 'eligible-item';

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
            pctSpan.textContent = pct + '% (' + item.weight + ' pts)';
            meta.appendChild(pctSpan);

            if (item.usedFreeAccess) {
                var freeBadge = document.createElement('span');
                freeBadge.className = 'badge-free';
                freeBadge.textContent = '🆓 Gratuit';
                meta.appendChild(freeBadge);
            } else if (item.usedFriendsPass) {
                var passBadge = document.createElement('span');
                passBadge.className = 'badge-pass';
                passBadge.title = 'Accessible à 2 joueurs avec 1 seule copie grâce au Friends Pass';
                passBadge.textContent = '🎟️ Friends Pass';
                meta.appendChild(passBadge);
            }

            if (item.familyConflictCount >= 2) {
                var warn = document.createElement('span');
                warn.className = 'badge-warning';
                warn.title = item.familyConflictCount + ' joueurs utilisent Famille Steam (attention à la copie unique)';
                warn.textContent = '⚠️ ' + item.familyConflictCount + ' Famille';
                meta.appendChild(warn);
            }

            info.appendChild(meta);
            row.appendChild(info);

            var exclBtn = document.createElement('button');
            exclBtn.type = 'button';
            exclBtn.className = 'btn-icon';
            exclBtn.title = 'Retirer temporairement de la roue';
            exclBtn.setAttribute('aria-label', 'Retirer ' + g.title);
            exclBtn.textContent = '×';
            exclBtn.addEventListener('click', function () {
                if (isSpinning) {
                    return;
                }
                excludedGameIds[g.id] = true;
                recomputeAndRender();
            });
            row.appendChild(exclBtn);

            eligibleGamesList.appendChild(row);
        });
    }

    function launchWinnerConfetti() {
        if (!wheelStage || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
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

    function renderWinnerBox(item) {
        if (!winnerBox) {
            return;
        }
        var g = item.game;
        var pct = Math.round(item.probability * 1000) / 10;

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
            passPill.textContent = '🎟️ Friends Pass (1 copie pour 2)';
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
            famWarn.textContent = '⚠️ Attention Famille Steam : ' + item.familyConflictCount + ' joueurs du vocal (' + famNames + ') dépendent de Famille Steam sur ce jeu (impossible de jouer en même temps s\'il n\'y a qu\'une seule copie partagée).';
            winnerBox.appendChild(famWarn);
        }

        var actions = document.createElement('div');
        actions.className = 'winner-actions';

        var respinBtn = document.createElement('button');
        respinBtn.type = 'button';
        respinBtn.className = 'btn btn-primary';
        respinBtn.textContent = '🔄 Relancer';
        respinBtn.addEventListener('click', function () {
            spinWheel();
        });
        actions.appendChild(respinBtn);

        var exclBtn = document.createElement('button');
        exclBtn.type = 'button';
        exclBtn.className = 'btn btn-ghost';
        exclBtn.textContent = 'Retirer ce jeu et relancer';
        exclBtn.addEventListener('click', function () {
            excludedGameIds[g.id] = true;
            recomputeAndRender();
            if (wheelItems.length > 0) {
                spinWheel();
            }
        });
        actions.appendChild(exclBtn);

        winnerBox.appendChild(actions);
    }

    function recomputeAndRender() {
        if (isSpinning) {
            return;
        }
        wheelItems = computeEligibleGames();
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
        renderEligibleList();
    }

    function getSliceIndexAtPointer(rotation) {
        if (wheelItems.length === 0) {
            return -1;
        }
        var totalWeight = 0;
        wheelItems.forEach(function (item) {
            totalWeight += item.weight;
        });
        if (totalWeight <= 0) {
            return -1;
        }
        var pointerAngle = -Math.PI / 2;
        var rel = ((pointerAngle - rotation) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        var accumAngle = 0;
        for (var i = 0; i < wheelItems.length; i++) {
            accumAngle += (2 * Math.PI * wheelItems[i].weight) / totalWeight;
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

        var totalWeight = 0;
        wheelItems.forEach(function (item) {
            totalWeight += item.weight;
        });

        var r = Math.random() * totalWeight;
        var accum = 0;
        var winnerIdx = wheelItems.length - 1;
        var winnerStartOffset = 0;
        var winnerSliceAngle = 0;

        var offset = 0;
        for (var i = 0; i < wheelItems.length; i++) {
            var w = wheelItems[i].weight;
            var angle = (2 * Math.PI * w) / totalWeight;
            if (r <= accum + w || i === wheelItems.length - 1) {
                winnerIdx = i;
                winnerStartOffset = offset;
                winnerSliceAngle = angle;
                break;
            }
            accum += w;
            offset += angle;
        }

        // Petit décalage aléatoire à l'intérieur de la part gagnante
        var jitter = (0.2 + Math.random() * 0.6) * winnerSliceAngle;
        var targetLocalAngle = winnerStartOffset + jitter;

        // La flèche est en haut (-Math.PI / 2)
        var pointerAngle = -Math.PI / 2;
        var desiredMod = ((pointerAngle - targetLocalAngle) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
        var currentMod = ((currentRotation % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        var deltaMod = (desiredMod - currentMod + 2 * Math.PI) % (2 * Math.PI);

        var extraTurns = (5 + Math.floor(Math.random() * 3)) * 2 * Math.PI;
        var startRotation = currentRotation;
        var targetRotation = startRotation + extraTurns + deltaMod;

        var duration = 4500;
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
            }

            if (progress < 1) {
                window.requestAnimationFrame(tick);
            } else {
                currentRotation = targetRotation % (2 * Math.PI);
                isSpinning = false;
                setControlsLocked(false);
                if (spinWheelBtn) {
                    spinWheelBtn.disabled = wheelItems.length === 0;
                }
                if (wheelTicker && wheelItems[winnerIdx]) {
                    wheelTicker.textContent = '🎉 ' + wheelItems[winnerIdx].game.title;
                }
                renderWinnerBox(wheelItems[winnerIdx]);
                launchWinnerConfetti();
                if (winnerBox && typeof winnerBox.scrollIntoView === 'function') {
                    winnerBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }
            }
        }

        window.requestAnimationFrame(tick);
    }

    // Événements
    if (wheelSoundToggleBtn) {
        wheelSoundToggleBtn.addEventListener('click', function () {
            soundEnabled = !soundEnabled;
            try {
                localStorage.setItem('wheelSound', soundEnabled ? '1' : '0');
            } catch (err) {
                // Ignore si localStorage bloqué
            }
            syncSoundButton();
        });
    }
    if (vocalSelectAllBtn) {
        vocalSelectAllBtn.addEventListener('click', function () {
            if (isSpinning) { return; }
            users.forEach(function (u) { selectedVocalIds[u.id] = true; });
            renderVocalUsers();
            recomputeAndRender();
        });
    }
    if (vocalClearBtn) {
        vocalClearBtn.addEventListener('click', function () {
            if (isSpinning) { return; }
            selectedVocalIds = {};
            renderVocalUsers();
            recomputeAndRender();
        });
    }
    if (typeTagSearch) {
        typeTagSearch.addEventListener('input', renderTypeTags);
    }
    if (typeTagModeAll) {
        typeTagModeAll.addEventListener('change', recomputeAndRender);
    }
    if (clearTypeTagsBtn) {
        clearTypeTagsBtn.addEventListener('click', function () {
            if (isSpinning) { return; }
            selectedTypeTagIds = {};
            renderTypeTags();
            recomputeAndRender();
        });
    }
    document.querySelectorAll('input[name="selectorMode"]').forEach(function (radio) {
        radio.addEventListener('change', recomputeAndRender);
    });
    if (includeSteamFamilyEl) {
        includeSteamFamilyEl.addEventListener('change', recomputeAndRender);
    }
    if (includeFreeGamesEl) {
        includeFreeGamesEl.addEventListener('change', recomputeAndRender);
    }
    if (includeFriendsPassEl) {
        includeFriendsPassEl.addEventListener('change', recomputeAndRender);
    }
    if (strictNoDislikeEl) {
        strictNoDislikeEl.addEventListener('change', recomputeAndRender);
    }
    if (spinWheelBtn) {
        spinWheelBtn.addEventListener('click', spinWheel);
    }
    if (restoreExcludedBtn) {
        restoreExcludedBtn.addEventListener('click', function () {
            if (isSpinning) { return; }
            excludedGameIds = {};
            recomputeAndRender();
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

    renderVocalUsers();
    renderTypeTags();
    recomputeAndRender();
})();
