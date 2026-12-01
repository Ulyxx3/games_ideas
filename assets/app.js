(function () {
    'use strict';

    var csrfMeta = document.querySelector('meta[name="csrf-token"]');
    var csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';

    // -------------------------------------------------------------------------
    // Thème Clair / Sombre
    // -------------------------------------------------------------------------
    var themeBtn = document.getElementById('themeToggle');

    function syncThemeButton() {
        if (!themeBtn) {
            return;
        }
        var current = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
        var icon = themeBtn.querySelector('.theme-icon');
        var label = themeBtn.querySelector('.theme-label');
        if (icon) {
            icon.textContent = current === 'dark' ? '☀️' : '🌙';
        }
        if (label) {
            label.textContent = current === 'dark' ? 'Clair' : 'Sombre';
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
    // Helper API JSON
    // -------------------------------------------------------------------------
    function postApi(formData) {
        formData.append('csrf_token', csrfToken);
        return fetch('api.php', {
            method: 'POST',
            body: formData,
            credentials: 'same-origin'
        }).then(function (res) {
            return res.json();
        });
    }

    // -------------------------------------------------------------------------
    // Votes en direct (Intéressé / Pas intéressé / J'ai le jeu / Famille Steam)
    // -------------------------------------------------------------------------
    function updateVoteUI(controlsEl, interested, owned) {
        controlsEl.dataset.interested = interested === null ? '' : String(interested);
        controlsEl.dataset.owned = String(owned);

        var btnYes = controlsEl.querySelector('[data-vote-interest="1"]');
        var btnNo = controlsEl.querySelector('[data-vote-interest="0"]');
        var btnOwned = controlsEl.querySelector('[data-vote-owned="1"]');
        var btnFamily = controlsEl.querySelector('[data-vote-owned="2"]');

        if (btnYes) {
            var yesActive = interested === 1;
            btnYes.classList.toggle('is-active', yesActive);
            btnYes.setAttribute('aria-pressed', yesActive ? 'true' : 'false');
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

    function sendVote(controlsEl, nextInterested, nextOwned) {
        var gameId = controlsEl.dataset.gameId;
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
            updateVoteUI(controlsEl, data.interested, data.owned);

            var votersPanel = document.querySelector('[data-voters-panel="' + gameId + '"] .voters-content');
            if (votersPanel) {
                votersPanel.innerHTML = data.voters_html;
                votersPanel.querySelectorAll('img.avatar').forEach(attachAvatarFallback);
            }
            if (statusEl) {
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
        });
    }

    document.addEventListener('click', function (ev) {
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
    // Fermeture des modales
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

    // -------------------------------------------------------------------------
    // Modal : Modifier / supprimer ma photo de profil
    // -------------------------------------------------------------------------
    var avatarModal = document.getElementById('avatarModal');
    var openAvatarModal = document.getElementById('openAvatarModal');
    var avatarForm = document.getElementById('avatarForm');
    var modalAvatarInput = document.getElementById('modalAvatarInput');
    var modalAvatarPreview = document.getElementById('modalAvatarPreview');
    var avatarFeedback = document.getElementById('avatarFeedback');
    var removeAvatarBtn = document.getElementById('removeAvatarBtn');

    if (openAvatarModal && avatarModal) {
        openAvatarModal.addEventListener('click', function () {
            if (avatarFeedback) {
                avatarFeedback.textContent = '';
                avatarFeedback.className = 'modal-feedback';
            }
            if (modalAvatarInput) {
                modalAvatarInput.value = '';
            }
            avatarModal.showModal();
        });
    }

    if (modalAvatarInput && modalAvatarPreview) {
        modalAvatarInput.addEventListener('change', function () {
            var file = modalAvatarInput.files && modalAvatarInput.files[0];
            if (!file) {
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
        var topAvatar = document.getElementById('currentUserAvatar');
        if (topAvatar && data.avatar_html) {
            topAvatar.innerHTML = data.avatar_html;
        }
        if (avatarFeedback) {
            avatarFeedback.className = 'modal-feedback is-success';
            avatarFeedback.textContent = 'Photo mise à jour !';
        }
        setTimeout(function () {
            window.location.reload();
        }, 350);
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
    }

    // -------------------------------------------------------------------------
    // Modal : Modifier ou supprimer un jeu
    // -------------------------------------------------------------------------
    var editGameModal = document.getElementById('editGameModal');
    var editGameForm = document.getElementById('editGameForm');
    var editGameFeedback = document.getElementById('editGameFeedback');

    document.addEventListener('click', function (ev) {
        var editBtn = ev.target.closest('.js-edit-game');
        if (editBtn && editGameModal) {
            document.getElementById('editGameId').value = editBtn.dataset.gameId || '';
            document.getElementById('editGameTitle').value = editBtn.dataset.title || '';
            document.getElementById('editGamePrice').value = editBtn.dataset.price || '0.00';
            document.getElementById('editGameDesc').value = editBtn.dataset.description || '';
            document.getElementById('editGameImageUrl').value = editBtn.dataset.imageUrl || '';
            var storeUrlField = document.getElementById('editGameStoreUrl');
            if (storeUrlField) {
                storeUrlField.value = editBtn.dataset.storeUrl || '';
            }
            var fileField = document.getElementById('editGameFile');
            if (fileField) {
                fileField.value = '';
            }
            if (editGameFeedback) {
                editGameFeedback.textContent = '';
                editGameFeedback.className = 'modal-feedback';
            }
            editGameModal.showModal();
            return;
        }

        var delBtn = ev.target.closest('.js-delete-game');
        if (delBtn) {
            var gid = delBtn.dataset.gameId;
            var title = delBtn.dataset.title || 'ce jeu';
            if (!window.confirm('Supprimer « ' + title + ' » et tous ses votes ?')) {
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
            }).catch(function (err) {
                window.alert(err.message);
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
