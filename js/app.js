    const STORAGE_FUENTES = "monitor_v4_pwa_fuentes_v1";
    const STORAGE_READ = "monitor_v4_pwa_read_ids_v1";
    const STORAGE_THEME = "monitor_v4_pwa_theme_v1";

    let configData = { taxonomias: [], sitios: [] };
    let baseSitios = [];
    let noticiasData = { notas: [], contenidos_vinculados: [], versiones_disponibles: [], archivos_detectados: [] };
    let readIds = new Set(JSON.parse(localStorage.getItem(STORAGE_READ) || "[]"));
    let activeTagFilter = "";
    let onlyUnread = false;
    let crudCategoryFilter = "";
    let deferredInstallPrompt = null;
    const copyRegistry = {};

    // Registro Service Worker PWA
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
      });
    }

    // Instalación PWA
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const btn = document.getElementById("btn-install-pwa");
      btn.style.display = "inline-flex";
    });

    document.getElementById("btn-install-pwa").addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      document.getElementById("btn-install-pwa").style.display = "none";
    });

    // Estado Online / Offline
    function updateNetworkBadge() {
      const badge = document.getElementById("net-badge");
      if (navigator.onLine) {
        badge.textContent = "● En línea";
        badge.className = "status-pill online";
      } else {
        badge.textContent = "● Modo Offline (Caché PWA)";
        badge.className = "status-pill offline";
      }
    }
    window.addEventListener("online", updateNetworkBadge);
    window.addEventListener("offline", updateNetworkBadge);

    // Tema Claro / Oscuro
    function applyTheme(theme) {
      document.body.setAttribute("data-theme", theme);
      localStorage.setItem(STORAGE_THEME, theme);
    }
    const savedTheme = localStorage.getItem(STORAGE_THEME) || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    applyTheme(savedTheme);
    document.getElementById("btn-theme").addEventListener("click", () => {
      const next = document.body.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });

    function escaparHtml(str) {
      return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    function showToast(msg) {
      const t = document.getElementById("toast");
      t.textContent = msg;
      t.classList.add("show");
      setTimeout(() => t.classList.remove("show"), 2300);
    }

    function registerCopy(key, text) {
      copyRegistry[key] = text;
      return key;
    }

    async function copiarTexto(key, label = "Copiado al portapapeles") {
      const text = copyRegistry[key] || key;
      try {
        await navigator.clipboard.writeText(text);
        showToast(label);
      } catch (e) {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast(label);
      }
    }

    function markAsRead(id) {
      if (!id || readIds.has(id)) return;
      readIds.add(id);
      localStorage.setItem(STORAGE_READ, JSON.stringify([...readIds]));
      updateKpis();
    }

    document.getElementById("btn-mark-all-read").addEventListener("click", () => {
      (noticiasData.notas || []).forEach(n => readIds.add(n.id));
      localStorage.setItem(STORAGE_READ, JSON.stringify([...readIds]));
      updateKpis();
      renderNotas();
      showToast("Todas las notas marcadas como leídas");
    });

    document.getElementById("toggle-unread").addEventListener("click", (e) => {
      onlyUnread = !onlyUnread;
      e.target.classList.toggle("selected", onlyUnread);
      renderNotas();
    });

    function switchTab(tabName) {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tabName));
      document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + tabName));
    }
    document.querySelectorAll(".tab-btn").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

    // Modal control
    function openModal(title, htmlContent) {
      document.getElementById("modal-title").textContent = title;
      document.getElementById("modal-body").innerHTML = htmlContent;
      document.getElementById("app-modal").classList.add("open");
      document.body.style.overflow = "hidden";
    }
    function closeModal() {
      document.getElementById("app-modal").classList.remove("open");
      document.body.style.overflow = "";
    }
    document.getElementById("modal-close").addEventListener("click", closeModal);
    document.getElementById("app-modal").addEventListener("click", (e) => {
      if (e.target.id === "app-modal") closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });

    function abrirModalNota(notaId) {
      const n = (noticiasData.notas || []).find(x => x.id === notaId);
      if (!n) return;
      markAsRead(n.id);
      renderNotas();
      const copyKey = registerCopy("modal_nota_" + n.id, `${n.titulo}\nFuente: ${n.fuente} (${n.taxonomia})\n\n${n.copete}\n\n${n.cuerpo}\n\nEnlace: ${n.enlace}`);
      const imgHtml = n.imagen ? `<img src="${escaparHtml(n.imagen)}" alt="Imagen de nota" onerror="this.style.display='none'" />` : "";
      const adjHtml = (n.adjuntos || []).length ? `
        <div class="adjuntos-box">
          <strong>Archivos y datasets vinculados:</strong>
          ${n.adjuntos.map(a => `<div>• <span class="pill pill-ext">${escaparHtml(a.extension)}</span> <a href="${escaparHtml(a.url)}" target="_blank" rel="noopener">${escaparHtml(a.nombre_archivo)}</a> ${a.extracto ? "— " + escaparHtml(a.extracto) : ""}</div>`).join("")}
        </div>` : "";
      openModal(n.fuente, `
        <div class="card-meta" style="margin-bottom:10px;">
          <span class="pill pill-tax">${escaparHtml(n.taxonomia)}</span>
          <span class="pill">${escaparHtml(n.categoria)}</span>
          <span>${escaparHtml((n.fecha_publicacion || "").slice(0, 16).replace("T", " "))}</span>
        </div>
        <h2 style="margin-top:0;">${escaparHtml(n.titulo)}</h2>
        ${imgHtml}
        <p style="font-weight:600;">${escaparHtml(n.copete)}</p>
        <div style="white-space:pre-line;margin-bottom:14px;">${escaparHtml(n.cuerpo)}</div>
        ${adjHtml}
        <div class="actions">
          <a class="btn btn-primary" href="${escaparHtml(n.enlace)}" target="_blank" rel="noopener">Abrir en sitio original ↗</a>
          <button class="btn" onclick="copiarTexto('${copyKey}', 'Nota completa copiada')">Copiar nota completa</button>
        </div>
      `);
    }

    function abrirModalFuente(fuenteIdOrName) {
      const sitio = (configData.sitios || []).find(s => s.id === fuenteIdOrName || s.nombre === fuenteIdOrName);
      const nombreFuente = sitio ? sitio.nombre : fuenteIdOrName;
      const notasCanal = (noticiasData.notas || []).filter(n => (sitio && n.fuente_id === sitio.id) || n.fuente === nombreFuente);

      const linksHeader = sitio ? `
        <div class="actions" style="margin-bottom:12px;">
          <a class="btn btn-primary" href="${escaparHtml(sitio.url_web)}" target="_blank" rel="noopener">Sitio Web ↗</a>
          ${sitio.url_rss ? `<a class="btn" href="${escaparHtml(sitio.url_rss)}" target="_blank" rel="noopener">Feed RSS ↗</a>` : ""}
          <span class="pill">${escaparHtml(sitio.categoria)} · ${escaparHtml(sitio.localidad || "La Rioja")}</span>
        </div>` : "";

      const notasHtml = notasCanal.length ? notasCanal.map(n => {
        const cKey = registerCopy("canal_n_" + n.id, `${n.titulo}\n${n.copete}\n${n.enlace}`);
        return `
          <div class="card" style="box-shadow:none;">
            <div class="card-meta">
              <span class="pill pill-tax">${escaparHtml(n.taxonomia)}</span>
              <span>${escaparHtml((n.fecha_publicacion || "").slice(0, 16).replace("T", " "))}</span>
            </div>
            <h4 style="margin:4px 0;">${escaparHtml(n.titulo)}</h4>
            <p style="font-size:0.82rem;color:var(--muted);margin:0 0 8px 0;">${escaparHtml(n.copete)}</p>
            <div class="actions">
              <button class="btn btn-primary" onclick="abrirModalNota('${escaparHtml(n.id)}')">Leer completa</button>
              <a class="btn" href="${escaparHtml(n.enlace)}" target="_blank" rel="noopener">Original ↗</a>
              <button class="btn" onclick="copiarTexto('${cKey}', 'Nota copiada')">Copiar</button>
            </div>
          </div>`;
      }).join("") : `<div class="card">No hay notas recolectadas aún para este canal en la corrida actual.</div>`;

      openModal(`Canal: ${nombreFuente}`, `${linksHeader}${notasHtml}`);
    }

    function updateKpis() {
      const notas = noticiasData.notas || [];
      const unreadCount = notas.filter(n => !readIds.has(n.id)).length;
      const activos = (configData.sitios || []).filter(s => s.activo).length;
      const adjCount = notas.reduce((acc, n) => acc + (n.adjuntos || []).length, 0);

      document.getElementById("kpi-notas").textContent = notas.length;
      document.getElementById("kpi-no-leidas").textContent = unreadCount;
      document.getElementById("kpi-fuentes").textContent = activos;
      document.getElementById("kpi-adjuntos").textContent = adjCount;

      const upd = (noticiasData.ultima_actualizacion || "Sin sincronizar").slice(0, 16).replace("T", " ");
      document.getElementById("meta-status").textContent = `${activos} fuentes · ${notas.length} notas · Act: ${upd}`;
    }

    function populateSelects() {
      const selTax = document.getElementById("f-taxonomia");
      selTax.innerHTML = '<option value="">Todas las taxonomías (6)</option>';
      (configData.taxonomias || []).forEach(tax => {
        const opt = document.createElement("option");
        opt.value = tax;
        opt.textContent = tax;
        selTax.appendChild(opt);
      });

      const selVer = document.getElementById("f-version");
      selVer.innerHTML = '<option value="">Todas las corridas</option>';
      (noticiasData.versiones_disponibles || []).forEach(v => {
        const opt = document.createElement("option");
        opt.value = v.version;
        opt.textContent = `${v.fecha.slice(0, 16).replace("T", " ")} (${v.notas_totales})`;
        selVer.appendChild(opt);
      });
    }

    function renderNotas() {
      const q = document.getElementById("q-search").value.trim().toLowerCase();
      const cat = document.getElementById("f-categoria").value;
      const tax = document.getElementById("f-taxonomia").value;
      const ver = document.getElementById("f-version").value;
      const fmt = document.getElementById("f-formato").value;

      const chipBar = document.getElementById("active-filter-chips");
      chipBar.innerHTML = "";
      if (tax) chipBar.innerHTML += `<span class="chip selected" onclick="clearFilters()">Tema: ${escaparHtml(tax)} ✕</span>`;
      if (activeTagFilter) chipBar.innerHTML += `<span class="chip selected" onclick="clearFilters()">#${escaparHtml(activeTagFilter)} ✕</span>`;

      const filtradas = (noticiasData.notas || []).filter(n => {
        if (onlyUnread && readIds.has(n.id)) return false;
        if (cat && n.categoria !== cat) return false;
        if (tax && n.taxonomia !== tax) return false;
        if (ver && n.version_corrida !== ver) return false;
        if (activeTagFilter && !(n.etiquetas || []).includes(activeTagFilter)) return false;
        if (fmt === "ADJUNTO" && (n.adjuntos || []).length === 0 && n.tipo_recurso === "HTML") return false;
        if (fmt === "HTML" && ((n.adjuntos || []).length > 0 || n.tipo_recurso !== "HTML")) return false;
        if (q) {
          const blob = [n.titulo, n.copete, n.cuerpo, n.fuente, n.taxonomia, n.tipo_recurso, (n.etiquetas || []).join(" ")].join(" ").toLowerCase();
          if (!blob.includes(q)) return false;
        }
        return true;
      });

      const container = document.getElementById("notas-list");
      if (!filtradas.length) {
        container.innerHTML = '<div class="card">No hay notas que coincidan con los filtros actuales.</div>';
        return;
      }

      container.innerHTML = filtradas.map(n => {
        const isUnread = !readIds.has(n.id);
        const cNotaKey = registerCopy("n_body_" + n.id, `${n.titulo}\nFuente: ${n.fuente}\nTaxonomía: ${n.taxonomia}\n\n${n.copete}\n\n${n.cuerpo}\n\nEnlace: ${n.enlace}`);
        const cLinkKey = registerCopy("n_link_" + n.id, n.enlace);
        const imgHtml = n.imagen ? `<img class="card-thumb" src="${escaparHtml(n.imagen)}" alt="" loading="lazy" onerror="this.style.display='none'" />` : "";
        const adjHtml = (n.adjuntos || []).length ? `
          <div class="adjuntos-box">
            <strong>Adjuntos/Datasets:</strong>
            ${n.adjuntos.map(a => `<div>• <span class="pill pill-ext">${escaparHtml(a.extension)}</span> <a href="${escaparHtml(a.url)}" target="_blank" rel="noopener">${escaparHtml(a.nombre_archivo)}</a></div>`).join("")}
          </div>` : "";
        const tagsHtml = (n.etiquetas || []).map(t => `<span class="tag-mini" onclick="filterByTag('${escaparHtml(t)}')">#${escaparHtml(t)}</span>`).join("");

        return `
          <article class="card ${isUnread ? "unread" : ""}">
            <div class="card-grid">
              ${imgHtml}
              <div class="card-body">
                <div class="card-meta">
                  <button class="source-link" onclick="abrirModalFuente('${escaparHtml(n.fuente_id || n.fuente)}')">${escaparHtml(n.fuente)}</button>
                  <span class="pill pill-tax">${escaparHtml(n.taxonomia)}</span>
                  <span class="pill pill-ext">${escaparHtml(n.tipo_recurso || "HTML")}</span>
                  <span>${escaparHtml((n.fecha_publicacion || "").slice(0, 16).replace("T", " "))}</span>
                </div>
                <h2>${escaparHtml(n.titulo)}</h2>
                <p class="copete">${escaparHtml(n.copete)}</p>
                <p class="cuerpo-preview">${escaparHtml((n.cuerpo || "").slice(0, 320))}${(n.cuerpo || "").length > 320 ? "..." : ""}</p>
                ${adjHtml}
                <div class="tags-row">${tagsHtml}</div>
                <div class="actions">
                  <button class="btn btn-primary" onclick="abrirModalNota('${escaparHtml(n.id)}')">Leer aquí</button>
                  <a class="btn" href="${escaparHtml(n.enlace)}" target="_blank" rel="noopener" onclick="markAsRead('${escaparHtml(n.id)}')">Abrir original ↗</a>
                  <button class="btn" onclick="copiarTexto('${cNotaKey}', 'Contenido copiado')">Copiar contenido</button>
                  <button class="btn" onclick="copiarTexto('${cLinkKey}', 'Enlace copiado')">Copiar enlace</button>
                </div>
              </div>
            </div>
          </article>`;
      }).join("");
    }

    function filterByTax(tax) {
      activeTagFilter = "";
      document.getElementById("f-taxonomia").value = tax;
      switchTab("notas");
      renderNotas();
    }
    function filterByTag(tag) {
      activeTagFilter = tag;
      switchTab("notas");
      renderNotas();
    }
    function clearFilters() {
      activeTagFilter = "";
      document.getElementById("f-taxonomia").value = "";
      renderNotas();
    }

    function renderVinculado() {
      const list = noticiasData.contenidos_vinculados || [];
      const container = document.getElementById("vinculado-list");
      if (!list.length) {
        container.innerHTML = '<div class="card">No hay síntesis vinculadas generadas todavía.</div>';
        return;
      }
      container.innerHTML = list.map(v => {
        const cKey = registerCopy("vinc_" + v.id, `${v.titulo_original}\n\n${v.copete}\n\n${v.cuerpo_original}`);
        const fuentesHtml = (v.fuentes_cruzadas || []).map(f =>
          `<li><a href="${escaparHtml(f.enlace)}" target="_blank" rel="noopener">${escaparHtml(f.titulo)}</a> <small>(${escaparHtml(f.fuente)})</small></li>`
        ).join("");
        return `
          <article class="card">
            <div class="card-meta">
              <span class="pill pill-tax">${escaparHtml(v.taxonomia)}</span>
              <span>${escaparHtml((v.fecha_generacion || "").slice(0, 16).replace("T", " "))}</span>
            </div>
            <h2>${escaparHtml(v.titulo_original)}</h2>
            <p class="copete">${escaparHtml(v.copete)}</p>
            <p class="cuerpo-preview">${escaparHtml(v.cuerpo_original)}</p>
            <div class="adjuntos-box">
              <strong>Fuentes cruzadas:</strong>
              <ul style="margin:6px 0 0 18px;padding:0;">${fuentesHtml}</ul>
            </div>
            <div class="actions">
              <button class="btn btn-primary" onclick="copiarTexto('${cKey}', 'Síntesis original copiada')">Copiar síntesis original</button>
            </div>
          </article>`;
      }).join("");
    }

    function renderTaxonomiasYEtiquetas() {
      const notas = noticiasData.notas || [];
      document.getElementById("tax-chips").innerHTML = (configData.taxonomias || []).map(tax => {
        const count = notas.filter(n => n.taxonomia === tax).length;
        return `<button class="chip" onclick="filterByTax('${escaparHtml(tax)}')">${escaparHtml(tax)} (${count})</button>`;
      }).join("");

      const freq = {};
      notas.forEach(n => (n.etiquetas || []).forEach(t => freq[t] = (freq[t] || 0) + 1));
      const sorted = Object.entries(freq).sort((a, b) => b[1] - a[1]);
      document.getElementById("day-tags-chips").innerHTML = sorted.length
        ? sorted.map(([t, c]) => `<button class="chip" onclick="filterByTag('${escaparHtml(t)}')">#${escaparHtml(t)} (${c})</button>`).join("")
        : '<span style="font-size:0.82rem;color:var(--muted);">Sin etiquetas extraídas aún.</span>';
    }

    // CRUD de Fuentes
    function saveSitiosLocal() {
      localStorage.setItem(STORAGE_FUENTES, JSON.stringify(configData.sitios));
      updateKpis();
    }

    function renderCrudList() {
      const q = document.getElementById("crud-search").value.trim().toLowerCase();
      const filtered = (configData.sitios || []).filter(s => {
        if (crudCategoryFilter && s.categoria !== crudCategoryFilter) return false;
        if (q && !`${s.nombre} ${s.localidad} ${s.url_web} ${s.subtipo}`.toLowerCase().includes(q)) return false;
        return true;
      });

      document.getElementById("crud-list").innerHTML = filtered.map(s => `
        <div class="card">
          <div class="card-meta">
            <span class="pill">${escaparHtml(s.categoria)}</span>
            <span class="pill">${escaparHtml(s.localidad || "La Rioja")}</span>
            <span class="pill ${s.usar_rss ? "pill-tax" : ""}">${s.usar_rss ? "RSS + Crawl" : "Crawl HTML"}</span>
            <span class="pill ${s.activo ? "btn-ok" : "btn-danger"}">${s.activo ? "Activo" : "Pausado"}</span>
          </div>
          <h2 style="margin-bottom:4px;">${escaparHtml(s.nombre)}</h2>
          <div style="font-size:0.78rem;color:var(--muted);word-break:break-all;margin-bottom:9px;">
            Web: <a href="${escaparHtml(s.url_web)}" target="_blank" rel="noopener">${escaparHtml(s.url_web)}</a>
            ${s.url_rss ? `<br/>RSS: <a href="${escaparHtml(s.url_rss)}" target="_blank" rel="noopener">${escaparHtml(s.url_rss)}</a>` : ""}
          </div>
          <div class="actions">
            <button class="btn btn-primary" onclick="abrirModalFuente('${escaparHtml(s.id)}')">Ver notas del canal</button>
            <button class="btn" onclick="toggleSite('${escaparHtml(s.id)}')">${s.activo ? "Pausar" : "Activar"}</button>
            <button class="btn" onclick="editSite('${escaparHtml(s.id)}')">Editar</button>
            <button class="btn btn-danger" onclick="deleteSite('${escaparHtml(s.id)}')">Eliminar</button>
          </div>
        </div>
      `).join("");
    }

    document.querySelectorAll("#crud-cat-pills .chip").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#crud-cat-pills .chip").forEach(b => b.classList.remove("selected"));
        btn.classList.add("selected");
        crudCategoryFilter = btn.dataset.cat;
        renderCrudList();
      });
    });

    document.getElementById("crud-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const editId = document.getElementById("edit-id").value;
      const nombre = document.getElementById("s-nombre").value.trim();
      const categoria = document.getElementById("s-categoria").value;
      const url_web = document.getElementById("s-url-web").value.trim();
      const url_rss = document.getElementById("s-url-rss").value.trim();
      const localidad = document.getElementById("s-localidad").value.trim() || "La Rioja Capital";
      const tema_por_defecto = document.getElementById("s-tema").value;

      if (editId) {
        const idx = configData.sitios.findIndex(x => x.id === editId);
        if (idx !== -1) {
          configData.sitios[idx] = {
            ...configData.sitios[idx],
            nombre, categoria, url_web, url_rss, usar_rss: Boolean(url_rss), localidad, tema_por_defecto
          };
        }
      } else {
        configData.sitios.unshift({
          id: "lr-custom-" + Date.now(),
          nombre, categoria, subtipo: "Personalizado", localidad,
          url_web, url_rss, usar_rss: Boolean(url_rss), crawl_profundidad: 2,
          tema_por_defecto, activo: true
        });
      }
      saveSitiosLocal();
      document.getElementById("crud-form").reset();
      document.getElementById("edit-id").value = "";
      document.getElementById("btn-cancel-edit").style.display = "none";
      renderCrudList();
      showToast("Fuente guardada en catálogo local");
    });

    function editSite(id) {
      const s = configData.sitios.find(x => x.id === id);
      if (!s) return;
      document.getElementById("edit-id").value = s.id;
      document.getElementById("s-nombre").value = s.nombre;
      document.getElementById("s-categoria").value = s.categoria;
      document.getElementById("s-url-web").value = s.url_web;
      document.getElementById("s-url-rss").value = s.url_rss || "";
      document.getElementById("s-localidad").value = s.localidad || "La Rioja Capital";
      document.getElementById("s-tema").value = s.tema_por_defecto || "";
      document.getElementById("btn-cancel-edit").style.display = "inline-flex";
      document.getElementById("crud-form").scrollIntoView({ behavior: "smooth" });
    }

    document.getElementById("btn-cancel-edit").addEventListener("click", () => {
      document.getElementById("crud-form").reset();
      document.getElementById("edit-id").value = "";
      document.getElementById("btn-cancel-edit").style.display = "none";
    });

    function toggleSite(id) {
      const s = configData.sitios.find(x => x.id === id);
      if (s) {
        s.activo = !s.activo;
        saveSitiosLocal();
        renderCrudList();
      }
    }

    function deleteSite(id) {
      configData.sitios = configData.sitios.filter(x => x.id !== id);
      saveSitiosLocal();
      renderCrudList();
      showToast("Fuente eliminada");
    }

    document.getElementById("btn-export-json").addEventListener("click", () => {
      const payload = { ...configData, actualizado: new Date().toISOString().slice(0, 10) };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "monitor_v4_fuentes.json";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Descargado monitor_v4_fuentes.json");
    });

    document.getElementById("btn-reset-catalog").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_FUENTES);
      configData.sitios = JSON.parse(JSON.stringify(baseSitios));
      updateKpis();
      renderCrudList();
      showToast("Catálogo base restaurado");
    });

    ["q-search", "f-categoria", "f-taxonomia", "f-version", "f-formato"].forEach(id => {
      document.getElementById(id).addEventListener("input", renderNotas);
      document.getElementById(id).addEventListener("change", renderNotas);
    });
    document.getElementById("crud-search").addEventListener("input", renderCrudList);

    async function cargarDatosMonitor(forceFresh = false) {
      const qs = forceFresh ? `?v=${Date.now()}` : "";
      const warningsBox = document.getElementById("warnings-box");
      warningsBox.innerHTML = "";
      const avisos = [];

      const [resFuentes, resNoticias] = await Promise.allSettled([
        fetch(`../data/monitor_v4_fuentes.json${qs}`),
        fetch(`../data/monitor_v4_noticias.json${qs}`)
      ]);

      if (resFuentes.status === "fulfilled" && resFuentes.value.ok) {
        configData = await resFuentes.value.json();
        baseSitios = JSON.parse(JSON.stringify(configData.sitios || []));
        const localSaved = localStorage.getItem(STORAGE_FUENTES);
        if (localSaved) {
          try {
            const parsed = JSON.parse(localSaved);
            if (Array.isArray(parsed) && parsed.length) configData.sitios = parsed;
          } catch (e) {}
        }
      } else {
        avisos.push("No se pudo cargar ../data/monitor_v4_fuentes.json. Verifica la ruta en tu repositorio.");
      }

      if (resNoticias.status === "fulfilled" && resNoticias.value.ok) {
        noticiasData = await resNoticias.value.json();
      } else {
        avisos.push("No se pudo cargar ../data/monitor_v4_noticias.json. Ejecuta el workflow de GitHub Actions.");
      }

      if (avisos.length) {
        warningsBox.innerHTML = `<div class="alert-banner">${avisos.join("<br/>")}</div>`;
      }

      updateNetworkBadge();
      updateKpis();
      populateSelects();
      renderNotas();
      renderVinculado();
      renderTaxonomiasYEtiquetas();
      renderCrudList();
    }

    document.getElementById("btn-sync-now").addEventListener("click", async () => {
      showToast("Sincronizando datos...");
      await cargarDatosMonitor(true);
      showToast("Datos actualizados");
    });

    cargarDatosMonitor(false);
