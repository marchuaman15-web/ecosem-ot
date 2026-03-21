// ============================================================
// PATCH V.7 — CIERRE DE OTs + USUARIO VISOR
// ECOSEM HUARAUCACA · LÍNEA BLANCA
// 
// INSTRUCCIONES DE INSTALACIÓN:
// Copia todo este bloque y pégalo ANTES de </body> en tu HTML,
// dentro de una etiqueta <script>...</script>
// ============================================================

const VISOR_PASS = 'VISOR420';
let modoVisor = false;

// ---- LOGIN MEJORADO: detecta Admin vs Visor ----
window.checkAdmin = function() {
  const pass = document.getElementById('adminPass').value;
  if (pass === ADMIN_PASS) {
    modoVisor = false;
    closeAdminLogin();
    document.getElementById('adminPanel').style.display = 'block';
    renderAdmin();
  } else if (pass === VISOR_PASS) {
    modoVisor = true;
    closeAdminLogin();
    document.getElementById('adminPanel').style.display = 'block';
    renderAdmin();
  } else {
    showToast('Contraseña incorrecta', true);
    document.getElementById('adminPass').value = '';
  }
};

// ---- CERRAR OT: PROGRAMADA/REPROGRAMADA/PENDIENTE → EJECUTADA ----
window.cerrarOT = function(codigo) {
  const ot = ots.find(o => o.codigo === codigo);
  if (!ot) return;

  const ahora = new Date();
  const fechaHoy = ahora.toISOString().split('T')[0];
  const horaAhora = ahora.toTimeString().slice(0, 5);

  const updates = { estado: 'EJECUTADA' };
  if (!ot.fechaFinal) updates.fechaFinal = fechaHoy;
  if (!ot.horaFinal)  updates.horaFinal  = horaAhora;

  // Calcular tiempo de parada si hay fecha inicial
  if (ot.fechaInicial && ot.horaInicial) {
    try {
      const ini = new Date(ot.fechaInicial + 'T' + ot.horaInicial);
      const fin = new Date((updates.fechaFinal || ot.fechaFinal) + 'T' + (updates.horaFinal || ot.horaFinal));
      if (fin > ini) {
        const hrs = ((fin - ini) / 3600000).toFixed(2);
        updates.tiempoParada    = hrs;
        updates.tiempoAtencion  = hrs;
      }
    } catch(e) {}
  }

  // Actualizar en memoria local
  Object.assign(ot, updates);

  // Guardar en Firestore si disponible, si no en localStorage
  if (ot._id && typeof OTS_COL !== 'undefined' && OTS_COL) {
    OTS_COL.doc(ot._id).update(updates)
      .then(() => { showToast('✅ OT cerrada correctamente'); renderAdmin(); })
      .catch(() => {
        localStorage.setItem('ots_ecosem', JSON.stringify(ots));
        showToast('✅ OT cerrada (modo offline)');
        renderAdmin();
      });
  } else {
    localStorage.setItem('ots_ecosem', JSON.stringify(ots));
    showToast('✅ OT cerrada');
    renderAdmin();
  }
};

