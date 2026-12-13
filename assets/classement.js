(function () {
    'use strict';

    var Core = window.AppCore;
    var dataEl = document.getElementById('rankingData');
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
    var votes = Array.isArray(data.votes) ? data.votes : [];

    var usersById = {};
    var tagsById = {};
    var votesByGame = {};

    function rebuildIndexes() {
        usersById = {};
        users.forEach(function (u) {
            usersById[u.id] = u;
        });

        tagsById = {};
        tags.forEach(function (t) {
            tagsById[t.id] = t;
        });

        votesByGame = {};
        votes.forEach(function (v) {
            if (!votesByGame[v.game_id]) {
                votesByGame[v.game_id] = {};
            }
            votesByGame[v.game_id][v.user_id] = {
                interested: v.interested,
                owned: v.owned
            };
        });
    }

    rebuildIndexes();

    var searchEl = document.getElementById('filterSearch');
    var sortEl = document.getElementById('filterSort');
    var interestEl = document.getElementById('filterInterest');
    var ownedEl = document.getElementById('filterOwned');
    var priceEl = document.getElementById('filterPrice');
    var playerFilterList = document.getElementById('playerFilterList');
    var clearPlayersBtn = document.getElementById('clearPlayersBtn');
    var tagFilterList = document.getElementById('tagFilterList');
    var tagFilterSearch = document.getElementById('tagFilterSearch');
    var tagModeAllEl = document.getElementById('tagModeAll');
    var clearTagsBtn = document.getElementById('clearTagsBtn');
    var resetFiltersBtn = document.getElementById('resetFiltersBtn');
    var copyShareLinkBtn = document.getElementById('copyShareLinkBtn');
    var summaryEl = document.getElementById('rankingSummary');
    var resultsEl = document.getElementById('rankingResults');

    var selectedPlayerIds = {};
    var selectedTagIds = {};
    var untaggedOnly = false;
    var hiddenScopeCache = {};
    var scopeReqSeq = 0;
    var cardMap = {};
    var inFlightVoteByGame = {};

    // -------------------------------------------------------------------------
    // URLs partageables
    // -------------------------------------------------------------------------
    function loadFiltersFromUrl() {
        if (typeof URLSearchParams === 'undefined') {
            return;
        }
        var sp = new URLSearchParams(window.location.search);
        if (searchEl && sp.has('q')) {
            searchEl.value = sp.get('q') || '';
        }
        if (sortEl && sp.has('sort')) {
            var s = sp.get('sort');
            if (sortEl.querySelector('option[value="' + s + '"]')) {
                sortEl.value = s;
            }
        }
        if (interestEl && sp.has('interest')) {
            var iv = sp.get('interest');
            if (interestEl.querySelector('option[value="' + iv + '"]')) {
                interestEl.value = iv;
            }
        }
        if (ownedEl && sp.has('owned')) {
            var ov = sp.get('owned');
            if (ownedEl.querySelector('option[value="' + ov + '"]')) {
                ownedEl.value = ov;
            }
        }
        if (priceEl && sp.has('price')) {
            var pv = sp.get('price');
            if (priceEl.querySelector('option[value="' + pv + '"]')) {
                priceEl.value = pv;
            }
        }
        if (sp.has('players')) {
            String(sp.get('players') || '').split(',').forEach(function (idStr) {
                var id = Number(idStr);
                if (id > 0 && usersById[id]) {
                    selectedPlayerIds[id] = true;
                }
            });
        }
        if (sp.get('untagged') === '1') {
            untaggedOnly = true;
        } else if (sp.has('tags')) {
            String(sp.get('tags') || '').split(',').forEach(function (idStr) {
                var id = Number(idStr);
                if (id > 0 && tagsById[id]) {
                    selectedTagIds[id] = true;
                }
            });
        }
        if (tagModeAllEl && sp.has('tagMode')) {
            tagModeAllEl.checked = sp.get('tagMode') !== 'or';
        }
        Core.syncDiscordSelects();
    }

    function syncFiltersToUrl() {
        if (typeof URLSearchParams === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') {
            return;
        }
        var sp = new URLSearchParams();
        if (searchEl && searchEl.value.trim() !== '') {
            sp.set('q', searchEl.value.trim());
        }
        if (sortEl && sortEl.value !== 'most_interested') {
            sp.set('sort', sortEl.value);
        }
        if (interestEl && interestEl.value !== 'all') {
            sp.set('interest', interestEl.value);
        }
        if (ownedEl && ownedEl.value !== 'all') {
            sp.set('owned', ownedEl.value);
        }
        if (priceEl && priceEl.value !== 'all') {
            sp.set('price', priceEl.value);
        }
        var pIds = Object.keys(selectedPlayerIds);
        if (pIds.length > 0) {
            sp.set('players', pIds.join(','));
        }
        if (untaggedOnly) {
            sp.set('untagged', '1');
        } else {
            var tIds = Object.keys(selectedTagIds);
            if (tIds.length > 0) {
                sp.set('tags', tIds.join(','));
            }
        }
        if (tagModeAllEl && !tagModeAllEl.checked) {
            sp.set('tagMode', 'or');
        }
        var qs = sp.toString();
        var nextUrl = window.location.pathname + (qs ? ('?' + qs) : '');
        window.history.replaceState(null, '', nextUrl);
    }

    function getScopeKey() {
        return Object.keys(selectedPlayerIds).map(Number).sort(function (a, b) { return a - b; }).join(',');
    }

    function refreshHiddenScopeIfNeeded(cb) {
        var key = getScopeKey();
        if (key === '') {
            if (typeof cb === 'function') { cb(); }
            return;
        }
        if (Object.prototype.hasOwnProperty.call(hiddenScopeCache, key)) {
            if (typeof cb === 'function') { cb(); }
            return;
        }
        var seq = ++scopeReqSeq;
        var fd = new FormData();
        fd.append('action', 'ranking_hidden_scope');
        fd.append('user_ids', key);
        postApi(fd).then(function (resp) {
            if (!resp.ok) {
                return;
            }
            var set = {};
            (resp.hidden_game_ids || []).forEach(function (gid) {
                set[Number(gid)] = true;
            });
            hiddenScopeCache[key] = set;
            if (seq === scopeReqSeq && typeof cb === 'function') {
                cb();
            }
        }).catch(function () {
            if (typeof cb === 'function') { cb(); }
        });
    }

    function renderPlayerFilters() {
        if (!playerFilterList) {
            return;
        }
        playerFilterList.innerHTML = '';
        if (users.length === 0) {
            var empty = document.createElement('span');
            empty.className = 'muted';
            empty.textContent = 'Aucun joueur enregistré.';
            playerFilterList.appendChild(empty);
            return;
        }

        users.forEach(function (u) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'chip-filter-btn' + (selectedPlayerIds[u.id] ? ' is-active' : '');
            btn.setAttribute('aria-pressed', selectedPlayerIds[u.id] ? 'true' : 'false');
            btn.appendChild(createAvatarNode(u, 'avatar-xs'));
            var name = document.createElement('span');
            name.textContent = u.pseudo;
            btn.appendChild(name);

            btn.addEventListener('click', function () {
                if (selectedPlayerIds[u.id]) {
                    delete selectedPlayerIds[u.id];
                } else {
                    selectedPlayerIds[u.id] = true;
                }
                renderPlayerFilters();
                applyFiltersAndRender(true);
                refreshHiddenScopeIfNeeded(function () {
                    applyFiltersAndRender(true);
                });
            });

            playerFilterList.appendChild(btn);
        });

        if (clearPlayersBtn) {
            clearPlayersBtn.hidden = Object.keys(selectedPlayerIds).length === 0;
        }
    }

    function renderTagFilters() {
        if (!tagFilterList) {
            return;
        }
        tagFilterList.innerHTML = '';

        var tagQuery = tagFilterSearch ? normalizeSearch(tagFilterSearch.value) : '';

        var untaggedBtn = document.createElement('button');
        untaggedBtn.type = 'button';
        untaggedBtn.className = 'chip-filter-btn chip-filter-muted' + (untaggedOnly ? ' is-active' : '');
        untaggedBtn.setAttribute('aria-pressed', untaggedOnly ? 'true' : 'false');
        untaggedBtn.textContent = 'Sans tag';
        untaggedBtn.addEventListener('click', function () {
            untaggedOnly = !untaggedOnly;
            if (untaggedOnly) {
                selectedTagIds = {};
            }
            renderTagFilters();
            applyFiltersAndRender(true);
        });
        tagFilterList.appendChild(untaggedBtn);

        if (tags.length === 0) {
            var note = document.createElement('span');
            note.className = 'muted';
            note.textContent = 'Aucun tag créé pour le moment (ajoute-en depuis la liste des jeux).';
            tagFilterList.appendChild(note);
        } else {
            var visibleCount = 0;
            tags.forEach(function (t) {
                var active = !!selectedTagIds[t.id];
                if (!active && tagQuery !== '' && normalizeSearch(t.name).indexOf(tagQuery) === -1) {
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
                    untaggedOnly = false;
                    if (selectedTagIds[t.id]) {
                        delete selectedTagIds[t.id];
                    } else {
                        selectedTagIds[t.id] = true;
                    }
                    renderTagFilters();
                    applyFiltersAndRender(true);
                });
                tagFilterList.appendChild(btn);
            });
            if (visibleCount === 0 && tagQuery !== '') {
                var noMatch = document.createElement('span');
                noMatch.className = 'muted';
                noMatch.textContent = 'Aucun tag ne correspond.';
                tagFilterList.appendChild(noMatch);
            }
        }

        if (clearTagsBtn) {
            clearTagsBtn.hidden = !untaggedOnly && Object.keys(selectedTagIds).length === 0;
        }
    }

    function getActiveScopeUsers() {
        var ids = Object.keys(selectedPlayerIds).map(Number);
        if (ids.length === 0) {
            return users;
        }
        return ids.map(function (id) {
            return usersById[id];
        }).filter(Boolean);
    }

    function computeGameStats(game, scopeUsers) {
        var gameVotes = votesByGame[game.id] || {};
        var interested = [];
        var maybe = [];
        var notInterested = [];
        var ownedDirect = [];
        var ownedFamily = [];
        var accessAll = [];

        scopeUsers.forEach(function (u) {
            var v = gameVotes[u.id] || { interested: null, owned: 0 };
            if (v.interested === 1) {
                interested.push(u);
            } else if (v.interested === 2) {
                maybe.push(u);
            } else if (v.interested === 0) {
                notInterested.push(u);
            }
            if (v.owned === 1) {
                ownedDirect.push(u);
                accessAll.push({ user: u, kind: 1 });
            } else if (v.owned === 2) {
                ownedFamily.push(u);
                accessAll.push({ user: u, kind: 2 });
            }
        });

        var myVote = gameVotes[currentUserId] || { interested: null, owned: 0 };

        return {
            interested: interested,
            maybe: maybe,
            notInterested: notInterested,
            ownedDirect: ownedDirect,
            ownedFamily: ownedFamily,
            accessAll: accessAll,
            interestedCount: interested.length,
            maybeCount: maybe.length,
            notInterestedCount: notInterested.length,
            ownedDirectCount: ownedDirect.length,
            ownedFamilyCount: ownedFamily.length,
            accessCount: accessAll.length,
            netScore: (3 * interested.length) + maybe.length - (3 * notInterested.length),
            myInterested: myVote.interested,
            myOwned: myVote.owned
        };
    }

    function buildMiniVotersLine(label, items, badgeMode) {
        if (items.length === 0) {
            return null;
        }
        var row = document.createElement('div');
        row.className = 'rank-voter-row';

        var title = document.createElement('span');
        title.className = 'rank-voter-label';
        title.textContent = label + ' :';
        row.appendChild(title);

        var chips = document.createElement('div');
        chips.className = 'rank-voter-chips';
        items.forEach(function (entry) {
            var user = badgeMode ? entry.user : entry;
            var chip = document.createElement('span');
            chip.className = 'rank-mini-chip';
            chip.appendChild(createAvatarNode(user, 'avatar-xs'));
            var nm = document.createElement('span');
            nm.textContent = user.pseudo;
            chip.appendChild(nm);

            if (badgeMode && entry.kind === 2) {
                var fam = document.createElement('span');
                fam.className = 'badge-family';
                fam.textContent = 'Famille';
                chip.appendChild(fam);
            }
            chips.appendChild(chip);
        });
        row.appendChild(chips);
        return row;
    }

    function sendQuickVote(gameId, nextInterested, nextOwned) {
        if (!votesByGame[gameId]) {
            votesByGame[gameId] = {};
        }
        votesByGame[gameId][currentUserId] = {
            interested: nextInterested,
            owned: nextOwned
        };
        applyFiltersAndRender(true);

        if (inFlightVoteByGame[gameId]) {
            return;
        }
        inFlightVoteByGame[gameId] = true;

        var fd = new FormData();
        fd.append('action', 'vote');
        fd.append('game_id', String(gameId));
        fd.append('interested', nextInterested === null ? '' : String(nextInterested));
        fd.append('owned', String(nextOwned));

        postApi(fd).then(function (resp) {
            if (!resp.ok) {
                throw new Error(resp.error || 'Erreur lors du vote.');
            }
            votesByGame[gameId][currentUserId] = {
                interested: resp.interested,
                owned: resp.owned
            };
            applyFiltersAndRender(true);
        }).catch(function (err) {
            showToast(err.message || 'Erreur lors du vote.', 'error');
        }).finally(function () {
            delete inFlightVoteByGame[gameId];
        });
    }

    function buildQuickVoteBar(game, st) {
        var bar = document.createElement('div');
        bar.className = 'rank-quick-vote';
        bar.setAttribute('aria-label', 'Ton vote rapide');

        var lbl = document.createElement('span');
        lbl.className = 'rank-quick-vote-label';
        lbl.textContent = 'Mon vote :';
        bar.appendChild(lbl);

        var interestDefs = [
            { val: 1, emoji: '👍', title: 'Intéressé', cls: 'is-yes' },
            { val: 2, emoji: '🤔', title: 'Moyennement intéressé', cls: 'is-maybe' },
            { val: 0, emoji: '👎', title: 'Pas intéressé', cls: 'is-no' }
        ];

        interestDefs.forEach(function (def) {
            var active = st.myInterested === def.val;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'rank-qvote-btn ' + def.cls + (active ? ' is-active' : '');
            btn.setAttribute('data-tooltip', def.title);
            btn.setAttribute('aria-label', def.title);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            btn.textContent = def.emoji;
            btn.addEventListener('click', function () {
                var cur = (votesByGame[game.id] && votesByGame[game.id][currentUserId]) || { interested: null, owned: 0 };
                var nextInt = cur.interested === def.val ? null : def.val;
                sendQuickVote(game.id, nextInt, cur.owned);
            });
            bar.appendChild(btn);
        });

        var ownedActive = st.myOwned === 1;
        var ownedBtn = document.createElement('button');
        ownedBtn.type = 'button';
        ownedBtn.className = 'rank-qvote-btn rank-qvote-own' + (ownedActive ? ' is-active' : '');
        ownedBtn.setAttribute('data-tooltip', 'J\'ai le jeu');
        ownedBtn.setAttribute('aria-pressed', ownedActive ? 'true' : 'false');
        ownedBtn.innerHTML = Core.svgIcon(ownedActive ? 'check-circle' : 'circle', 13) + '<span>Je l\'ai</span>';
        ownedBtn.addEventListener('click', function () {
            var cur = (votesByGame[game.id] && votesByGame[game.id][currentUserId]) || { interested: null, owned: 0 };
            sendQuickVote(game.id, cur.interested, cur.owned === 1 ? 0 : 1);
        });
        bar.appendChild(ownedBtn);

        var famActive = st.myOwned === 2;
        var famBtn = document.createElement('button');
        famBtn.type = 'button';
        famBtn.className = 'rank-qvote-btn rank-qvote-fam' + (famActive ? ' is-active' : '');
        famBtn.setAttribute('data-tooltip', 'Famille Steam');
        famBtn.setAttribute('aria-pressed', famActive ? 'true' : 'false');
        famBtn.innerHTML = Core.svgIcon(famActive ? 'check-circle' : 'users', 13) + '<span>Famille</span>';
        famBtn.addEventListener('click', function () {
            var cur = (votesByGame[game.id] && votesByGame[game.id][currentUserId]) || { interested: null, owned: 0 };
            sendQuickVote(game.id, cur.interested, cur.owned === 2 ? 0 : 2);
        });
        bar.appendChild(famBtn);

        return bar;
    }

    function createOrUpdateRankCard(entry, rankNum, animateNew) {
        var g = entry.game;
        var st = entry.stats;
        var existing = cardMap[g.id];
        var card;

        if (!existing) {
            card = document.createElement('article');
            card.className = 'panel rank-card' + (animateNew ? ' rank-card-enter' : '');
            card.dataset.gameId = String(g.id);
            cardMap[g.id] = card;
        } else {
            card = existing;
            card.classList.remove('rank-card-enter');
        }

        card.innerHTML = '';

        var rankCol = document.createElement('div');
        rankCol.className = 'rank-badge' + (rankNum <= 3 ? ' rank-top-' + rankNum : '');
        rankCol.textContent = '#' + rankNum;
        card.appendChild(rankCol);

        var thumbWrap = document.createElement('div');
        thumbWrap.className = 'rank-thumb';
        if (g.image_url) {
            var img = document.createElement('img');
            img.src = g.image_url;
            img.alt = g.title;
            img.loading = 'lazy';
            img.addEventListener('error', function () {
                thumbWrap.innerHTML = '';
                var ph = document.createElement('div');
                ph.className = 'rank-thumb-placeholder';
                ph.textContent = '🎮';
                thumbWrap.appendChild(ph);
            });
            thumbWrap.appendChild(img);
        } else {
            var phEmpty = document.createElement('div');
            phEmpty.className = 'rank-thumb-placeholder';
            phEmpty.textContent = '🎮';
            thumbWrap.appendChild(phEmpty);
        }
        card.appendChild(thumbWrap);

        var body = document.createElement('div');
        body.className = 'rank-body';

        var head = document.createElement('div');
        head.className = 'rank-head';

        var title = document.createElement('h2');
        title.className = 'rank-title';
        title.textContent = g.title;
        head.appendChild(title);

        var meta = document.createElement('div');
        meta.className = 'rank-head-meta';

        var pricePill = document.createElement('span');
        pricePill.className = 'price-pill' + (g.price <= 0 ? ' price-free' : '');
        pricePill.textContent = g.price_formatted;
        meta.appendChild(pricePill);

        if (g.store_url) {
            var storeLink = document.createElement('a');
            storeLink.className = 'game-store-link';
            storeLink.href = g.store_url;
            storeLink.target = '_blank';
            storeLink.rel = 'noopener noreferrer';
            storeLink.textContent = g.store_label || 'Voir la page ↗';
            meta.appendChild(storeLink);
        }

        var gotoLink = document.createElement('a');
        gotoLink.className = 'btn btn-ghost btn-sm';
        gotoLink.href = 'index.php#game-' + g.id;
        gotoLink.textContent = 'Fiche →';
        meta.appendChild(gotoLink);

        head.appendChild(meta);
        body.appendChild(head);

        if (g.tag_ids.length > 0) {
            var tagsRow = document.createElement('div');
            tagsRow.className = 'rank-tags';
            g.tag_ids.forEach(function (tid) {
                var t = tagsById[tid];
                if (!t) {
                    return;
                }
                var pill = document.createElement('span');
                pill.className = 'tag-pill' + (t.is_player_limit ? ' tag-pill-limit' : '');
                pill.style.setProperty('--tag-dot', t.color || Core.tagRoleColor(t.name));
                pill.textContent = t.name;
                tagsRow.appendChild(pill);
            });
            body.appendChild(tagsRow);
        }

        var statsRow = document.createElement('div');
        statsRow.className = 'rank-stats';

        var sYes = document.createElement('span');
        sYes.className = 'stat-pill stat-yes';
        sYes.textContent = '👍 ' + st.interestedCount + ' intéressé' + (st.interestedCount > 1 ? 's' : '');
        statsRow.appendChild(sYes);

        if (st.maybeCount > 0) {
            var sMaybe = document.createElement('span');
            sMaybe.className = 'stat-pill stat-maybe';
            sMaybe.textContent = '🤔 ' + st.maybeCount + ' moyennement';
            statsRow.appendChild(sMaybe);
        }

        var sNo = document.createElement('span');
        sNo.className = 'stat-pill stat-no';
        sNo.textContent = '👎 ' + st.notInterestedCount + ' pas intéressé' + (st.notInterestedCount > 1 ? 's' : '');
        statsRow.appendChild(sNo);

        var sOwned = document.createElement('span');
        sOwned.className = 'stat-pill stat-owned';
        sOwned.textContent = st.ownedDirectCount + ' possédé' + (st.ownedDirectCount > 1 ? 's' : '');
        statsRow.appendChild(sOwned);

        if (st.ownedFamilyCount > 0) {
            var sFam = document.createElement('span');
            sFam.className = 'stat-pill stat-family';
            sFam.textContent = st.ownedFamilyCount + ' famille Steam';
            statsRow.appendChild(sFam);
        }

        body.appendChild(statsRow);
        body.appendChild(buildQuickVoteBar(g, st));

        var votersWrap = document.createElement('div');
        votersWrap.className = 'rank-voters';
        var yesLine = buildMiniVotersLine('Intéressés', st.interested, false);
        var maybeLine = buildMiniVotersLine('Moyennement', st.maybe, false);
        var noLine = buildMiniVotersLine('Pas intéressés', st.notInterested, false);
        var accLine = buildMiniVotersLine('Ont le jeu', st.accessAll, true);
        if (yesLine) { votersWrap.appendChild(yesLine); }
        if (maybeLine) { votersWrap.appendChild(maybeLine); }
        if (noLine) { votersWrap.appendChild(noLine); }
        if (accLine) { votersWrap.appendChild(accLine); }
        if (votersWrap.childNodes.length > 0) {
            body.appendChild(votersWrap);
        }

        card.appendChild(body);
        return card;
    }

    function applyFiltersAndRender(useFlip) {
        syncFiltersToUrl();

        var query = searchEl ? normalizeSearch(searchEl.value) : '';
        var sortBy = sortEl ? sortEl.value : 'most_interested';
        var interestFilter = interestEl ? interestEl.value : 'all';
        var ownedFilter = ownedEl ? ownedEl.value : 'all';
        var priceFilter = priceEl ? priceEl.value : 'all';
        var requireAllTags = tagModeAllEl ? tagModeAllEl.checked : true;
        var activeTagIds = Object.keys(selectedTagIds).map(Number);

        var scopeUsers = getActiveScopeUsers();
        var scopeSize = scopeUsers.length;
        var scopeKey = getScopeKey();
        var hasCustomScope = scopeKey !== '';
        var hiddenByScope = hasCustomScope ? (hiddenScopeCache[scopeKey] || {}) : {};

        var rows = [];
        games.forEach(function (g) {
            if (hasCustomScope && hiddenByScope[g.id]) {
                return;
            }

            if (query !== '') {
                var hay = normalizeSearch(g.title + ' ' + g.description);
                if (hay.indexOf(query) === -1) {
                    return;
                }
            }

            if (priceFilter === 'free' && g.price > 0) {
                return;
            }
            if (priceFilter === 'paid' && g.price <= 0) {
                return;
            }

            if (untaggedOnly) {
                if (g.tag_ids.length > 0) {
                    return;
                }
            } else if (activeTagIds.length > 0) {
                var matchTags = requireAllTags
                    ? activeTagIds.every(function (tid) { return g.tag_ids.indexOf(tid) !== -1; })
                    : activeTagIds.some(function (tid) { return g.tag_ids.indexOf(tid) !== -1; });
                if (!matchTags) {
                    return;
                }
            }

            var stats = computeGameStats(g, scopeUsers);
            var positiveCount = stats.interestedCount + stats.maybeCount;

            if (interestFilter === 'min_1_interested' && positiveCount < 1) { return; }
            if (interestFilter === 'all_selected_interested' && (scopeSize === 0 || positiveCount < scopeSize)) { return; }
            if (interestFilter === 'all_selected_yes_only' && (scopeSize === 0 || stats.interestedCount < scopeSize)) { return; }
            if (interestFilter === 'no_not_interested' && stats.notInterestedCount > 0) { return; }
            if (interestFilter === 'my_interested' && stats.myInterested !== 1) { return; }
            if (interestFilter === 'my_maybe' && stats.myInterested !== 2) { return; }
            if (interestFilter === 'my_not_interested' && stats.myInterested !== 0) { return; }
            if (interestFilter === 'my_unvoted' && stats.myInterested !== null) { return; }

            if (ownedFilter === 'min_1_access' && stats.accessCount < 1) { return; }
            if (ownedFilter === 'all_selected_access' && (scopeSize === 0 || stats.accessCount < scopeSize)) { return; }
            if (ownedFilter === 'all_selected_owned' && (scopeSize === 0 || stats.ownedDirectCount < scopeSize)) { return; }
            if (ownedFilter === 'nobody_has' && stats.accessCount > 0) { return; }
            if (ownedFilter === 'my_access' && stats.myOwned === 0) { return; }
            if (ownedFilter === 'my_missing' && stats.myOwned !== 0) { return; }

            rows.push({ game: g, stats: stats });
        });

        rows.sort(function (a, b) {
            var sa = a.stats;
            var sb = b.stats;
            var ga = a.game;
            var gb = b.game;

            if (sortBy === 'most_interested') {
                return (sb.interestedCount - sa.interestedCount)
                    || (sb.maybeCount - sa.maybeCount)
                    || (sa.notInterestedCount - sb.notInterestedCount)
                    || (sb.accessCount - sa.accessCount)
                    || ga.title.localeCompare(gb.title, 'fr');
            }
            if (sortBy === 'net_score') {
                return (sb.netScore - sa.netScore)
                    || (sb.interestedCount - sa.interestedCount)
                    || ga.title.localeCompare(gb.title, 'fr');
            }
            if (sortBy === 'most_access') {
                return (sb.accessCount - sa.accessCount)
                    || (sb.ownedDirectCount - sa.ownedDirectCount)
                    || (sb.interestedCount - sa.interestedCount)
                    || ga.title.localeCompare(gb.title, 'fr');
            }
            if (sortBy === 'most_owned') {
                return (sb.ownedDirectCount - sa.ownedDirectCount)
                    || (sb.accessCount - sa.accessCount)
                    || ga.title.localeCompare(gb.title, 'fr');
            }
            if (sortBy === 'least_not_interested') {
                return (sa.notInterestedCount - sb.notInterestedCount)
                    || (sb.interestedCount - sa.interestedCount)
                    || ga.title.localeCompare(gb.title, 'fr');
            }
            if (sortBy === 'price_asc') {
                return (ga.price - gb.price) || ga.title.localeCompare(gb.title, 'fr');
            }
            if (sortBy === 'price_desc') {
                return (gb.price - ga.price) || ga.title.localeCompare(gb.title, 'fr');
            }
            return ga.title.localeCompare(gb.title, 'fr');
        });

        if (summaryEl) {
            var scopeNote = hasCustomScope
                ? ' · Calculé sur ' + scopeSize + ' joueur' + (scopeSize > 1 ? 's' : '') + ' sélectionné' + (scopeSize > 1 ? 's' : '')
                : ' · Calculé sur tout le groupe (' + scopeSize + ')';
            summaryEl.textContent = rows.length + ' jeu' + (rows.length > 1 ? 'x' : '') + ' affiché' + (rows.length > 1 ? 's' : '') + ' sur ' + games.length + scopeNote;
        }

        if (!resultsEl) {
            return;
        }

        var existingCards = resultsEl.querySelectorAll('.rank-card');
        var mutate = function () {
            resultsEl.innerHTML = '';

            if (rows.length === 0) {
                var emptyBox = document.createElement('div');
                emptyBox.className = 'panel ranking-empty';
                emptyBox.textContent = 'Aucun jeu ne correspond à ces filtres.';
                resultsEl.appendChild(emptyBox);
                return;
            }

            rows.forEach(function (entry, idx) {
                var card = createOrUpdateRankCard(entry, idx + 1, !useFlip);
                if (!useFlip) {
                    card.style.setProperty('--enter-delay', (Math.min(idx, 8) * 24) + 'ms');
                }
                resultsEl.appendChild(card);
            });
        };

        if (useFlip && existingCards.length > 0) {
            flipAnimate(existingCards, mutate, { duration: 280 });
        } else {
            mutate();
        }
    }

    if (searchEl) {
        searchEl.addEventListener('input', Core.debounce(function () {
            applyFiltersAndRender(true);
        }, 120));
    }
    if (sortEl) { sortEl.addEventListener('change', function () { applyFiltersAndRender(true); }); }
    if (interestEl) { interestEl.addEventListener('change', function () { applyFiltersAndRender(true); }); }
    if (ownedEl) { ownedEl.addEventListener('change', function () { applyFiltersAndRender(true); }); }
    if (priceEl) { priceEl.addEventListener('change', function () { applyFiltersAndRender(true); }); }
    if (tagModeAllEl) { tagModeAllEl.addEventListener('change', function () { applyFiltersAndRender(true); }); }
    if (tagFilterSearch) { tagFilterSearch.addEventListener('input', renderTagFilters); }

    if (clearPlayersBtn) {
        clearPlayersBtn.addEventListener('click', function () {
            selectedPlayerIds = {};
            renderPlayerFilters();
            applyFiltersAndRender(true);
        });
    }

    if (clearTagsBtn) {
        clearTagsBtn.addEventListener('click', function () {
            selectedTagIds = {};
            untaggedOnly = false;
            renderTagFilters();
            applyFiltersAndRender(true);
        });
    }

    if (copyShareLinkBtn) {
        copyShareLinkBtn.addEventListener('click', function () {
            Core.copyToClipboard(window.location.href).then(function () {
                showToast('Lien du classement copié dans le presse-papiers !', 'success');
            }).catch(function () {
                showToast('Impossible de copier automatiquement le lien.', 'error');
            });
        });
    }

    if (resetFiltersBtn) {
        resetFiltersBtn.addEventListener('click', function () {
            if (searchEl) { searchEl.value = ''; }
            if (sortEl) { sortEl.value = 'most_interested'; }
            if (interestEl) { interestEl.value = 'all'; }
            if (ownedEl) { ownedEl.value = 'all'; }
            if (priceEl) { priceEl.value = 'all'; }
            Core.syncDiscordSelects();
            if (tagModeAllEl) { tagModeAllEl.checked = true; }
            if (tagFilterSearch) { tagFilterSearch.value = ''; }
            selectedPlayerIds = {};
            selectedTagIds = {};
            untaggedOnly = false;
            renderPlayerFilters();
            renderTagFilters();
            applyFiltersAndRender(true);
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
        renderPlayerFilters();
        applyFiltersAndRender(false);
    });

    window.addEventListener('app:soft-refresh', function (ev) {
        ev.preventDefault();
        var fd = new FormData();
        fd.append('action', 'sync_state');
        fd.append('page', 'classement');
        postApi(fd).then(function (resp) {
            if (!resp.ok || !resp.payload) {
                return;
            }
            var p = resp.payload;
            users = Array.isArray(p.users) ? p.users : users;
            tags = Array.isArray(p.tags) ? p.tags : tags;
            games = Array.isArray(p.games) ? p.games : games;
            votes = Array.isArray(p.votes) ? p.votes : votes;
            hiddenScopeCache = {};
            rebuildIndexes();
            Core.updateGamesCountBadges(games.length);
            renderPlayerFilters();
            renderTagFilters();
            applyFiltersAndRender(true);
            refreshHiddenScopeIfNeeded(function () {
                applyFiltersAndRender(true);
            });
            showToast('Classement actualisé', 'info', 1800);
        }).finally(function () {
            if (ev.detail && typeof ev.detail.done === 'function') {
                ev.detail.done();
            }
        });
    });

    loadFiltersFromUrl();
    renderPlayerFilters();
    renderTagFilters();
    applyFiltersAndRender(false);
    refreshHiddenScopeIfNeeded(function () {
        applyFiltersAndRender(true);
    });
})();
