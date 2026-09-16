/**
 * SLIK OJK Analyzer - Main Application Controller
 */

document.addEventListener("DOMContentLoaded", () => {
  // State
  let currentData = null;
  let analyzedData = null;
  let isPrivacyMode = false;
  let activeFilter = "all";
  let takeOverSelectedIds = new Set();
  let latestDsrData = null;

  // DOM Elements
  const dropzone = document.getElementById("dropzone-area");
  const fileInput = document.getElementById("file-input");
  const btnSample = document.getElementById("btn-sample-data");
  const loadingOverlay = document.getElementById("loading-overlay");
  const resultsContainer = document.getElementById("results-container");
  const welcomeHero = document.getElementById("welcome-hero");
  const btnPrivacy = document.getElementById("btn-privacy-mode");
  const btnExportExcel = document.getElementById("btn-export-excel");
  const btnPrint = document.getElementById("btn-print-nota");
  const btnReset = document.getElementById("btn-reset");

  // DSR Inputs
  const inputPenghasilan = document.getElementById("dsr-penghasilan");
  const inputPlafonBpr = document.getElementById("dsr-plafon-bpr");
  const inputBungaBpr = document.getElementById("dsr-bunga-bpr");
  const inputTenorBpr = document.getElementById("dsr-tenor-bpr");

  // Setup Drag & Drop
  if (dropzone) {
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });

    dropzone.addEventListener("dragleave", () => {
      dropzone.classList.remove("dragover");
    });

    dropzone.addEventListener("drop", async (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        handleFile(e.dataTransfer.files[0]);
      }
    });

    dropzone.addEventListener("click", () => {
      fileInput.click();
    });
  }

  if (fileInput) {
    fileInput.addEventListener("change", (e) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFile(e.target.files[0]);
      }
    });
  }

  // Load Data Sampel (1-Klik)
  if (btnSample) {
    btnSample.addEventListener("click", () => {
      showLoading("Memuat data simulasi SLIK iDeb BPR...");
      setTimeout(() => {
        processSlikData(window.SLIK_SAMPLE_DATA);
        hideLoading();
      }, 500);
    });
  }

  // Privacy Mode Toggle
  if (btnPrivacy) {
    btnPrivacy.addEventListener("click", () => {
      isPrivacyMode = !isPrivacyMode;
      btnPrivacy.setAttribute("aria-pressed", String(isPrivacyMode));
      btnPrivacy.innerHTML = `${SlikUI.icon("eye")}<span>${isPrivacyMode ? "Privasi aktif" : "Privasi"}</span>`;
      renderDashboard();
    });
  }

  // Export Excel
  if (btnExportExcel) {
    btnExportExcel.addEventListener("click", () => {
      if (!analyzedData) return;
      if (!latestDsrData) {
        updateDsrCalculation();
      }
      SlikExporter.exportToExcel(analyzedData, latestDsrData);
    });
  }

  // Print
  if (btnPrint) {
    btnPrint.addEventListener("click", () => {
      SlikExporter.printAnalysis();
    });
  }

  // Reset
  if (btnReset) {
    btnReset.addEventListener("click", () => {
      currentData = null;
      analyzedData = null;
      takeOverSelectedIds.clear();
      activeFilter = "all";
      document.querySelectorAll(".filter-btn").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.filter === "all"));
      });
      resultsContainer.classList.add("hidden");
      welcomeHero.classList.remove("hidden");
      fileInput.value = "";
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // ==========================================
  // PENGATURAN PROFIL & KOP BPR
  // ==========================================
  const btnOpenBprModal = document.getElementById("btn-open-bpr-modal");
  const sidebarBprBtn = document.getElementById("sidebar-bpr-btn");
  const bprModal = document.getElementById("bpr-modal");
  const btnCloseBprModal = document.getElementById("btn-close-bpr-modal");
  const btnCancelBprProfile = document.getElementById("btn-cancel-bpr-profile");
  const btnResetBprProfile = document.getElementById("btn-reset-bpr-profile");
  const formBprProfile = document.getElementById("form-bpr-profile");

  const cfgNama = document.getElementById("cfg-bpr-nama");
  const cfgAlamat = document.getElementById("cfg-bpr-alamat");
  const cfgKota = document.getElementById("cfg-bpr-kota");
  const cfgTelp = document.getElementById("cfg-bpr-telepon");
  const cfgIzin = document.getElementById("cfg-bpr-izin");
  const cfgAo = document.getElementById("cfg-pejabat-ao");
  const cfgAnalis = document.getElementById("cfg-pejabat-analis");
  const cfgKabag = document.getElementById("cfg-pejabat-kabag");
  const cfgKomite = document.getElementById("cfg-pejabat-komite");

  function populateBprForm(profile) {
    if (!profile) return;
    if (cfgNama) cfgNama.value = profile.nama || "";
    if (cfgAlamat) cfgAlamat.value = profile.alamat || "";
    if (cfgKota) cfgKota.value = profile.kota || "";
    if (cfgTelp) cfgTelp.value = profile.telepon || "";
    if (cfgIzin) cfgIzin.value = profile.izinOjk || "";
    if (cfgAo) cfgAo.value = (profile.pejabat && profile.pejabat.ao) || "";
    if (cfgAnalis) cfgAnalis.value = (profile.pejabat && profile.pejabat.analis) || "";
    if (cfgKabag) cfgKabag.value = (profile.pejabat && profile.pejabat.kabag) || "";
    if (cfgKomite) cfgKomite.value = (profile.pejabat && profile.pejabat.komite) || "";
  }

  function openBprModal() {
    if (!bprModal) return;
    if (typeof BprConfigManager !== "undefined") {
      populateBprForm(BprConfigManager.getProfile());
    }
    bprModal.classList.remove("hidden");
    if (cfgNama) cfgNama.focus();
  }

  function closeBprModal() {
    if (bprModal) {
      bprModal.classList.add("hidden");
    }
  }

  if (btnOpenBprModal) btnOpenBprModal.addEventListener("click", openBprModal);
  if (sidebarBprBtn) {
    sidebarBprBtn.addEventListener("click", openBprModal);
    sidebarBprBtn.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openBprModal();
      }
    });
  }

  if (btnCloseBprModal) btnCloseBprModal.addEventListener("click", closeBprModal);
  if (btnCancelBprProfile) btnCancelBprProfile.addEventListener("click", closeBprModal);

  if (bprModal) {
    bprModal.addEventListener("click", (e) => {
      if (e.target === bprModal) closeBprModal();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && bprModal && !bprModal.classList.contains("hidden")) {
      closeBprModal();
    }
  });

  if (btnResetBprProfile) {
    btnResetBprProfile.addEventListener("click", () => {
      if (confirm("Kembalikan profil BPR ke konfigurasi default kantor?")) {
        if (typeof BprConfigManager !== "undefined") {
          const def = BprConfigManager.resetProfile();
          populateBprForm(def);
        }
      }
    });
  }

  if (formBprProfile) {
    formBprProfile.addEventListener("submit", (e) => {
      e.preventDefault();
      const updated = {
        nama: (cfgNama ? cfgNama.value.trim() : "") || window.BPR_DEFAULT_CONFIG.nama,
        alamat: cfgAlamat ? cfgAlamat.value.trim() : "",
        kota: cfgKota ? cfgKota.value.trim() : "",
        telepon: cfgTelp ? cfgTelp.value.trim() : "",
        izinOjk: cfgIzin ? cfgIzin.value.trim() : "",
        pejabat: {
          ao: cfgAo ? cfgAo.value.trim() : "",
          analis: cfgAnalis ? cfgAnalis.value.trim() : "",
          kabag: cfgKabag ? cfgKabag.value.trim() : "",
          komite: cfgKomite ? cfgKomite.value.trim() : ""
        }
      };

      if (typeof BprConfigManager !== "undefined") {
        BprConfigManager.saveProfile(updated);
      }
      closeBprModal();
    });
  }

  // Sinkronisasi inisial profil BPR saat pertama dimuat
  if (typeof BprConfigManager !== "undefined") {
    BprConfigManager.applyToDOM();
  }

  // DSR Live Calculation Listeners
  [inputPenghasilan, inputPlafonBpr, inputBungaBpr, inputTenorBpr].forEach((elem) => {
    if (elem) {
      elem.addEventListener("input", () => {
        updateDsrCalculation();
      });
    }
  });

  // Handle PDF Upload
  async function handleFile(file) {
    if (!file) return;
    if (file.size === 0) {
      alert(
        "⚠️ Berkas PDF Terdeteksi 0 Byte (Kosong)!\n\n" +
        "Penyebab Umum:\n" +
        "File ditarik (drag & drop) langsung dari dalam arsip ZIP/RAR tanpa diekstrak terlebih dahulu.\n\n" +
        "Solusi Cepat:\n" +
        "1. Buka folder tempat file ZIP berada di komputer Anda.\n" +
        "2. Klik kanan file ZIP > pilih 'Extract All' (Ekstrak Semua).\n" +
        "3. Buka folder hasil ekstrak, lalu seret file PDF tersebut ke sini (atau klik area upload untuk memilihnya)."
      );
      return;
    }

    showLoading(`Mengekstrak berkas: ${file.name} (${(file.size / 1024).toFixed(0)} KB) secara 100% Offline...`);
    try {
      const parsed = await SlikParser.parsePdfFile(file);
      processSlikData(parsed);
    } catch (err) {
      alert("Pemberitahuan:\n" + err.message);
      console.error(err);
    } finally {
      hideLoading();
    }
  }

  // Process & Analyze Data
  function processSlikData(data) {
    currentData = data;
    analyzedData = SlikAnalyzer.analyze(data);
    takeOverSelectedIds.clear();

    welcomeHero.classList.add("hidden");
    resultsContainer.classList.remove("hidden");

    renderDashboard();
    updateDsrCalculation();

    // Scroll smoothly to results
    resultsContainer.scrollIntoView({ behavior: "smooth" });
  }

  // Render Dashboard
  function renderDashboard() {
    if (!analyzedData) return;

    const { debitur, ringkasan, metadata } = analyzedData;

    // 1. Data Debitur
    const namaDisplay = isPrivacyMode ? SlikAnalyzer.maskText(debitur.nama, "name") : debitur.nama;
    const nikDisplay = isPrivacyMode ? SlikAnalyzer.maskText(debitur.nik, "nik") : debitur.nik;

    document.getElementById("deb-nama").textContent = namaDisplay || "-";
    document.getElementById("deb-nik").textContent = nikDisplay || "-";
    document.getElementById("deb-usia").textContent = debitur.usia ? `${debitur.usia} Tahun (${debitur.tanggalLahir || '-'})` : (debitur.tanggalLahir || "-");
    document.getElementById("deb-pekerjaan").textContent = debitur.pekerjaan || "-";
    document.getElementById("deb-status").textContent = debitur.statusKawin || "-";
    
    // Alamat lengkap
    let fullAlamat = debitur.alamat || "-";
    if (fullAlamat !== "-") {
      const extraParts = [];
      if (debitur.kelurahan && debitur.kelurahan !== "-" && !/kelurahan/i.test(debitur.kelurahan) && !fullAlamat.toLowerCase().includes(debitur.kelurahan.toLowerCase())) {
        extraParts.push(debitur.kelurahan);
      }
      if (debitur.kecamatan && debitur.kecamatan !== "-" && !/kecamatan/i.test(debitur.kecamatan) && !fullAlamat.toLowerCase().includes(debitur.kecamatan.toLowerCase())) {
        extraParts.push(debitur.kecamatan);
      }
      if (debitur.kota && debitur.kota !== "-" && !fullAlamat.toLowerCase().includes(debitur.kota.toLowerCase())) {
        extraParts.push(debitur.kota);
      }
      if (debitur.kodePos && debitur.kodePos !== "-" && !fullAlamat.includes(debitur.kodePos)) {
        extraParts.push(debitur.kodePos);
      }
      if (extraParts.length > 0) {
        fullAlamat += ", " + extraParts.join(", ");
      }
    }
    document.getElementById("deb-alamat").textContent = fullAlamat;
    document.getElementById("deb-ibu").textContent = isPrivacyMode ? "******" : (debitur.namaIbuKandung || "-");

    // 2. Executive Summary Cards
    document.getElementById("val-total-baki-debet").textContent = SlikAnalyzer.formatRupiah(ringkasan.totalBakiDebet);
    document.getElementById("val-total-plafon").textContent = SlikAnalyzer.formatRupiah(ringkasan.totalPlafon);
    document.getElementById("val-total-angsuran").textContent = `~${SlikAnalyzer.formatRupiah(ringkasan.totalAngsuran)} / bln`;
    document.getElementById("val-total-fasilitas").textContent = `${ringkasan.totalFasilitasAktif} Aktif (${ringkasan.totalFasilitasSemua} Total Fasilitas)`;

    // Kolektibilitas Terburuk Badge (Diambil dari Dokumen Resmi SLIK OJK / Riwayat Keseluruhan)
    const kolElem = document.getElementById("badge-kol-terburuk");
    const worstOverall = Math.max(
      ringkasan.worstKolCurrent, 
      ringkasan.worstKolHistorical,
      Number(metadata.summaryWorstKol) || 1
    );
    const worstOverallDesc = SlikAnalyzer.getKolDescription(worstOverall);

    const bulanNote = metadata.summaryWorstKolBulan ? ` (${metadata.summaryWorstKolBulan})` : "";
    kolElem.textContent = `${worstOverallDesc.label}${bulanNote}`;
    kolElem.className = `px-3 py-1.5 rounded-lg font-bold text-xs inline-flex items-center gap-1.5 shadow-sm ${worstOverallDesc.badgeClass}`;
    kolElem.title = `Kolektibilitas Berjalan: Kol ${ringkasan.worstKolCurrent} | Historis Terburuk: Kol ${worstOverall}`;

    // Rekomendasi Box
    const rekBox = document.getElementById("rekomendasi-box");
    rekBox.className = `p-4 rounded-xl border flex items-start gap-3 ${
      worstOverall >= 3 ? "bg-red-50 border-red-200 text-red-900" :
      worstOverall === 2 ? "bg-amber-50 border-amber-200 text-amber-900" :
      "bg-emerald-50 border-emerald-200 text-emerald-900"
    }`;
    document.getElementById("rekomendasi-status").textContent = ringkasan.rekomendasi.status;
    document.getElementById("rekomendasi-alasan").textContent = ringkasan.rekomendasi.alasan;

    // 3. Render Breakdown LJK Cards
    renderLjkBreakdown(ringkasan.kelompokLjk);

    // 4. Render Table Fasilitas
    renderFasilitasTable();
  }

  // Render Breakdown Kelompok LJK
  function renderLjkBreakdown(kelompok) {
    const container = document.getElementById("breakdown-ljk-container");
    if (!container) return;

    const cards = [
      { key: "bpr", title: "BPR / BPRS", icon: SlikUI.icon("bank"), bg: "bg-indigo-50 border-indigo-100 text-indigo-900" },
      { key: "bankUmum", title: "Bank Umum / BUMN", icon: SlikUI.icon("bank"), bg: "bg-blue-50 border-blue-100 text-blue-900" },
      { key: "multifinance", title: "Multifinance / Leasing", icon: SlikUI.icon("car"), bg: "bg-purple-50 border-purple-100 text-purple-900" },
      { key: "fintech", title: "Fintech / Pinjol / Paylater", icon: SlikUI.icon("phone"), bg: "bg-orange-50 border-orange-100 text-orange-900" }
    ];

    container.innerHTML = cards.map(c => {
      const data = kelompok[c.key] || { count: 0, bakiDebet: 0, angsuran: 0 };
      return `
        <div class="p-3.5 rounded-xl border ${c.bg} flex flex-col justify-between shadow-xs">
          <div class="flex items-center justify-between mb-1">
            <span class="text-xs font-bold uppercase tracking-wider">${c.title}</span>
            <span class="text-lg">${c.icon}</span>
          </div>
          <div>
            <div class="text-base font-extrabold">${SlikAnalyzer.formatRupiah(data.bakiDebet)}</div>
            <div class="text-xs opacity-80 mt-0.5">${data.count} Fasilitas Aktif | Angs: ${SlikAnalyzer.formatRupiah(data.angsuran)}</div>
          </div>
        </div>
      `;
    }).join("");
  }

  // Render Tabel Fasilitas dengan Filter & Opsi Take-over
  function renderFasilitasTable() {
    const tbody = document.getElementById("table-fasilitas-body");
    if (!tbody) return;

    let items = [];
    const allItems = [...(analyzedData.fasilitasAktif || []), ...(analyzedData.fasilitasLunas || [])];

    // Terapkan Filter
    if (activeFilter === "all_history") {
      items = allItems;
    } else if (activeFilter === "lunas") {
      items = [...(analyzedData.fasilitasLunas || [])];
    } else if (activeFilter === "bank") {
      items = allItems.filter(f => (f.jenisLjk || "").includes("Bank"));
    } else if (activeFilter === "bpr") {
      items = allItems.filter(f => (f.jenisLjk || "").includes("BPR"));
    } else if (activeFilter === "leasing") {
      items = allItems.filter(f => (f.jenisLjk || "").includes("Leasing") || (f.jenisLjk || "").includes("Multifinance"));
    } else if (activeFilter === "fintech") {
      items = allItems.filter(f => (f.jenisLjk || "").includes("Fintech") || (f.jenisLjk || "").includes("Paylater"));
    } else if (activeFilter === "warning") {
      items = allItems.filter(f => f.kualitasCurrent > 1 || f.dpd > 0 || (Array.isArray(f.historyKol) && f.historyKol.some(k => k >= 2)));
    } else {
      // Default: 'all' -> Fasilitas Aktif
      items = [...(analyzedData.fasilitasAktif || [])];
      // Jika tidak ada fasilitas aktif, tampilkan seluruh riwayat agar informatif
      if (items.length === 0) {
        items = allItems;
      }
    }

    if (items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-gray-500 font-medium">Tidak ada fasilitas pada kategori filter ini.</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map((f, idx) => {
      const isTakeOver = takeOverSelectedIds.has(f.id);
      const kolInfo = SlikAnalyzer.getKolDescription(f.kualitasCurrent);

      // Render dots 12 bulan terakhir
      const dotsHtml = (f.historyKol || []).slice(0, 12).map(k => {
        return `<span class="kol-dot kol-dot-${k}" title="Bulan ${k}">${k}</span>`;
      }).join("");

      const isLunas = Number(f.bakiDebet) === 0 || (f.kondisi && f.kondisi.toLowerCase().includes("lunas"));

      return `
        <tr class="hover:bg-blue-50/40 border-b border-slate-100 transition-colors ${isTakeOver ? 'bg-amber-50/80' : ''}">
          <td class="py-3 px-2 text-center">
            ${!isLunas ? `
              <input type="checkbox" class="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer takeover-chk" 
                data-id="${f.id}" ${isTakeOver ? 'checked' : ''} title="Tandai untuk di-takeover / dilunasi oleh BPR">
            ` : `<span class="text-slate-300 font-mono">-</span>`}
          </td>
          <td class="py-3 px-2 text-xs font-semibold text-slate-400 text-center">${idx + 1}</td>
          <td class="py-3 px-4">
            <div class="font-bold text-slate-900 text-sm flex items-center gap-2">
              <span>${f.ljk}</span>
              ${!isLunas 
                ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-700 border border-blue-200 whitespace-nowrap">AKTIF</span>` 
                : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">LUNAS</span>`}
              ${isTakeOver ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap">RENCANA TAKE-OVER</span>` : ''}
            </div>
            <div class="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-1.5">
              <span class="bg-slate-100 px-1.5 py-0.5 rounded text-[11px] font-medium text-slate-700">${f.jenisFasilitas}</span>
              ${f.cabang && f.cabang !== '-' && f.cabang.toLowerCase() !== f.ljk.toLowerCase() ? `<span class="bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded text-[10px] font-medium text-slate-600">Cab: ${f.cabang}</span>` : ''}
              ${f.noRekening && f.noRekening !== '-' ? `<span class="font-mono text-slate-500 text-[11px]">Rek: ${f.noRekening}</span>` : ''}
              ${f.sukuBunga > 0 ? `<span class="bg-blue-50 text-blue-700 border border-blue-100 px-1.5 py-0.5 rounded text-[10px] font-semibold">Bunga: ${f.sukuBunga}% (${f.jenisBunga || 'Fixed'})</span>` : ''}
              ${f.tglMulai && f.tglMulai !== '-' && f.tglJatuhTempo && f.tglJatuhTempo !== '-' ? `<span class="text-slate-400 text-[10px]">${f.tglMulai} s/d ${f.tglJatuhTempo}</span>` : ''}
              ${f.keterangan && f.keterangan !== '-' ? `<span class="bg-orange-50 text-orange-700 border border-orange-200 px-1.5 py-0.5 rounded text-[10px] font-bold">${f.keterangan}</span>` : ''}
            </div>
          </td>
          <td class="py-3 px-3 text-right whitespace-nowrap">
            <div class="font-extrabold text-slate-900 text-sm">${SlikAnalyzer.formatRupiah(f.bakiDebet)}</div>
            <div class="text-[11px] text-slate-500 mt-0.5">Plafon: ${SlikAnalyzer.formatRupiah(f.plafonEfektif || f.plafonAwal)}</div>
          </td>
          <td class="py-3 px-3 text-right whitespace-nowrap">
            <div class="flex items-center justify-end gap-1">
              <span class="font-bold text-slate-900 text-sm">
                ${f.angsuranBulanan > 0 ? `~${SlikAnalyzer.formatRupiah(f.angsuranBulanan)}` : '<span class="text-slate-400 font-normal">Rp 0</span>'}
              </span>
              ${!isLunas ? `
                <button type="button" class="btn-edit-angsuran text-slate-400 hover:text-indigo-600 transition p-0.5 rounded hover:bg-slate-100" 
                  data-id="${f.id}" title="Koreksi nominal angsuran riil sesuai jadwal tagihan bank debitur">
                  ${SlikUI.icon("edit")}
                </button>
              ` : ''}
            </div>
            <div class="mt-0.5">
              ${f.isManualOverride 
                ? `<span class="bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded text-[10px] font-bold">Koreksi Riil AO</span>`
                : (f.angsuranBulanan > 0 
                  ? `<span class="bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded text-[10px] font-medium" title="Perkiraan menggunakan metode ${f.metodeAngsuran || 'Flat'}">Perkiraan ${f.metodeAngsuran || 'Flat'}</span>` 
                  : (isLunas ? '<span class="text-slate-400 text-[10px]">Lunas</span>' : '-'))}
            </div>
          </td>
          <td class="py-3 px-3 text-center whitespace-nowrap">
            <div class="flex flex-col items-center justify-center gap-1">
              <span class="px-2.5 py-0.5 rounded-md text-xs font-bold whitespace-nowrap inline-block ${kolInfo.badgeClass}">
                Kol ${f.kualitasCurrent}
              </span>
              ${f.dpd > 0 
                ? `<span class="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-red-500"></span>${f.dpd} Hari</span>` 
                : `<span class="text-[11px] text-emerald-600 font-semibold whitespace-nowrap">0 Hari</span>`}
              ${(() => {
                const maxHistKol = Array.isArray(f.historyKol) ? Math.max(...f.historyKol, 1) : 1;
                if (maxHistKol > f.kualitasCurrent) {
                  return `<span class="text-[10px] font-extrabold ${maxHistKol >= 4 ? 'text-red-700 bg-red-50 border border-red-200' : maxHistKol === 3 ? 'text-rose-700 bg-rose-50 border border-rose-200' : 'text-amber-700 bg-amber-50 border border-amber-200'} px-1.5 py-0.5 rounded inline-block mt-0.5 whitespace-nowrap" title="Pernah mencapai Kol ${maxHistKol} dalam riwayat 12 bulan terakhir">⚠️ Pernah Kol ${maxHistKol}</span>`;
                }
                return '';
              })()}
            </div>
          </td>
          <td class="py-3 px-2 text-center kol-history-cell">
            <div class="kol-history-grid" title="Riwayat Kolektibilitas 12 Bulan Terakhir">${dotsHtml}</div>
          </td>
          <td class="py-3 px-3 text-xs text-slate-600 max-w-[200px]">
            ${f.agunan && f.agunan !== '-' 
              ? `<div class="p-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-emerald-900 font-medium text-[11px] leading-tight truncate" title="${f.agunan.replace(/"/g, '&quot;')}">🛡️ ${f.agunan}</div>` 
              : `<span class="text-slate-400">-</span>`}
          </td>
        </tr>
      `;
    }).join("");

    // Re-attach checkbox event listener
    document.querySelectorAll(".takeover-chk").forEach(chk => {
      chk.addEventListener("change", (e) => {
        const id = e.target.getAttribute("data-id");
        if (e.target.checked) {
          takeOverSelectedIds.add(id);
        } else {
          takeOverSelectedIds.delete(id);
        }
        renderFasilitasTable();
        updateDsrCalculation();
      });
    });

    // Re-attach edit angsuran event listener
    document.querySelectorAll(".btn-edit-angsuran").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.getAttribute("data-id");
        const allItems = [...(analyzedData.fasilitasAktif || []), ...(analyzedData.fasilitasLunas || [])];
        const f = allItems.find(item => item.id === id);
        if (!f) return;
        const inputVal = prompt(
          `Koreksi Angsuran Riil untuk ${f.ljk}:\n\n` +
          `Nominal saat ini (Perkiraan): ${SlikAnalyzer.formatRupiah(f.angsuranBulanan)}\n\n` +
          `Masukkan nominal angsuran riil bulanan dari jadwal bank / slip debitur (Angka saja, misal: 2916800):`,
          f.angsuranBulanan || ""
        );
        if (inputVal !== null && inputVal.trim() !== "") {
          const num = SlikParser.parseNumeric(inputVal);
          if (num >= 0) {
            f.angsuranBulanan = num;
            f.isManualOverride = true;
            // Recalculate summary installment
            let sum = 0;
            (analyzedData.fasilitasAktif || []).forEach(item => {
              sum += Number(item.angsuranBulanan) || 0;
            });
            analyzedData.ringkasan.totalAngsuran = sum;
            document.getElementById("val-total-angsuran").textContent = `~${SlikAnalyzer.formatRupiah(sum)} / bln`;
            renderFasilitasTable();
            updateDsrCalculation();
          }
        }
      });
    });
  }

  // Filter Buttons
  document.querySelectorAll(".filter-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn").forEach(b => {
        b.setAttribute("aria-pressed", "false");
        b.classList.remove("bg-indigo-600", "text-white");
        b.classList.add("bg-gray-100", "text-gray-700");
      });
      btn.classList.remove("bg-gray-100", "text-gray-700");
      btn.setAttribute("aria-pressed", "true");
      btn.classList.add("bg-indigo-600", "text-white");
      activeFilter = btn.getAttribute("data-filter");
      renderFasilitasTable();
    });
  });

  // Kalkulasi DSR & Simulasi Pinjaman BPR
  function updateDsrCalculation() {
    if (!analyzedData) return;

    const penghasilan = parseFloat(inputPenghasilan.value) || 0;
    const plafonBpr = parseFloat(inputPlafonBpr.value) || 0;
    const bungaBpr = parseFloat(inputBungaBpr.value) || 12;
    const tenorBpr = parseInt(inputTenorBpr.value, 10) || 36;

    // Hitung Angsuran Baru BPR
    const angsuranBpr = SlikParser.estimateMonthlyInstallment(plafonBpr, bungaBpr, tenorBpr);
    document.getElementById("val-angsuran-bpr-simulasi").textContent = SlikAnalyzer.formatRupiah(angsuranBpr) + " / bln";

    // Hitung Angsuran Berjalan yang tersisa setelah dikurangi take-over
    let angsuranBerjalan = 0;
    let totalDanaTakeover = 0;

    analyzedData.fasilitasAktif.forEach(f => {
      if (takeOverSelectedIds.has(f.id)) {
        totalDanaTakeover += Number(f.bakiDebet) || 0;
      } else {
        angsuranBerjalan += Number(f.angsuranBulanan) || 0;
      }
    });

    // Update Banner Take-Over Info
    const takeOverBanner = document.getElementById("takeover-summary-banner");
    if (takeOverBanner) {
      if (takeOverSelectedIds.size > 0) {
        takeOverBanner.classList.remove("hidden");
        document.getElementById("takeover-count").textContent = `${takeOverSelectedIds.size} Fasilitas Dipilih`;
        document.getElementById("takeover-total-dana").textContent = SlikAnalyzer.formatRupiah(totalDanaTakeover);
      } else {
        takeOverBanner.classList.add("hidden");
      }
    }

    // Kalkulasi DSR
    const dsrResult = SlikAnalyzer.calculateDsr(penghasilan, angsuranBerjalan, angsuranBpr);

    document.getElementById("dsr-pct-existing").textContent = dsrResult.dsrExisting + "%";
    document.getElementById("dsr-pct-total").textContent = dsrResult.dsrTotal + "%";
    document.getElementById("dsr-sisa-income").textContent = SlikAnalyzer.formatRupiah(dsrResult.sisaPenghasilan);

    const badgeDsr = document.getElementById("dsr-status-badge");
    badgeDsr.textContent = dsrResult.status;
    badgeDsr.className = `px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${dsrResult.badge}`;
    document.getElementById("dsr-analysis-note").textContent = dsrResult.message;

    // Sinkronisasi elemen cetak resmi (Print Scorecard Komite BPR)
    const pPenghasilan = document.getElementById("print-dsr-penghasilan");
    if (pPenghasilan) pPenghasilan.textContent = SlikAnalyzer.formatRupiah(penghasilan);

    const pAngsuranExisting = document.getElementById("print-dsr-angsuran-existing");
    if (pAngsuranExisting) pAngsuranExisting.textContent = SlikAnalyzer.formatRupiah(angsuranBerjalan) + " / bln";

    const pPlafon = document.getElementById("print-dsr-plafon");
    if (pPlafon) pPlafon.textContent = SlikAnalyzer.formatRupiah(plafonBpr);

    const pBungaTenor = document.getElementById("print-dsr-bunga-tenor");
    if (pBungaTenor) pBungaTenor.textContent = `${bungaBpr}% p.a. / ${tenorBpr} Bln`;

    const pAngsuranBpr = document.getElementById("print-dsr-angsuran-bpr");
    if (pAngsuranBpr) pAngsuranBpr.textContent = SlikAnalyzer.formatRupiah(angsuranBpr) + " / bln";

    const pDsrExisting = document.getElementById("print-dsr-pct-existing");
    if (pDsrExisting) pDsrExisting.textContent = dsrResult.dsrExisting + "%";

    const pDsrTotal = document.getElementById("print-dsr-pct-total");
    if (pDsrTotal) pDsrTotal.textContent = dsrResult.dsrTotal + "%";

    const pSisaIncome = document.getElementById("print-dsr-sisa-income");
    if (pSisaIncome) pSisaIncome.textContent = SlikAnalyzer.formatRupiah(dsrResult.sisaPenghasilan);

    const pStatus = document.getElementById("print-dsr-status");
    if (pStatus) {
      pStatus.textContent = dsrResult.status;
      pStatus.className = `print-badge-status ${dsrResult.badge}`;
    }

    const pNote = document.getElementById("print-dsr-note");
    if (pNote) pNote.textContent = dsrResult.message;

    // Simpan snapshot data DSR untuk keperluan Export Excel
    latestDsrData = {
      penghasilan,
      plafonBpr,
      bungaBpr,
      tenorBpr,
      angsuranBpr,
      angsuranBerjalan,
      totalDanaTakeover,
      takeOverSelectedIds: new Set(takeOverSelectedIds),
      dsrResult
    };
  }

  // Loading Helper
  function showLoading(text) {
    if (loadingOverlay) {
      document.getElementById("loading-text").textContent = text || "Memproses...";
      loadingOverlay.classList.remove("hidden");
    }
  }

  function hideLoading() {
    if (loadingOverlay) {
      loadingOverlay.classList.add("hidden");
    }
  }
});
