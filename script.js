const GRID_SIZE = 20; 
let isEditMode = false;
let internalEditActive = false;
let datiBancali = [];
let selectedId = null; 
let currentOpenId = null;

// Avvio
caricaDati();

// Gestione Ridimensionamento
let resizeTimeout;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimeout);
    resizeTimeout = setTimeout(ricalcolaPosizioni, 300);
});

function ricalcolaPosizioni() {
    const magazzino = document.getElementById('magazzino');
    const maxW = magazzino.offsetWidth;
    const maxH = magazzino.offsetHeight;

    document.querySelectorAll('.bancale').forEach(el => el.classList.add('animate-move'));

    const copiaOrdinata = [...datiBancali].sort((a,b) => (a.origY - b.origY) || (a.origX - b.origX));
    let piazzati = [];

    copiaOrdinata.forEach(b => {
        let testX = b.origX;
        let testY = b.origY;
        let deveSpostarsi = false;

        if (testX + b.w > maxW || testY + b.h > maxH) deveSpostarsi = true;

        if (!deveSpostarsi) {
            for (let p of piazzati) {
                    if (testX < p.x + p.w && testX + b.w > p.x && testY < p.y + p.h && testY + b.h > p.y) {
                        deveSpostarsi = true; break;
                    }
            }
        }

        if (deveSpostarsi) {
            const nuovoPosto = trovaPrimoSpazioLibero(b.w, b.h, maxW, maxH, b.id, piazzati);
            if (nuovoPosto) {
                b.x = nuovoPosto.x; b.y = nuovoPosto.y;
            } else {
                b.x = Math.max(0, Math.min(b.origX, maxW - b.w));
                b.y = Math.max(0, Math.min(b.origY, maxH - b.h));
            }
        } else {
            b.x = b.origX; b.y = b.origY;
        }
        piazzati.push(b);
    });

    renderMappa();
    setTimeout(() => {
        document.querySelectorAll('.bancale').forEach(el => el.classList.remove('animate-move'));
    }, 600);
}

function trovaPrimoSpazioLibero(w, h, containerW, containerH, myId, giaPiazzati) {
    for (let y = 0; y <= containerH - h; y += GRID_SIZE) {
        for (let x = 0; x <= containerW - w; x += GRID_SIZE) {
            let collisione = false;
            for (let other of giaPiazzati) {
                if (other.id !== myId) {
                    if (x < other.x + other.w && x + w > other.x && y < other.y + other.h && y + h > other.y) {
                        collisione = true; break; 
                    }
                }
            }
            if (!collisione) return { x: x, y: y };
        }
    }
    return null;
}

// Funzioni Base
function caricaDati() {
    const mem = localStorage.getItem('magazzino_v12');
    if(mem) {
        datiBancali = JSON.parse(mem);
        datiBancali.forEach(b => {
            if (b.origX === undefined) b.origX = b.x;
            if (b.origY === undefined) b.origY = b.y;
        });
    } else {
        datiBancali = [{ id: Date.now(), name: 'A1', x: 60, y: 60, origX: 60, origY: 60, w: 80, h: 120, bg: '#eeeeee', color: '#000000', sezioni: [{pos:'1', val:''}] }];
    }
    setTimeout(ricalcolaPosizioni, 100);
}

function salvaDati() { localStorage.setItem('magazzino_v12', JSON.stringify(datiBancali)); }

function toggleMode() {
    if (isEditMode) {
        if (checkCollisions()) {
            alert("⚠️ Bancali sovrapposti!");
            return;
        }
        selectedId = null;
        document.getElementById('tools-panel').style.display = 'none';
        salvaDati();
    }
    isEditMode = !isEditMode;
    aggiornaUI();
    renderMappa();
}

function aggiornaUI() {
    const btn = document.getElementById('btn-mode');
    const btnAdd = document.getElementById('btn-add');
    if(isEditMode) {
        btn.innerText = "SALVA MODIFICHE"; btn.className = "btn-main btn-mode-save";
        btnAdd.style.display = 'block'; document.body.style.backgroundColor = '#cfd8dc'; 
    } else {
        btn.innerText = "MODIFICA"; btn.className = "btn-main btn-mode-base";
        btnAdd.style.display = 'none'; document.body.style.backgroundColor = '#e0e0e0';
    }
}

