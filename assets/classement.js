(function () {
    'use strict';

    var dataEl = document.getElementById('rankingData');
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

    function ruleMatchesGame(rule, game) {
        if (rule.game_id !== null && rule.game_id !== undefined && Number(rule.game_id) > 0) {
            return Number(rule.game_id) === Number(game.id);
        }
        var pattern = normalizeSearch(rule.title_pattern || '');
        return pattern !== '' && normalizeSearch(game.title).indexOf(pattern) !== -1;
    }

    var usersById = {};
    users.forEach(function (u) {
        usersById[u.id] = u;
    });

    var tagsById = {};
    tags.forEach(function (t) {
        tagsById[t.id] = t;
    });

    // votesByGame[gameId][userId] = { interested: null|0|1, owned: 0|1|2 }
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
    var summaryEl = document.getElementById('rankingSummary');
    var resultsEl = document.getElementById('rankingResults');

    var selectedPlayerIds = {};
    var selectedTagIds = {};
    var untaggedOnly = false;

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
                applyFiltersAndRender();
            });

            playerFilterList.appendChild(btn);
        });

        if (clearPlayersBtn) {
            clearPlayersBtn.hidden = Object.keys(selectedPlayerIds).length === 0;
        }
    }

    function normalizeSearch(str) {
        var s = String(str || '').toLowerCase().trim();
        if (typeof s.normalize === 'function') {
            s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        }
        return s;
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
            applyFiltersAndRender();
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
                btn.textContent = t.name;
                btn.addEventListener('click', function () {
                    untaggedOnly = false;
                    if (selectedTagIds[t.id]) {
                        delete selectedTagIds[t.id];
                    } else {
                        selectedTagIds[t.id] = true;
                    }
                    renderTagFilters();
                    applyFiltersAndRender();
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

    function applyFiltersAndRender() {
        var query = searchEl ? normalizeSearch(searchEl.value) : '';
        var sortBy = sortEl ? sortEl.value : 'most_interested';
        var interestFilter = interestEl ? interestEl.value : 'all';
        var ownedFilter = ownedEl ? ownedEl.value : 'all';
        var priceFilter = priceEl ? priceEl.value : 'all';
        var requireAllTags = tagModeAllEl ? tagModeAllEl.checked : true;
        var activeTagIds = Object.keys(selectedTagIds).map(Number);

        var scopeUsers = getActiveScopeUsers();
        var scopeSize = scopeUsers.length;
        var hasCustomScope = Object.keys(selectedPlayerIds).length > 0;

        var rows = [];
        games.forEach(function (g) {
            if (hasCustomScope && rules.length > 0) {
                var hiddenForSelectedPlayer = rules.some(function (r) {
                    return r.rule_type === 'hide_and_exclude'
                        && r.user_id !== null
                        && !!selectedPlayerIds[Number(r.user_id)]
                        && ruleMatchesGame(r, g);
                });
                if (hiddenForSelectedPlayer) {
                    return;
                }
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

            if (interestFilter === 'min_1_interested' && positiveCount < 1) {
                return;
            }
            if (interestFilter === 'all_selected_interested' && (scopeSize === 0 || positiveCount < scopeSize)) {
                return;
            }
            if (interestFilter === 'all_selected_yes_only' && (scopeSize === 0 || stats.interestedCount < scopeSize)) {
                return;
            }
            if (interestFilter === 'no_not_interested' && stats.notInterestedCount > 0) {
                return;
            }
            if (interestFilter === 'my_interested' && stats.myInterested !== 1) {
                return;
            }
            if (interestFilter === 'my_maybe' && stats.myInterested !== 2) {
                return;
            }
            if (interestFilter === 'my_not_interested' && stats.myInterested !== 0) {
                return;
            }
            if (interestFilter === 'my_unvoted' && stats.myInterested !== null) {
                return;
            }

            if (ownedFilter === 'min_1_access' && stats.accessCount < 1) {
                return;
            }
            if (ownedFilter === 'all_selected_access' && (scopeSize === 0 || stats.accessCount < scopeSize)) {
                return;
            }
            if (ownedFilter === 'all_selected_owned' && (scopeSize === 0 || stats.ownedDirectCount < scopeSize)) {
                return;
            }
            if (ownedFilter === 'nobody_has' && stats.accessCount > 0) {
                return;
            }
            if (ownedFilter === 'my_access' && stats.myOwned === 0) {
                return;
            }
            if (ownedFilter === 'my_missing' && stats.myOwned !== 0) {
                return;
            }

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
        resultsEl.innerHTML = '';

        if (rows.length === 0) {
            var emptyBox = document.createElement('div');
            emptyBox.className = 'panel ranking-empty';
            emptyBox.textContent = 'Aucun jeu ne correspond à ces filtres.';
            resultsEl.appendChild(emptyBox);
            return;
        }

        rows.forEach(function (entry, idx) {
            var g = entry.game;
            var st = entry.stats;
            var rankNum = idx + 1;

            var card = document.createElement('article');
            card.className = 'panel rank-card rank-card-enter';
            card.style.setProperty('--enter-delay', (Math.min(idx, 8) * 26) + 'ms');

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
            gotoLink.textContent = 'Voter →';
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
                    pill.className = 'tag-pill';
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
            sOwned.textContent = '✅ ' + st.ownedDirectCount + ' possédé' + (st.ownedDirectCount > 1 ? 's' : '');
            statsRow.appendChild(sOwned);

            if (st.ownedFamilyCount > 0) {
                var sFam = document.createElement('span');
                sFam.className = 'stat-pill stat-family';
                sFam.textContent = '👪 ' + st.ownedFamilyCount + ' famille Steam';
                statsRow.appendChild(sFam);
            }

            body.appendChild(statsRow);

            var votersWrap = document.createElement('div');
            votersWrap.className = 'rank-voters';
            var yesLine = buildMiniVotersLine('Intéressés', st.interested, false);
            var maybeLine = buildMiniVotersLine('Moyennement', st.maybe, false);
            var noLine = buildMiniVotersLine('Pas intéressés', st.notInterested, false);
            var accLine = buildMiniVotersLine('Ont le jeu', st.accessAll, true);
            if (yesLine) {
                votersWrap.appendChild(yesLine);
            }
            if (maybeLine) {
                votersWrap.appendChild(maybeLine);
            }
            if (noLine) {
                votersWrap.appendChild(noLine);
            }
            if (accLine) {
                votersWrap.appendChild(accLine);
            }
            if (votersWrap.childNodes.length > 0) {
                body.appendChild(votersWrap);
            }

            card.appendChild(body);
            resultsEl.appendChild(card);
        });
    }

    if (searchEl) {
        searchEl.addEventListener('input', applyFiltersAndRender);
    }
    if (sortEl) {
        sortEl.addEventListener('change', applyFiltersAndRender);
    }
    if (interestEl) {
        interestEl.addEventListener('change', applyFiltersAndRender);
    }
    if (ownedEl) {
        ownedEl.addEventListener('change', applyFiltersAndRender);
    }
    if (priceEl) {
        priceEl.addEventListener('change', applyFiltersAndRender);
    }
    if (tagModeAllEl) {
        tagModeAllEl.addEventListener('change', applyFiltersAndRender);
    }
    if (tagFilterSearch) {
        tagFilterSearch.addEventListener('input', renderTagFilters);
    }

    if (clearPlayersBtn) {
        clearPlayersBtn.addEventListener('click', function () {
            selectedPlayerIds = {};
            renderPlayerFilters();
            applyFiltersAndRender();
        });
    }

    if (clearTagsBtn) {
        clearTagsBtn.addEventListener('click', function () {
            selectedTagIds = {};
            untaggedOnly = false;
            renderTagFilters();
            applyFiltersAndRender();
        });
    }

    if (resetFiltersBtn) {
        resetFiltersBtn.addEventListener('click', function () {
            if (searchEl) { searchEl.value = ''; }
            if (sortEl) { sortEl.value = 'most_interested'; }
            if (interestEl) { interestEl.value = 'all'; }
            if (ownedEl) { ownedEl.value = 'all'; }
            if (priceEl) { priceEl.value = 'all'; }
            if (typeof window.syncDiscordSelects === 'function') {
                window.syncDiscordSelects();
            }
            if (tagModeAllEl) { tagModeAllEl.checked = true; }
            if (tagFilterSearch) { tagFilterSearch.value = ''; }
            selectedPlayerIds = {};
            selectedTagIds = {};
            untaggedOnly = false;
            renderPlayerFilters();
            renderTagFilters();
            applyFiltersAndRender();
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
        applyFiltersAndRender();
    });

    renderPlayerFilters();
    renderTagFilters();
    applyFiltersAndRender();
})();
