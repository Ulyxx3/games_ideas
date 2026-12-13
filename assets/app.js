(function () {
    'use strict';

    var Core = window.AppCore;
    if (!Core) {
        return;
    }

    var prefersReducedMotion = Core.prefersReducedMotion;
    var normalizeSearch = Core.normalizeSearch;
    var postApi = Core.postApi;
    var showToast = Core.showToast;
    var flipAnimate = Core.flipAnimate;
    var askConfirm = Core.askConfirm;
    var closeDialogSmooth = Core.closeDialogSmooth;

    // -------------------------------------------------------------------------
    // Aperçus d'images avant upload (création de profil & couvertures de jeux)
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
            var wrapEl = boxEl.closest('.cover-upload-wrap') || boxEl.parentElement;
            var fileInput = boxEl.querySelector('.cover-upload-input');
            var previewImg = boxEl.querySelector('.cover-upload-preview');
            var clearBtn = wrapEl ? wrapEl.querySelector('.cover-upload-clear') : null;
            var formScope = boxEl.closest('form') || document;
            var urlInput = formScope.querySelector('[data-cover-url-input]');
            var keepInput = boxEl.dataset.coverUploader === 'edit' ? document.getElementById('editGameKeepExisting') : null;
            var removeInput = boxEl.dataset.coverUploader === 'edit' ? document.getElementById('editGameRemoveImage') : null;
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
                    if (keepInput) { keepInput.value = '0'; }
                    if (removeInput) { removeInput.value = '0'; }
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
                    if (keepInput) { keepInput.value = '0'; }
                    if (removeInput) { removeInput.value = '0'; }
                    showPreview(rawUrl);
                    return;
                }

                if (boxEl.dataset.existingLocalSrc) {
                    showPreview(boxEl.dataset.existingLocalSrc);
                    return;
                }

                clearPreview();
            }

            boxEl._syncCover = sync;

            if (previewImg) {
                previewImg.addEventListener('error', function () {
                    var hasLocalFile = fileInput && fileInput.files && fileInput.files.length > 0;
                    if (!hasLocalFile && !boxEl.dataset.existingLocalSrc) {
                        clearPreview();
                    }
                });
            }

            boxEl.addEventListener('click', function (ev) {
                if (ev.target === fileInput) {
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
                urlInput.addEventListener('input', function () {
                    if (urlInput.value.trim() !== '') {
                        delete boxEl.dataset.existingLocalSrc;
                    }
                    sync();
                });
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
                    delete boxEl.dataset.existingLocalSrc;
                    if (keepInput) { keepInput.value = '0'; }
                    if (removeInput) { removeInput.value = '1'; }
                    sync();
                });
            }

            sync();
        });
    }

    initCoverUploaders();

    // -------------------------------------------------------------------------
    // Barre de progression de vote & Consensus bar
    // -------------------------------------------------------------------------
    var voteProgressText = document.getElementById('voteProgressText');
    var voteProgressFill = document.getElementById('voteProgressFill');

    function updateVoteProgressBar() {
        var controls = document.querySelectorAll('.game-row .vote-controls');
        var total = controls.length;
        var voted = 0;
        controls.forEach(function (ctrl) {
            if (ctrl.dataset.interested !== '') {
                voted++;
            }
        });
        var pct = total > 0 ? Math.round((voted / total) * 1000) / 10 : 0;
        if (voteProgressText) {
            voteProgressText.textContent = voted + ' / ' + total + ' jeu' + (total > 1 ? 'x' : '') + ' voté' + (voted > 1 ? 's' : '');
        }
        if (voteProgressFill) {
            voteProgressFill.style.width = pct + '%';
        }
    }

    function updateConsensusBar(gameRow, consensus) {
        if (!gameRow || !consensus) {
            return;
        }
        var wrap = gameRow.querySelector('[data-consensus-bar]');
        if (!wrap) {
            return;
        }
        var yes = Number(consensus.yes || 0);
        var maybe = Number(consensus.maybe || 0);
        var no = Number(consensus.no || 0);
        var total = yes + maybe + no;

        wrap.dataset.yes = String(yes);
        wrap.dataset.maybe = String(maybe);
        wrap.dataset.no = String(no);
        wrap.classList.toggle('is-empty', total === 0);
        wrap.setAttribute('data-tooltip', total > 0 ? (yes + ' 👍 · ' + maybe + ' 🤔 · ' + no + ' 👎') : 'Aucun avis exprimé pour le moment');

        var yesPct = total > 0 ? (yes / total) * 100 : 0;
        var maybePct = total > 0 ? (maybe / total) * 100 : 0;
        var noPct = total > 0 ? Math.max(0, 100 - yesPct - maybePct) : 0;

        var segYes = wrap.querySelector('.consensus-yes');
        var segMaybe = wrap.querySelector('.consensus-maybe');
        var segNo = wrap.querySelector('.consensus-no');
        if (segYes) { segYes.style.width = yesPct.toFixed(2) + '%'; }
        if (segMaybe) { segMaybe.style.width = maybePct.toFixed(2) + '%'; }
        if (segNo) { segNo.style.width = noPct.toFixed(2) + '%'; }

        var countsEl = wrap.querySelector('.game-consensus-counts');
        if (countsEl) {
            countsEl.innerHTML = '';
            if (total === 0) {
                var emptySp = document.createElement('span');
                emptySp.className = 'consensus-count-empty';
                emptySp.textContent = '0 vote';
                countsEl.appendChild(emptySp);
            } else {
                var sY = document.createElement('span');
                sY.className = 'consensus-count-yes';
                sY.textContent = yes + '👍';
                countsEl.appendChild(sY);
                if (maybe > 0) {
                    var sM = document.createElement('span');
                    sM.className = 'consensus-count-maybe';
                    sM.textContent = maybe + '🤔';
                    countsEl.appendChild(sM);
                }
                if (no > 0) {
                    var sN = document.createElement('span');
                    sN.className = 'consensus-count-no';
                    sN.textContent = no + '👎';
                    countsEl.appendChild(sN);
                }
            }
        }
    }

    // -------------------------------------------------------------------------
    // Votes en direct & pilules glissantes (batching strict lecture -> écriture)
    // -------------------------------------------------------------------------
    var INTEREST_TONES = { '1': 'tone-yes', '2': 'tone-maybe', '0': 'tone-no' };
    var OWNED_TONES = { '1': 'tone-owned', '2': 'tone-family' };

    function measureRowIndicator(rowEl, toneMap) {
        if (!rowEl) {
            return null;
        }
        var indicator = rowEl.querySelector('.vote-pill-indicator');
        if (!indicator) {
            return null;
        }
        var activeBtn = rowEl.querySelector('.vote-btn.is-active');
        if (!activeBtn || activeBtn.offsetWidth === 0 || activeBtn.offsetHeight === 0) {
            return { indicator: indicator, toneMap: toneMap, visible: false };
        }
        var val = activeBtn.dataset.voteInterest !== undefined
            ? activeBtn.dataset.voteInterest
            : activeBtn.dataset.voteOwned;
        return {
            indicator: indicator,
            toneMap: toneMap,
            visible: true,
            tone: toneMap[String(val)] || null,
            left: activeBtn.offsetLeft,
            top: activeBtn.offsetTop,
            width: activeBtn.offsetWidth,
            height: activeBtn.offsetHeight
        };
    }

    function applyRowIndicator(measure, animate) {
        if (!measure) {
            return;
        }
        var indicator = measure.indicator;
        if (!animate) {
            indicator.classList.remove('is-ready');
        }
        Object.keys(measure.toneMap).forEach(function (k) {
            indicator.classList.remove(measure.toneMap[k]);
        });
        if (!measure.visible) {
            indicator.classList.remove('is-visible');
        } else {
            if (measure.tone) {
                indicator.classList.add(measure.tone);
            }
            indicator.style.transform = 'translate3d(' + measure.left + 'px, ' + measure.top + 'px, 0)';
            indicator.style.width = measure.width + 'px';
            indicator.style.height = measure.height + 'px';
            indicator.classList.add('is-visible');
        }
    }

    function syncVoteIndicators(controlsEl, animate) {
        if (!controlsEl) {
            return;
        }
        controlsEl.classList.add('has-pill-indicators');
        var m1 = measureRowIndicator(controlsEl.querySelector('.vote-interest-row'), INTEREST_TONES);
        var m2 = measureRowIndicator(controlsEl.querySelector('.vote-owned-row'), OWNED_TONES);
        applyRowIndicator(m1, animate);
        applyRowIndicator(m2, animate);
        if (!animate && !prefersReducedMotion) {
            window.requestAnimationFrame(function () {
                if (m1 && m1.indicator) { m1.indicator.classList.add('is-ready'); }
                if (m2 && m2.indicator) { m2.indicator.classList.add('is-ready'); }
            });
        }
    }

    function syncAllVoteIndicators(animate) {
        var ctrls = document.querySelectorAll('.game-row:not([hidden]) .vote-controls');
        var jobs = [];
        // Passe 1 : lecture DOM uniquement
        ctrls.forEach(function (ctrl) {
            ctrl.classList.add('has-pill-indicators');
            jobs.push({
                m1: measureRowIndicator(ctrl.querySelector('.vote-interest-row'), INTEREST_TONES),
                m2: measureRowIndicator(ctrl.querySelector('.vote-owned-row'), OWNED_TONES)
            });
        });
        // Passe 2 : écriture DOM uniquement (aucun reflow forcé dans la boucle)
        jobs.forEach(function (job) {
            applyRowIndicator(job.m1, animate);
            applyRowIndicator(job.m2, animate);
        });
        if (!animate && !prefersReducedMotion && jobs.length > 0) {
            window.requestAnimationFrame(function () {
                jobs.forEach(function (job) {
                    if (job.m1 && job.m1.indicator) { job.m1.indicator.classList.add('is-ready'); }
                    if (job.m2 && job.m2.indicator) { job.m2.indicator.classList.add('is-ready'); }
                });
            });
        }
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
            var ownedIcon = btnOwned.querySelector('.vote-svg-icon');
            if (ownedIcon) {
                ownedIcon.innerHTML = Core.svgIcon(ownedActive ? 'check-circle' : 'circle', 15);
            }
        }
        if (btnFamily) {
            var familyActive = owned === 2;
            btnFamily.classList.toggle('is-active', familyActive);
            btnFamily.setAttribute('aria-pressed', familyActive ? 'true' : 'false');
            var famIcon = btnFamily.querySelector('.vote-svg-icon');
            if (famIcon) {
                famIcon.innerHTML = Core.svgIcon(familyActive ? 'check-circle' : 'users', 15);
            }
        }

        syncVoteIndicators(controlsEl, !prefersReducedMotion);
    }

    function replaceVotersContentWithFlip(votersPanel, nextHtml, forceExpand) {
        if (!votersPanel) {
            return;
        }
        var votersContent = votersPanel.querySelector('.voters-content');
        if (!votersContent) {
            return;
        }
        if (typeof votersPanel._cleanupMorph === 'function') {
            votersPanel._cleanupMorph();
        }
        var wasExpanded = typeof forceExpand === 'boolean'
            ? forceExpand
            : votersPanel.classList.contains('is-expanded');

        // Capturer positions avant mise à jour pour FLIP fluide des chips/rings
        var selector = (window.innerWidth <= 960 && !wasExpanded)
            ? '.voter-ring[data-voter-id]'
            : '.voter-chip[data-voter-id]';

        var prevRects = {};
        if (!prefersReducedMotion) {
            votersContent.querySelectorAll(selector).forEach(function (el) {
                var id = el.getAttribute('data-voter-id');
                if (id) {
                    prevRects[id] = el.getBoundingClientRect();
                }
            });
        }

        votersContent.innerHTML = nextHtml;
        votersContent.querySelectorAll('img.avatar').forEach(Core.attachAvatarFallback);

        var newTrigger = votersContent.querySelector('.voters-compact-trigger');
        if (wasExpanded && newTrigger) {
            votersPanel.classList.add('is-expanded');
            newTrigger.setAttribute('aria-expanded', 'true');
        } else {
            votersPanel.classList.remove('is-expanded');
        }

        if (!prefersReducedMotion && Object.keys(prevRects).length > 0) {
            var moved = [];
            votersContent.querySelectorAll(selector).forEach(function (el) {
                var id = el.getAttribute('data-voter-id');
                var prev = id ? prevRects[id] : null;
                if (!prev) {
                    el.classList.add('voter-pop-in');
                    return;
                }
                var next = el.getBoundingClientRect();
                var dx = prev.left - next.left;
                var dy = prev.top - next.top;
                if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
                    el.style.transition = 'none';
                    el.style.transform = 'translate3d(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px, 0)';
                    moved.push(el);
                }
            });
            if (moved.length > 0) {
                void votersContent.offsetWidth;
                moved.forEach(function (el) {
                    el.style.transition = 'transform 260ms var(--ease-spring)';
                    el.style.transform = 'translate3d(0, 0, 0)';
                    setTimeout(function () {
                        el.style.transition = '';
                        el.style.transform = '';
                    }, 280);
                });
            }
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
            if (votersPanel) {
                replaceVotersContentWithFlip(votersPanel, data.voters_html);
            }

            var gameRow = controlsEl.closest('.game-row');
            if (gameRow) {
                updateConsensusBar(gameRow, data.consensus);
                if (hideVotedActive) {
                    gameRow.classList.toggle('is-just-voted', data.interested !== null);
                }
                var delBtn = gameRow.querySelector('.js-delete-game');
                if (delBtn && votersPanel) {
                    var cnt = votersPanel.querySelectorAll('.voter-chip').length;
                    delBtn.dataset.votesCount = String(cnt);
                }
            }
            updateVoteProgressBar();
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
            showToast(err.message || 'Erreur lors du vote.', 'error');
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
        updateVoteProgressBar();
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
    // Filtrer les jeux déjà votés + recherche rapide + filtre rapide sur index.php
    // -------------------------------------------------------------------------
    var HIDE_VOTED_STORAGE_KEY = 'games_ideas_hide_voted';
    var listSearchInput = document.getElementById('listSearch');
    var listQuickFilterEl = document.getElementById('listQuickFilter');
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
        var hasQuick = listQuickFilterEl && listQuickFilterEl.value !== 'all';

        if (noSearchResultsNotice) {
            noSearchResultsNotice.hidden = !((hasSearch || hasQuick) && visibleRows === 0);
        }
        if (allVotedNotice) {
            allVotedNotice.hidden = !(hideVotedActive && !hasSearch && !hasQuick && visibleRows === 0);
        }
    }

    function applyIndexFilters(resetJustVoted, animateFlip) {
        var q = listSearchInput ? normalizeSearch(listSearchInput.value) : '';
        var quick = listQuickFilterEl ? listQuickFilterEl.value : 'all';
        var rows = document.querySelectorAll('.game-row');

        var mutate = function () {
            rows.forEach(function (row) {
                if (resetJustVoted) {
                    row.classList.remove('is-just-voted');
                }

                var ctrl = row.querySelector('.vote-controls');
                var myInt = ctrl ? ctrl.dataset.interested : '';
                var hasInterestVote = myInt !== '';
                var hiddenByVoted = hideVotedActive && hasInterestVote && !row.classList.contains('is-just-voted');

                var hiddenByQuick = false;
                if (quick === 'unvoted') {
                    hiddenByQuick = hasInterestVote;
                } else if (quick === 'my_yes') {
                    hiddenByQuick = myInt !== '1';
                } else if (quick === 'free') {
                    hiddenByQuick = Number(row.dataset.price || 0) > 0;
                }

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

                row.hidden = !!(hiddenByVoted || hiddenByQuick || hiddenBySearch);
                if (!row.hidden && row.classList.contains('anim-reveal') && !row.classList.contains('is-visible')) {
                    var rect = row.getBoundingClientRect();
                    if (rect.top < window.innerHeight + 160) {
                        row.classList.add('is-visible');
                    }
                }
            });
        };

        if (animateFlip) {
            flipAnimate(rows, mutate, { duration: 260 });
        } else {
            mutate();
        }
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
            }, { rootMargin: '80px 0px', threshold: 0.02 });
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
                row.style.setProperty('--reveal-delay', (Math.min(aboveIdx, 5) * 26) + 'ms');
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
        listSearchInput.addEventListener('input', Core.debounce(function () {
            applyIndexFilters(false, true);
        }, 120));
    }

    if (listQuickFilterEl) {
        listQuickFilterEl.addEventListener('change', function () {
            applyIndexFilters(false, true);
        });
    }

    if (clearListSearchBtn) {
        clearListSearchBtn.addEventListener('click', function () {
            if (listSearchInput) { listSearchInput.value = ''; }
            if (listQuickFilterEl) {
                listQuickFilterEl.value = 'all';
                Core.syncDiscordSelects();
            }
            applyIndexFilters(false, true);
            if (listSearchInput) { listSearchInput.focus(); }
        });
    }

    if (toggleHideVotedInput) {
        toggleHideVotedInput.checked = hideVotedActive;
        toggleHideVotedInput.addEventListener('change', function () {
            hideVotedActive = !!toggleHideVotedInput.checked;
            persistHideVoted();
            applyIndexFilters(true, true);
        });
        applyIndexFilters(true, false);
    }

    if (reapplyHideVotedBtn) {
        reapplyHideVotedBtn.addEventListener('click', function () {
            applyIndexFilters(true, true);
        });
    }

    if (showAllGamesBtn) {
        showAllGamesBtn.addEventListener('click', function () {
            hideVotedActive = false;
            persistHideVoted();
            applyIndexFilters(true, true);
        });
    }

    // Support ancre #game-X même si "Masquer déjà votés" est actif
    function handleGameAnchor() {
        var h = window.location.hash || '';
        if (h.indexOf('#game-') !== 0) {
            return;
        }
        var targetRow = document.querySelector(h);
        if (!targetRow || !targetRow.classList.contains('game-row')) {
            return;
        }
        if (targetRow.hidden) {
            targetRow.classList.add('is-just-voted');
            targetRow.hidden = false;
            syncHideVotedControls();
            syncAllVoteIndicators(false);
        }
        if (targetRow.classList.contains('anim-reveal')) {
            targetRow.classList.add('is-visible');
        }
        setTimeout(function () {
            targetRow.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
            targetRow.classList.add('is-highlighted');
            setTimeout(function () {
                targetRow.classList.remove('is-highlighted');
            }, 1800);
        }, 100);
    }

    handleGameAnchor();
    window.addEventListener('hashchange', handleGameAnchor);

    // -------------------------------------------------------------------------
    // Morphing des avatars votants sur mobile + clics de vote
    // -------------------------------------------------------------------------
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
    // Mise à jour live du profil dans les cartes (sans reload)
    // -------------------------------------------------------------------------
    window.addEventListener('profile:updated', function (ev) {
        var detail = ev && ev.detail ? ev.detail : {};
        var uid = Number(detail.user_id || 0);
        if (!uid) {
            return;
        }

        if (detail.pseudo) {
            document.querySelectorAll('.voter-chip[data-voter-id="' + uid + '"] .voter-name').forEach(function (el) {
                el.textContent = detail.pseudo;
            });
            document.querySelectorAll('.voter-ring[data-voter-id="' + uid + '"]').forEach(function (ring) {
                var oldTip = ring.getAttribute('data-tooltip') || '';
                var sepIdx = oldTip.indexOf(' — ');
                if (sepIdx !== -1) {
                    var newTip = detail.pseudo + oldTip.slice(sepIdx);
                    ring.setAttribute('data-tooltip', newTip);
                    ring.setAttribute('aria-label', newTip);
                }
            });
        }

        if (Object.prototype.hasOwnProperty.call(detail, 'avatar') || detail.pseudo) {
            var userStub = {
                pseudo: detail.pseudo || '',
                avatar: detail.avatar || null,
                initials: detail.initials || '?',
                color: detail.color || '#4f46e5'
            };
            document.querySelectorAll('.voter-chip[data-voter-id="' + uid + '"]').forEach(function (chip) {
                var oldAv = chip.querySelector('.avatar');
                if (oldAv) {
                    if (!userStub.pseudo) {
                        var nm = chip.querySelector('.voter-name');
                        userStub.pseudo = nm ? nm.textContent : '';
                    }
                    chip.replaceChild(Core.createAvatarNode(userStub, 'avatar-xs'), oldAv);
                }
            });
            document.querySelectorAll('.voter-ring[data-voter-id="' + uid + '"]').forEach(function (ring) {
                var oldAv = ring.querySelector('.avatar');
                if (oldAv) {
                    ring.replaceChild(Core.createAvatarNode(userStub, 'avatar-sm'), oldAv);
                }
            });
        }
    });

    // -------------------------------------------------------------------------
    // Tags sur les jeux (ajout rapide, création, suppression avec confirmation)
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
        btn.setAttribute('data-tooltip', 'Créer ou gérer des tags');
        btn.setAttribute('aria-label', 'Créer ou gérer des tags');
        btn.innerHTML = Core.svgIcon('plus', 14);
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
            lbl.style.setProperty('--tag-dot', t.color || Core.tagRoleColor(t.name));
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
            applyIndexFilters(false, true);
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
        toggleTagDeleteModeBtn.innerHTML = tagDeleteMode
            ? Core.svgIcon('check', 14) + '<span>Terminer la suppression</span>'
            : Core.svgIcon('trash', 14) + '<span>Supprimer des tags</span>';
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
            showToast(err.message || 'Erreur lors de la mise à jour du tag.', 'error');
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
                    chip.style.setProperty('--tag-dot', t.color || Core.tagRoleColor(t.name));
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
            btn.style.setProperty('--tag-dot', t.color || Core.tagRoleColor(t.name));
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
            delBtn.setAttribute('data-tooltip', 'Supprimer ce tag définitivement');
            delBtn.setAttribute('aria-label', 'Supprimer le tag ' + t.name);
            delBtn.innerHTML = Core.svgIcon('trash', 13);
            delBtn.addEventListener('click', function () {
                var usageCount = typeof t.usage_count === 'number'
                    ? t.usage_count
                    : document.querySelectorAll('.js-remove-game-tag[data-tag-id="' + t.id + '"]').length;
                var impactMsg = usageCount > 0
                    ? ('Impact : ce tag sera retiré de ' + usageCount + ' jeu' + (usageCount > 1 ? 'x' : '') + ' pour tout le groupe.')
                    : 'Aucun jeu n\'utilise actuellement ce tag.';

                askConfirm(
                    'Voulez-vous vraiment supprimer définitivement le tag « ' + t.name + ' » ? Cette action est irréversible.',
                    'Oui, supprimer',
                    { title: 'Supprimer un tag global', impact: impactMsg }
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
                        showToast('Tag « ' + t.name + ' » supprimé.', 'info');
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
    var editGameSubmitBtn = document.getElementById('editGameSubmitBtn');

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
                    showToast('Tag « ' + tagLabel + ' » retiré', 'info');
                }).catch(function (err) {
                    showToast(err.message || 'Suppression du tag impossible.', 'error');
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
            syncTagsFromServer(0);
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

            var rawImgUrl = editBtn.dataset.imageUrl || '';
            var isLocalUpload = rawImgUrl.indexOf('uploads/games/') === 0;
            var imgUrlInput = document.getElementById('editGameImageUrl');
            var editBox = document.getElementById('editGameCoverUploader');
            var keepInput = document.getElementById('editGameKeepExisting');
            var removeInput = document.getElementById('editGameRemoveImage');

            if (isLocalUpload) {
                if (imgUrlInput) { imgUrlInput.value = ''; }
                if (editBox) { editBox.dataset.existingLocalSrc = rawImgUrl; }
                if (keepInput) { keepInput.value = '1'; }
                if (removeInput) { removeInput.value = '0'; }
            } else {
                if (imgUrlInput) { imgUrlInput.value = rawImgUrl; }
                if (editBox) { delete editBox.dataset.existingLocalSrc; }
                if (keepInput) { keepInput.value = '0'; }
                if (removeInput) { removeInput.value = '0'; }
            }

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
            syncCoverUploader(editBox);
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
            var votesCount = Number(delBtn.dataset.votesCount || 0);
            var impactTxt = votesCount > 0
                ? ('Impact : ' + votesCount + ' vote' + (votesCount > 1 ? 's' : '') + ' enregistré' + (votesCount > 1 ? 's' : '') + ' sur ce jeu seront définitivement supprimés.')
                : 'Aucun vote enregistré sur ce jeu pour le moment.';

            askConfirm(
                'Voulez-vous vraiment supprimer définitivement « ' + title + ' » ? Cette action est irréversible.',
                'Oui, supprimer',
                { title: 'Supprimer un jeu', impact: impactTxt }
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
                        var remainingRows = document.querySelectorAll('.game-row');
                        flipAnimate(remainingRows, function () {
                            row.remove();
                        }, { duration: 240 });
                    }
                    var remaining = document.querySelectorAll('.game-row').length;
                    Core.updateGamesCountBadges(remaining);
                    updateVoteProgressBar();
                    syncHideVotedControls();
                    showToast('Jeu « ' + title + ' » supprimé.', 'info');
                }).catch(function (err) {
                    showToast(err.message || 'Suppression impossible.', 'error');
                });
            });
        }
    });

    if (editGameForm) {
        editGameForm.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (editGameSubmitBtn) {
                editGameSubmitBtn.disabled = true;
            }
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
                    row.dataset.price = g.price;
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
                            Core.attachImageFallback(img);
                            coverEl.appendChild(img);
                        } else {
                            var ph = document.createElement('div');
                            ph.className = 'game-cover-placeholder';
                            ph.innerHTML = Core.svgIcon('gamepad', 22) + '<span>Aucune image</span>';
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
                showToast('« ' + g.title + ' » mis à jour !', 'success');
            }).catch(function (err) {
                if (editGameFeedback) {
                    editGameFeedback.className = 'modal-feedback is-error';
                    editGameFeedback.textContent = err.message;
                }
            }).finally(function () {
                if (editGameSubmitBtn) {
                    editGameSubmitBtn.disabled = false;
                }
            });
        });
    }

    // -------------------------------------------------------------------------
    // Bouton flottant « Ajouter un jeu » (morphing vers icône + au scroll) & Import Steam
    // -------------------------------------------------------------------------
    var floatingAddWrap = document.getElementById('floatingAddWrap');
    var openAddGameModalBtn = document.getElementById('openAddGameModalBtn');
    var addGameModal = document.getElementById('addGameModal');
    var addGameForm = document.getElementById('addGameForm');
    var addGameSubmitBtn = document.getElementById('addGameSubmitBtn');
    var addGameModalFeedback = document.getElementById('addGameModalFeedback');
    var addGameTitleInput = document.getElementById('addGameTitleInput');
    var addGamePriceInput = document.getElementById('addGamePriceInput');
    var addGameDescInput = document.getElementById('addGameDescInput');
    var addGameStoreUrl = document.getElementById('addGameStoreUrl');
    var addGameImageUrl = document.getElementById('addGameImageUrl');
    var steamLookupInput = document.getElementById('steamLookupInput');
    var steamLookupBtn = document.getElementById('steamLookupBtn');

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

    function syncFloatingAddCompact() {
        if (!openAddGameModalBtn) {
            return;
        }
        var isDesktop = window.innerWidth > 860;
        var compact = isDesktop && window.scrollY >= 72;
        openAddGameModalBtn.classList.toggle('is-compact', compact);
        if (compact) {
            openAddGameModalBtn.setAttribute('data-tooltip', 'Ajouter un nouveau jeu');
        } else {
            openAddGameModalBtn.removeAttribute('data-tooltip');
        }
    }

    if (floatingAddWrap) {
        syncFloatingAddTopbarOffset();
        syncFloatingAddCompact();
        window.addEventListener('resize', function () {
            syncFloatingAddTopbarOffset();
            syncFloatingAddCompact();
        });
        var scrollRaf = 0;
        window.addEventListener('scroll', function () {
            if (scrollRaf) {
                return;
            }
            scrollRaf = window.requestAnimationFrame(function () {
                scrollRaf = 0;
                syncFloatingAddCompact();
            });
        }, { passive: true });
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

    // Import Steam en 1 clic
    function runSteamImport() {
        if (!steamLookupInput || !steamLookupBtn) {
            return;
        }
        var raw = steamLookupInput.value.trim();
        if (!raw) {
            if (addGameModalFeedback) {
                addGameModalFeedback.className = 'modal-feedback is-error';
                addGameModalFeedback.textContent = 'Colle un lien Steam ou un AppID avant d\'importer.';
                addGameModalFeedback.hidden = false;
            }
            steamLookupInput.focus();
            return;
        }

        steamLookupBtn.disabled = true;
        steamLookupBtn.textContent = 'Import…';
        if (addGameModalFeedback) {
            addGameModalFeedback.hidden = true;
            addGameModalFeedback.textContent = '';
        }

        var fd = new FormData();
        fd.append('action', 'steam_lookup');
        fd.append('query', raw);

        postApi(fd).then(function (data) {
            if (!data.ok) {
                throw new Error(data.error || 'Import Steam impossible.');
            }
            if (addGameTitleInput && data.title) { addGameTitleInput.value = data.title; }
            if (addGamePriceInput && data.price !== undefined) { addGamePriceInput.value = data.price; }
            if (addGameDescInput && data.description) { addGameDescInput.value = data.description; }
            if (addGameStoreUrl && data.store_url) { addGameStoreUrl.value = data.store_url; }

            var addFile = document.getElementById('addGameFileInput');
            if (addFile) { addFile.value = ''; }
            if (addGameImageUrl && data.image_url) {
                addGameImageUrl.value = data.image_url;
            }
            syncCoverUploader(document.getElementById('addGameCoverUploader'));

            if (Array.isArray(data.suggested_tag_ids) && addGameTagsList) {
                var suggSet = {};
                data.suggested_tag_ids.forEach(function (id) { suggSet[Number(id)] = true; });
                addGameTagsList.querySelectorAll('input[type="checkbox"]').forEach(function (cb) {
                    if (suggSet[Number(cb.value)]) {
                        cb.checked = true;
                    }
                });
                updateSelectedCount(addGameTagsList, addGameTagsCount);
            }

            if (addGameModalFeedback) {
                addGameModalFeedback.className = 'modal-feedback is-success';
                addGameModalFeedback.textContent = 'Fiche Steam importée ! Vérifie les infos puis ajoute le jeu.';
                addGameModalFeedback.hidden = false;
            }
            showToast('Fiche « ' + data.title + ' » pré-remplie depuis Steam', 'success');
        }).catch(function (err) {
            if (addGameModalFeedback) {
                addGameModalFeedback.className = 'modal-feedback is-error';
                addGameModalFeedback.textContent = err.message || 'Impossible d\'importer depuis Steam.';
                addGameModalFeedback.hidden = false;
            }
        }).finally(function () {
            steamLookupBtn.disabled = false;
            steamLookupBtn.textContent = 'Importer';
        });
    }

    if (steamLookupBtn) {
        steamLookupBtn.addEventListener('click', runSteamImport);
    }
    if (steamLookupInput) {
        steamLookupInput.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter') {
                ev.preventDefault();
                runSteamImport();
            }
        });
    }

    // Soumission AJAX de l'ajout de jeu (conserve les champs en cas d'erreur)
    if (addGameForm) {
        addGameForm.addEventListener('submit', function (ev) {
            ev.preventDefault();
            if (addGameSubmitBtn) {
                addGameSubmitBtn.disabled = true;
            }
            if (addGameModalFeedback) {
                addGameModalFeedback.hidden = true;
                addGameModalFeedback.textContent = '';
            }

            var fd = new FormData(addGameForm);
            fd.set('action', 'add_game');

            postApi(fd).then(function (data) {
                if (!data.ok) {
                    throw new Error(data.error || 'Impossible d\'ajouter ce jeu.');
                }
                if (Array.isArray(data.all_tags)) {
                    allTags = data.all_tags;
                    refreshAddGameTagsList();
                    refreshEditGameTagsList();
                }

                var listEl = document.getElementById('gamesList');
                if (listEl && data.row_html) {
                    var temp = document.createElement('div');
                    temp.innerHTML = data.row_html;
                    var newRow = temp.firstElementChild;
                    if (newRow) {
                        newRow.classList.add('anim-reveal', 'is-visible', 'is-highlighted');
                        listEl.appendChild(newRow);
                        newRow.querySelectorAll('.game-cover-img').forEach(Core.attachImageFallback);
                        newRow.querySelectorAll('img.avatar').forEach(Core.attachAvatarFallback);
                        syncAllVoteIndicators(false);
                        setTimeout(function () {
                            newRow.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'center' });
                        }, 80);
                        setTimeout(function () {
                            newRow.classList.remove('is-highlighted');
                        }, 1800);
                    }
                }

                if (typeof data.games_count === 'number') {
                    Core.updateGamesCountBadges(data.games_count);
                }
                updateVoteProgressBar();
                syncHideVotedControls();

                addGameForm.reset();
                if (steamLookupInput) { steamLookupInput.value = ''; }
                syncCoverUploader(document.getElementById('addGameCoverUploader'));
                updateSelectedCount(addGameTagsList, addGameTagsCount);
                if (addGameModal) {
                    closeDialogSmooth(addGameModal);
                }
                showToast('Jeu « ' + (data.game ? data.game.title : '') + ' » ajouté !', 'success');
            }).catch(function (err) {
                if (addGameModalFeedback) {
                    addGameModalFeedback.className = 'modal-feedback is-error';
                    addGameModalFeedback.textContent = err.message || 'Impossible d\'ajouter ce jeu.';
                    addGameModalFeedback.hidden = false;
                }
            }).finally(function () {
                if (addGameSubmitBtn) {
                    addGameSubmitBtn.disabled = false;
                }
            });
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

    // -------------------------------------------------------------------------
    // Synchro douce AJAX (Pull-to-refresh mobile & retour sur l'onglet)
    // -------------------------------------------------------------------------
    function syncIndexStateFromServer(doneCb) {
        if (!document.getElementById('gamesList')) {
            if (typeof doneCb === 'function') { doneCb(); }
            return;
        }
        var fd = new FormData();
        fd.append('action', 'sync_state');
        fd.append('page', 'index');
        postApi(fd).then(function (data) {
            if (!data.ok || !data.payload) {
                return;
            }
            var p = data.payload;
            var votersMap = p.voters_by_game || {};
            var consensusMap = p.consensus_by_game || {};
            Object.keys(votersMap).forEach(function (gid) {
                if (inFlightVoteByGame[gid]) {
                    return;
                }
                var votersPanel = document.querySelector('[data-voters-panel="' + gid + '"]');
                if (votersPanel) {
                    replaceVotersContentWithFlip(votersPanel, votersMap[gid]);
                }
                var row = document.getElementById('game-' + gid);
                if (row && consensusMap[gid]) {
                    updateConsensusBar(row, consensusMap[gid]);
                }
            });
            if (Array.isArray(p.games)) {
                Core.updateGamesCountBadges(p.games.length);
            }
            if (Array.isArray(p.tags)) {
                allTags = p.tags;
            }
        }).catch(function () {
            // Silencieux en arrière-plan
        }).finally(function () {
            if (typeof doneCb === 'function') {
                doneCb();
            }
        });
    }

    window.addEventListener('app:soft-refresh', function (ev) {
        if (!document.getElementById('gamesList')) {
            return;
        }
        ev.preventDefault();
        syncIndexStateFromServer(function () {
            if (ev.detail && typeof ev.detail.done === 'function') {
                ev.detail.done();
            }
            showToast('Votes synchronisés', 'info', 1800);
        });
    });

    var lastVisibleSync = Date.now();
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible' && document.getElementById('gamesList')) {
            if (Date.now() - lastVisibleSync > 25000) {
                lastVisibleSync = Date.now();
                syncIndexStateFromServer();
            }
        }
    });
})();