function renderMappa() {
    const area = document.getElementById('magazzino');
    area.innerHTML = ''; 

    datiBancali.forEach(b => {
        const el = document.createElement('div');
        el.className = 'bancale';
        el.style.left = b.x + 'px'; el.style.top = b.y + 'px';
        el.style.width = b.w + 'px'; el.style.height = b.h + 'px';
        el.style.backgroundColor = b.bg || '#eeeeee'; el.style.color = b.color || '#000000';
        
        if(!isEditMode) {
            const total = b.sezioni.length;
            const filled = b.sezioni.filter(s => s.val.trim() !== '').length;
            if (filled === 0) el.style.borderColor = '#555';
            else if (filled < total) el.style.borderColor = '#FF9800';
            else if (total > 0 && filled === total) el.style.borderColor = '#2E7D32';
        }

        if (b.error) el.classList.add('error');
        if (isEditMode) el.classList.add('editable');
        if (isEditMode && b.id === selectedId) el.classList.add('selected');

        const count = b.sezioni.filter(s => s.val.trim() !== '').length;
        el.innerHTML = `<div class="b-header">${b.name || 'ID:'+b.id}</div><div class="b-info">${count} Oggetti</div>`;

        if (isEditMode) gestisciInputEdit(el, b);
        else el.onclick = (e) => { e.stopPropagation(); apriModaleLista(b.id); };
        area.appendChild(el);
    });
}

function snapToGrid(val) { return Math.round(val / GRID_SIZE) * GRID_SIZE; }

function gestisciInputEdit(el, b) {
    let startX, startY, initX, initY, moved = false;
    const start = (e) => {
        if (e.target.closest('#tools-panel')) return;
        moved = false; const t = e.touches ? e.touches[0] : e;
        startX = t.clientX; startY = t.clientY; initX = b.x; initY = b.y;
        document.addEventListener('mousemove', move); document.addEventListener('mouseup', end);
        document.addEventListener('touchmove', move, {passive: false}); document.addEventListener('touchend', end);
    };
    const move = (e) => {
        moved = true; const t = e.touches ? e.touches[0] : e;
        const dx = t.clientX - startX; const dy = t.clientY - startY;
        let newX = snapToGrid(initX + dx); let newY = snapToGrid(initY + dy);
        const maxW = document.getElementById('magazzino').offsetWidth - b.w;
        const maxH = document.getElementById('magazzino').offsetHeight - b.h;
        if(newX < 0) newX = 0; if(newX > maxW) newX = maxW;
        if(newY < 0) newY = 0; if(newY > maxH) newY = maxH;
        b.x = newX; b.y = newY;
        el.style.left = newX + 'px'; el.style.top = newY + 'px';
        e.preventDefault();
    };
    const end = () => {
        document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', end);
        document.removeEventListener('touchmove', move); document.removeEventListener('touchend', end);
        if (!moved) selezionaBancale(b);
        else { b.origX = b.x; b.origY = b.y; renderMappa(); }
    };
    el.addEventListener('mousedown', start); el.addEventListener('touchstart', start, {passive: false});
}

function selezionaBancale(b) {
    selectedId = b.id;
    document.getElementById('tools-panel').style.display = 'flex'; 
    document.getElementById('inp-name').value = b.name || '';
    document.getElementById('inp-w').value = b.w;
    document.getElementById('inp-h').value = b.h;
    document.getElementById('inp-bg').value = b.bg || '#eeeeee';
    document.getElementById('inp-color').value = b.color || '#000000';
    renderMappa();
}

function deselezionaTutto(e) {
    if (e.target.id === 'magazzino') {
        selectedId = null; document.getElementById('tools-panel').style.display = 'none'; renderMappa();
    }
}

function updateBancaleProps() {
    if (!selectedId) return;
    const b = datiBancali.find(x => x.id === selectedId);
    b.name = document.getElementById('inp-name').value;
    b.w = parseInt(document.getElementById('inp-w').value);
    b.h = parseInt(document.getElementById('inp-h').value);
    b.bg = document.getElementById('inp-bg').value;
    b.color = document.getElementById('inp-color').value;
    renderMappa();
}

function aggiungiBancale() {
    const nuovo = { id: Date.now(), name: 'Nuovo', x: 40, y: 40, origX: 40, origY: 40, w: 80, h: 120, bg: '#eeeeee', color: '#000000', sezioni: [{pos:'1', val:''}, {pos:'2', val:''}] };
    const mag = document.getElementById('magazzino');
    const pos = trovaPrimoSpazioLibero(80, 120, mag.offsetWidth, mag.offsetHeight, nuovo.id, datiBancali);
    if(pos) { nuovo.x = pos.x; nuovo.y = pos.y; nuovo.origX = pos.x; nuovo.origY = pos.y; }
    datiBancali.push(nuovo); selezionaBancale(nuovo);
}

function richiediEliminazione() {
    if(!selectedId) return;
    const b = datiBancali.find(x => x.id === selectedId);
    document.getElementById('confirm-msg').innerText = `Eliminare "${b.name || 'bancale'}"?`;
    document.getElementById('overlay').style.display = 'block';
    document.getElementById('modal-confirm').style.display = 'block';
}

function chiudiConferma() {
    document.getElementById('modal-confirm').style.display = 'none';
    if(document.getElementById('modal-list').style.display === 'none') document.getElementById('overlay').style.display = 'none';
}

