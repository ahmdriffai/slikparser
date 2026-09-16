/**
 * SLIK OJK Analyzer - BPR Configuration & Identity Manager
 * Menyediakan data profil BPR untuk Kop Cetak PDF, Header Export Excel, dan Ruang Kerja.
 * Data default dapat diubah di sini (untuk deployment kantor) atau melalui dialog "Profil BPR" di browser (localStorage).
 */

window.BPR_DEFAULT_CONFIG = {
  nama: "PT BPR MITRA SEJAHTERA BERSAMA",
  alamat: "Jl. Slamet Riyadi No. 120",
  kota: "Surakarta",
  telepon: "(0271) 712345",
  izinOjk: "Terdaftar & Diawasi oleh Otoritas Jasa Keuangan (OJK)",
  pejabat: {
    ao: "",
    analis: "",
    kabag: "",
    komite: ""
  }
};

class BprConfigManager {
  static STORAGE_KEY = "slik_bpr_profile_v1";

  /**
   * Mengambil profil aktif (dari localStorage jika ada, fallback ke DEFAULT_CONFIG)
   */
  static getProfile() {
    try {
      const saved = localStorage.getItem(this.STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...window.BPR_DEFAULT_CONFIG,
          ...parsed,
          pejabat: {
            ...window.BPR_DEFAULT_CONFIG.pejabat,
            ...(parsed.pejabat || {})
          }
        };
      }
    } catch (e) {
      console.warn("Gagal membaca profil BPR dari localStorage:", e);
    }
    return { ...window.BPR_DEFAULT_CONFIG };
  }

  /**
   * Menyimpan profil baru ke localStorage dan sinkronkan ke DOM
   */
  static saveProfile(profile) {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(profile));
      this.applyToDOM(profile);
      return true;
    } catch (e) {
      console.error("Gagal menyimpan profil BPR:", e);
      return false;
    }
  }

  /**
   * Reset profil kembali ke konfigurasi bawaan kantor (window.BPR_DEFAULT_CONFIG)
   */
  static resetProfile() {
    try {
      localStorage.removeItem(this.STORAGE_KEY);
      const defaults = { ...window.BPR_DEFAULT_CONFIG };
      this.applyToDOM(defaults);
      return defaults;
    } catch (e) {
      console.error("Gagal mereset profil BPR:", e);
      return window.BPR_DEFAULT_CONFIG;
    }
  }

  /**
   * Sinkronisasi data profil ke elemen DOM (Kop Cetak, Sidebar, Tanda Tangan)
   */
  static applyToDOM(profile = null) {
    const p = profile || this.getProfile();

    // 1. Kop Cetak PDF Resmi BPR
    const elBankName = document.getElementById("print-bank-name");
    if (elBankName) {
      elBankName.textContent = (p.nama || "PT BPR MITRA SEJAHTERA BERSAMA").toUpperCase();
    }

    const elBankMeta = document.getElementById("print-bank-meta");
    if (elBankMeta) {
      const parts = [];
      if (p.alamat) parts.push(p.alamat);
      if (p.kota) parts.push(p.kota.toLowerCase().startsWith("kota") ? p.kota : `Kota ${p.kota}`);
      if (p.telepon) parts.push(`Telp: ${p.telepon}`);
      if (p.izinOjk) parts.push(p.izinOjk);
      elBankMeta.textContent = parts.join(" • ");
    }

    // 2. Ruang Kerja & Profil Sidebar
    const elSidebarName = document.getElementById("sidebar-bpr-name");
    if (elSidebarName) {
      elSidebarName.textContent = p.nama || "Ruang kerja BPR";
    }

    const elSidebarAvatar = document.getElementById("sidebar-bpr-avatar");
    if (elSidebarAvatar) {
      const cleanName = (p.nama || "BPR").replace(/^PT\s+/i, "").trim();
      const words = cleanName.split(/\s+/).filter(Boolean);
      let acronym = "";
      if (words.length >= 2) {
        acronym = words.slice(0, 3).map(w => w[0]).join("").toUpperCase();
      } else if (words.length === 1) {
        acronym = words[0].slice(0, 3).toUpperCase();
      } else {
        acronym = "BPR";
      }
      elSidebarAvatar.textContent = acronym.slice(0, 4);
    }

    // 3. Nama Pejabat / Tim Kredit pada Lembar Cetak
    const elAo = document.getElementById("print-sig-name-ao");
    if (elAo) {
      elAo.textContent = p.pejabat && p.pejabat.ao ? `( ${p.pejabat.ao} )` : "( ............................................ )";
    }

    const elAnalis = document.getElementById("print-sig-name-analis");
    if (elAnalis) {
      elAnalis.textContent = p.pejabat && p.pejabat.analis ? `( ${p.pejabat.analis} )` : "( ............................................ )";
    }

    const elKabag = document.getElementById("print-sig-name-kabag");
    if (elKabag) {
      elKabag.textContent = p.pejabat && p.pejabat.kabag ? `( ${p.pejabat.kabag} )` : "( ............................................ )";
    }

    const elKomite = document.getElementById("print-sig-name-komite");
    if (elKomite) {
      elKomite.textContent = p.pejabat && p.pejabat.komite ? `( ${p.pejabat.komite} )` : "( ............................................ )";
    }
  }
}

window.BprConfigManager = BprConfigManager;