// ---- RENDERADMIN MEJORADO (reemplaza el original) ----
window.renderAdmin = function() {
  // Header del panel según modo
  const panelH1 = document.querySelector('#adminPanel .topbar h1');
  if (panelH1) {
    if (modoVisor) {
      panelH1.textContent = '👁 Visor — Solo lectura';
      panelH1.style.color = 'var(--accent2)';
    } else {
      panelH1.textContent = '🔐 Administrador';
      panelH1.style.color = 'var(--warn)';
    }
  }

  const fEstado = document.getElementById('filtroEstado').value;
  const fTipo   = document.getElementById('filtroTipo').value;
  const fSearch = (document.getElementById('filtroSearch').value || '').toLowerCase();

  let lista = [...ots].reverse();
  if (fEstado) lista = lista.filter(o => o.estado === fEstado);
  if (fTipo)   lista = lista.filter(o => o.tipoOt === fTipo);
  if (fSearch) lista = lista.filter(o =>
    (o.codigo||'').toLowerCase().includes(fSearch) ||
    (o.unidad||'').toLowerCase().includes(fSearch) ||
    (o.mecanico||'').toLowerCase().includes(fSearch)
  );

  // Stats cards
  const cnt = {'EJECUTADA':0,'PROGRAMADA':0,'PENDIENTE':0,'ANULADA':0};
  ots.forEach(o => { if (cnt[o.estado] !== undefined) cnt[o.estado]++; });

  document.getElementById('adminStats').innerHTML =
    `<div class="card" style="padding:10px;text-align:center">
       <div style="font-size:22px;font-weight:700;color:var(--accent2)">${ots.length}</div>
       <div style="font-size:10px;color:var(--muted)">TOTAL OTs</div>
     </div>
     <div class="card" style="padding:10px;text-align:center">
       <div style="font-size:22px;font-weight:700;color:var(--accent3)">${cnt['EJECUTADA']}</div>
       <div style="font-size:10px;color:var(--muted)">EJECUTADAS</div>
     </div>
     <div class="card" style="padding:10px;text-align:center">
       <div style="font-size:22px;font-weight:700;color:var(--warn)">${cnt['PENDIENTE']}</div>
       <div style="font-size:10px;color:var(--muted)">PENDIENTES</div>
     </div>
     <div class="card" style="padding:10px;text-align:center">
       <div style="font-size:22px;font-weight:700;color:var(--accent)">${cnt['PROGRAMADA']}</div>
       <div style="font-size:10px;color:var(--muted)">PROGRAMADAS</div>
     </div>`;

  const adminList = document.getElementById('adminList');
  if (!lista.length) {
    adminList.innerHTML = '<div class="empty"><div class="empty-icon">📋</div><p>No hay OTs con estos filtros.</p></div>';
    // Ocultar botones destructivos en visor
    _adminFooterVisibility();
    return;
  }

  const TIPO_LABELS = {'MP':'PREVENTIVO','MCP':'CORRECTIVO PROG.','MCE':'CORRECTIVO EMERG.','MPd':'PREDICTIVO'};
  const statusCls   = s => ({'EJECUTADA':'s-eje','PROGRAMADA':'s-pro','PENDIENTE':'s-pen','ANULADA':'s-anu','REPROGRAMADA':'s-rep'}[s]||'s-pen');

  adminList.innerHTML = lista.map(o => {
    const abierta = ['PROGRAMADA','REPROGRAMADA','PENDIENTE'].includes(o.estado);

    // Botón cerrar: solo admin y solo si está abierta
    const btnCerrar = (!modoVisor && abierta)
      ? `<button class="ot-btn" onclick="cerrarOT('${o.codigo}')"
           style="background:var(--accent3);color:#000;font-weight:700;border-color:var(--accent3)">
           ✓ Cerrar
         </button>`
      : '';

    // Botón imprimir: siempre disponible
    const btnImprimir = `<button class="ot-btn ot-btn-blue" onclick="imprimirOT('${o.codigo}')">🖨</button>`;

    // Botón ver
    const btnVer = `<button class="ot-btn ot-btn-blue" onclick="viewOT('${o.codigo}')">👁 Ver</button>`;

    // Botón eliminar: solo admin
    const btnEliminar = !modoVisor
      ? `<button class="ot-btn" onclick="deleteOT('${o.codigo}')"
           style="color:var(--red);border-color:var(--red)">🗑</button>`
      : '';

    return `<div class="ot-card">
      <div class="ot-header">
        <span class="ot-code">${o.codigo}</span>
        <span class="status-badge ${statusCls(o.estado)}">${o.estado}</span>
      </div>
      <div class="ot-meta">${o.unidad||'—'} · ${o.placa||'—'} · <strong>${TIPO_LABELS[o.tipoOt]||o.tipoOt||'—'}</strong></div>
      <div class="ot-meta">👤 ${o.mecanico||'—'}</div>
      <div class="ot-meta">📅 ${o.fechaInicial||o.fechaCreacion||'—'}
        ${o.tiempoParada ? ` · ⏱ <strong style="color:var(--accent3)">${o.tiempoParada} hrs</strong>` : ''}
      </div>
      ${o.averia ? `<div class="ot-desc" style="font-size:11px;margin-top:4px;color:var(--muted)">${o.averia}</div>` : ''}
      <div class="ot-btns">
        ${btnVer}
        ${btnCerrar}
        ${btnImprimir}
        ${btnEliminar}
      </div>
    </div>`;
  }).join('');

  _adminFooterVisibility();
};

// Oculta botones destructivos del footer en modo visor
function _adminFooterVisibility() {
  const footer = document.querySelector('#adminPanel > div > div:last-of-type');
  if (!footer) return;
  footer.querySelectorAll('button').forEach(btn => {
    if (btn.textContent.includes('🗑')) {
      btn.style.display = modoVisor ? 'none' : '';
    }
  });
}

// ---- CERRAR PANEL: resetear modo visor ----
window.closeAdmin = function() {
  modoVisor = false;
  document.getElementById('adminPanel').style.display = 'none';
};

console.log('%c[ECOSEM V.7] Patch Cierre+Visor cargado ✓', 'color:#56d364;font-weight:bold');