function confermaEliminazione() {
    if(selectedId) {
        datiBancali = datiBancali.filter(x => x.id !== selectedId);
        selectedId = null; document.getElementById('tools-panel').style.display = 'none';
        salvaDati(); renderMappa();
    }
    chiudiConferma();
}

function apriModaleLista(id) {
    currentOpenId = id; internalEditActive = false;
    renderModaleContenuto();
    document.getElementById('overlay').style.display = 'block';
    document.getElementById('modal-list').style.display = 'flex';
}

function chiudiModaleLista() {
    document.getElementById('modal-list').style.display = 'none';
    document.getElementById('overlay').style.display = 'none'; internalEditActive = false;
}

function renderModaleContenuto() {
    const b = datiBancali.find(x => x.id === currentOpenId);
    if(!b) return;
    document.getElementById('modal-title').innerText = b.name || ('ID: ' + b.id);
    const body = document.getElementById('modal-body'); const footer = document.getElementById('modal-footer');
    body.innerHTML = ''; footer.innerHTML = '';
    if (b.sezioni.length === 0 && !internalEditActive) body.innerHTML = '<p style="text-align:center; color:#999; margin-top:50px">Vuoto.</p>';
    b.sezioni.forEach((s, idx) => {
        const riga = document.createElement('div'); riga.className = 'riga-item';
        if (internalEditActive) {
            riga.innerHTML = `<div style="display:flex; flex-direction:column; gap:2px;"><button class="btn-icon" onclick="spostaRiga(${idx}, -1)">▲</button><button class="btn-icon" onclick="spostaRiga(${idx}, 1)">▼</button></div><input class="inp-pos" value="${s.pos}" id="pos-${idx}"><input class="inp-obj" value="${s.val}" id="val-${idx}"><button class="btn-icon btn-icon-del" onclick="rimuoviRiga(${idx})">✖</button>`;
        } else {
            riga.innerHTML = `<span class="pos-badge">${s.pos}</span><span class="read-only-text">${s.val || '-'}</span>`;
        }
        body.appendChild(riga);
    });
    if (internalEditActive) {
        const btnAdd = document.createElement('button'); btnAdd.innerText = "+ Aggiungi Riga";
        btnAdd.style.width="100%"; btnAdd.style.padding="10px"; btnAdd.style.cursor="pointer"; btnAdd.onclick = aggiungiRiga;
        body.appendChild(btnAdd);
        footer.innerHTML = `<button class="btn-action btn-close" onclick="annullaModificheInterne()">Annulla</button><button class="btn-action btn-save-list" onclick="salvaModificheInterne()">Salva</button>`;
    } else {
        footer.innerHTML = `<button class="btn-action btn-close" onclick="chiudiModaleLista()">Chiudi</button><button class="btn-action btn-edit-list" onclick="attivaModificaInterna()">🖊 Modifica Lista</button>`;
    }
}

function attivaModificaInterna() { internalEditActive = true; renderModaleContenuto(); }
function annullaModificheInterne() { internalEditActive = false; renderModaleContenuto(); }
function syncInputToData() {
    const b = datiBancali.find(x => x.id === currentOpenId);
    b.sezioni.forEach((s, i) => {
        const p = document.getElementById(`pos-${i}`); const v = document.getElementById(`val-${i}`);
        if(p) s.pos = p.value; if(v) s.val = v.value;
    });
}
function salvaModificheInterne() { syncInputToData(); salvaDati(); internalEditActive = false; renderMappa(); renderModaleContenuto(); }
function aggiungiRiga() { syncInputToData(); const b = datiBancali.find(x => x.id === currentOpenId); b.sezioni.push({ pos: (b.sezioni.length + 1).toString(), val: '' }); renderModaleContenuto(); }
function rimuoviRiga(idx) { syncInputToData(); const b = datiBancali.find(x => x.id === currentOpenId); b.sezioni.splice(idx, 1); renderModaleContenuto(); }
function spostaRiga(idx, dir) { syncInputToData(); const b = datiBancali.find(x => x.id === currentOpenId); const newIdx = idx + dir; if(newIdx >= 0 && newIdx < b.sezioni.length) { const temp = b.sezioni[idx]; b.sezioni[idx] = b.sezioni[newIdx]; b.sezioni[newIdx] = temp; renderModaleContenuto(); }}

function checkCollisions() {
    let collision = false; datiBancali.forEach(b => b.error = false);
    for(let i=0; i<datiBancali.length; i++) {
        for(let j=i+1; j<datiBancali.length; j++) {
            const b1 = datiBancali[i]; const b2 = datiBancali[j];
            if (b1.x < b2.x + b2.w && b1.x + b1.w > b2.x && b1.y < b2.y + b2.h && b1.y + b1.h > b2.y) {
                b1.error = true; b2.error = true; collision = true;
            }
        }
    }
    if(collision) renderMappa(); return collision;
}

/*
Copyright (C) 2026 Andrea Cristofaro

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License v3.
*/
