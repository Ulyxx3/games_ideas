(function () {
    'use strict';

    var ruleTypeEl = document.getElementById('ruleType');
    var ruleUserEl = document.getElementById('ruleUserId');
    var ruleGameEl = document.getElementById('ruleGameId');
    var patternWrap = document.getElementById('ruleTitlePatternWrap');
    var patternInput = document.getElementById('ruleTitlePattern');
    var bonusWrap = document.getElementById('ruleBonusWrap');
    var bonusInput = document.getElementById('ruleBonusValue');
    var multWrap = document.getElementById('ruleMultiplierWrap');
    var multInput = document.getElementById('ruleMultiplierValue');
    var forceWrap = document.getElementById('ruleForceInterestWrap');
    var rulesListEl = document.getElementById('adminRulesList');
    var rulesCountEl = document.getElementById('rulesCountBadge');
    var rulesEmptyEl = document.getElementById('rulesEmptyMsg');

    function syncRuleFormFields() {
        if (!ruleTypeEl) {
            return;
        }
        var type = ruleTypeEl.value;

        var needsSpecificPlayer = type === 'hide_and_exclude' || type === 'force_interest';
        if (ruleUserEl) {
            var allOpt = ruleUserEl.querySelector('option[value=""]');
            if (allOpt) {
                allOpt.disabled = needsSpecificPlayer;
            }
            if (needsSpecificPlayer && ruleUserEl.value === '') {
                var firstPlayerOpt = ruleUserEl.querySelector('option:not([value=""])');
                if (firstPlayerOpt) {
                    ruleUserEl.value = firstPlayerOpt.value;
                }
            }
        }

        if (bonusWrap && bonusInput) {
            var isBonus = type === 'wheel_bonus';
            bonusWrap.hidden = !isBonus;
            bonusInput.required = isBonus;
        }

        if (multWrap && multInput) {
            var isMult = type === 'wheel_multiplier';
            multWrap.hidden = !isMult;
            multInput.required = isMult;
        }

        if (forceWrap) {
            forceWrap.hidden = type !== 'force_interest';
        }

        if (patternWrap && patternInput && ruleGameEl) {
            var isPattern = ruleGameEl.value === '__pattern__' || ruleGameEl.value === '';
            patternWrap.hidden = !isPattern;
            patternInput.required = isPattern;
        }

        if (typeof window.syncDiscordSelects === 'function') {
            window.syncDiscordSelects();
        }
    }

    if (ruleTypeEl) {
        ruleTypeEl.addEventListener('change', syncRuleFormFields);
    }
    if (ruleGameEl) {
        ruleGameEl.addEventListener('change', syncRuleFormFields);
    }
    syncRuleFormFields();

    function syncRulesCount() {
        var remaining = document.querySelectorAll('.admin-rule-card').length;
        if (rulesCountEl) {
            rulesCountEl.textContent = String(remaining);
        }
        if (rulesEmptyEl) {
            rulesEmptyEl.hidden = remaining > 0;
        }
        if (rulesListEl) {
            rulesListEl.hidden = remaining === 0;
        }
    }

    document.addEventListener('change', function (ev) {
        var toggleCb = ev.target.closest('.js-toggle-rule');
        if (!toggleCb || !window.AppCore) {
            return;
        }
        var ruleId = Number(toggleCb.dataset.ruleId || 0);
        if (ruleId <= 0) {
            return;
        }
        var nextEnabled = !!toggleCb.checked;
        var card = toggleCb.closest('.admin-rule-card');
        var labelEl = toggleCb.closest('.discord-switch')
            ? toggleCb.closest('.discord-switch').querySelector('.discord-switch-label')
            : null;

        var fd = new FormData();
        fd.append('action', 'admin_toggle_rule');
        fd.append('rule_id', String(ruleId));
        fd.append('enabled', nextEnabled ? '1' : '0');

        window.AppCore.postApi(fd).then(function (data) {
            if (!data.ok) {
                throw new Error(data.error || 'Impossible de modifier cette règle.');
            }
            if (card) {
                card.classList.toggle('is-disabled', !data.enabled);
            }
            if (labelEl) {
                labelEl.textContent = data.enabled ? 'Active' : 'Inactive';
            }
            window.AppCore.showToast(data.enabled ? 'Règle activée' : 'Règle suspendue', 'info', 2000);
        }).catch(function (err) {
            toggleCb.checked = !nextEnabled;
            window.AppCore.showToast(err.message || 'Erreur réseau.', 'error');
        });
    });

    document.addEventListener('click', function (ev) {
        var delBtn = ev.target.closest('.js-delete-rule');
        if (!delBtn || !window.AppCore) {
            return;
        }
        var ruleId = Number(delBtn.dataset.ruleId || 0);
        var label = delBtn.dataset.ruleLabel || 'cette règle';
        if (ruleId <= 0) {
            return;
        }

        window.AppCore.askConfirm(
            'Voulez-vous vraiment supprimer définitivement la règle « ' + label + ' » ?',
            'Oui, supprimer',
            { title: 'Supprimer une règle' }
        ).then(function (confirmed) {
            if (!confirmed) {
                return;
            }
            var fd = new FormData();
            fd.append('action', 'admin_delete_rule');
            fd.append('rule_id', String(ruleId));

            window.AppCore.postApi(fd).then(function (data) {
                if (!data.ok) {
                    throw new Error(data.error || 'Impossible de supprimer cette règle.');
                }
                var card = delBtn.closest('.admin-rule-card');
                if (card) {
                    var cards = document.querySelectorAll('.admin-rule-card');
                    window.AppCore.flipAnimate(cards, function () {
                        card.remove();
                    }, { duration: 220 });
                }
                syncRulesCount();
                window.AppCore.showToast('Règle supprimée.', 'info', 2200);
            }).catch(function (err) {
                window.AppCore.showToast(err.message || 'Erreur réseau.', 'error');
            });
        });
    });
})();
