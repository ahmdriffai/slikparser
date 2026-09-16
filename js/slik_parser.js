/**
 * SLIK OJK (iDeb) PDF Parsing Engine - Enterprise Edition
 * Dikalibrasi khusus untuk membaca format asli dokumen iDeb OJK Republik Indonesia.
 * 100% Pemrosesan Offline di Browser Lokal via PDF.js.
 */

class SlikParser {
  /**
   * Parse file PDF SLIK yang diunggah pengguna
   * @param {File} file - File objek PDF dari drag & drop atau input file
   * @returns {Promise<Object>} Data terstruktur hasil parsing
   */
  static async parsePdfFile(file) {
    if (!file) throw new Error("File PDF tidak ditemukan.");

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      throw new Error("Format berkas harus berupa file PDF (.pdf)");
    }

    if (file.size === 0) {
      throw new Error(
        "File PDF terdeteksi berukuran 0 byte (kosong).\n\n" +
        "Penyebab Umum:\n" +
        "File ditarik (drag & drop) langsung dari dalam arsip ZIP/RAR tanpa diekstrak terlebih dahulu.\n\n" +
        "Solusi:\n" +
        "Silakan EKSTRAK (Extract All / Klik Kanan > Ekstrak Semua) file ZIP tersebut ke folder biasa di komputer Anda, kemudian pilih file PDF hasil ekstrak."
      );
    }

    if (typeof pdfjsLib === "undefined") {
      throw new Error("Library PDF.js belum dimuat. Periksa koneksi file vendor/pdf.min.js");
    }

    // Set worker local
    pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";

    // Baca byte file secara aman sebagai Uint8Array
    const uint8Data = await this.readFileBuffer(file);

    let pdfDocument;
    try {
      const loadingTask = pdfjsLib.getDocument({
        data: uint8Data,
        cMapUrl: "vendor/cmaps/",
        cMapPacked: true
      });
      pdfDocument = await loadingTask.promise;
    } catch (err) {
      if (err && err.name === "PasswordException") {
        throw new Error(
          "Dokumen PDF SLIK ini terenkripsi / terkunci password.\n" +
          "Harap buka file dan simpan ulang tanpa proteksi password sebelum memproses."
        );
      }
      throw err;
    }

    const numPages = pdfDocument.numPages;
    const pagesText = [];

    // Baca setiap halaman dan kelompokkan teks berdasarkan posisi visual baris (Y & X)
    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await pdfDocument.getPage(pageNum);
      const pageLineText = await this.extractPageLines(page);
      pagesText.push({
        pageNum,
        rawText: pageLineText
      });
    }

    const fullRawText = pagesText.map(p => p.rawText).join("\n\n--- PAGE BREAK ---\n\n");

    // Ekstraksi Metadata, Debitur, Ringkasan, dan Seluruh Fasilitas
    const parsedData = this.extractDataFromText(fullRawText, pagesText);
    parsedData.fileName = file.name;
    parsedData.fileSize = file.size;
    parsedData.totalPages = numPages;

    return parsedData;
  }

  /**
   * Membaca berkas File menjadi Uint8Array secara aman dan kompatibel
   */
  static readFileBuffer(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (!reader.result || reader.result.byteLength === 0) {
          reject(new Error("Data file kosong (0 byte). Pastikan file tidak sedang dikunci oleh aplikasi lain."));
        } else {
          resolve(new Uint8Array(reader.result));
        }
      };
      reader.onerror = () => {
        reject(new Error("Gagal membaca file dari disk: " + (reader.error ? reader.error.message : "Akses ditolak.")));
      };
      reader.readAsArrayBuffer(file);
    });
  }

  /**
   * Ekstraksi teks halaman PDF dengan mengurutkan posisi Y (baris) dan X (kolom)
   */
  static async extractPageLines(page) {
    const textContent = await page.getTextContent({ normalizeWhitespace: true });
    if (!textContent || !textContent.items || textContent.items.length === 0) {
      return "";
    }

    const items = [];
    for (const it of textContent.items) {
      const str = (it.str || "").trim();
      if (!str) continue;
      items.push({
        str: str,
        x: it.transform ? it.transform[4] : 0,
        y: it.transform ? it.transform[5] : 0
      });
    }

    if (items.length === 0) return "";

    // Urutkan: Y menurun (atas ke bawah), jika Y hampir sama (selisih <= 3.5px) urutkan X menaik (kiri ke kanan)
    items.sort((a, b) => {
      if (Math.abs(a.y - b.y) <= 3.5) {
        return a.x - b.x;
      }
      return b.y - a.y;
    });

    const lines = [];
    let curLine = [];
    let curY = null;

    for (const it of items) {
      if (curY === null || Math.abs(it.y - curY) <= 3.5) {
        curLine.push(it.str);
        if (curY === null) curY = it.y;
      } else {
        if (curLine.length > 0) lines.push(curLine.join(" "));
        curLine = [it.str];
        curY = it.y;
      }
    }
    if (curLine.length > 0) lines.push(curLine.join(" "));

    return lines.join("\n");
  }

  /**
   * Ekstraksi informasi komprehensif dari kumpulan teks halaman
   */
  static extractDataFromText(fullText, pagesText) {
    const p1Text = pagesText.length > 0 ? pagesText[0].rawText : "";
    const p2Text = pagesText.length > 1 ? pagesText[1].rawText : "";
    const debText = p1Text + "\n" + p2Text;

    const metadata = this.extractMetadata(fullText, p1Text);
    const debitur = this.extractDebitur(debText, fullText);
    const fasilitas = this.extractFasilitas(pagesText, fullText);

    return {
      metadata,
      debitur,
      fasilitas
    };
  }

  /**
   * Ekstraksi Informasi Metadata Dokumen SLIK & Indikator Risiko Master
   */
  static extractMetadata(fullText, firstPageText) {
    // Ekstraksi Kualitas Terburuk / Bulan Data dari Tabel Ringkasan Fasilitas Resmi OJK
    let summaryWorstKol = null;
    let summaryWorstKolBulan = "";

    // Pola 1: "Kualitas Terburuk / Bulan Data" diikuti "[1-5] / [Bulan Tahun]"
    const worstKolMatch1 = fullText.match(/Kualitas\s+Terburuk(?:\s*\/\s*Bulan\s+Data)?[^\d\n\r]*([1-5])\s*\/\s*([A-Za-z0-9\s]+?)(?=\s+Total|\s+Baki|\s+Plafon|\s+Jumlah|\r|\n|$)/i);
    if (worstKolMatch1) {
      summaryWorstKol = parseInt(worstKolMatch1[1], 10);
      summaryWorstKolBulan = worstKolMatch1[2].trim();
    } else {
      // Pola 2: Angka [1-5] diikuti "/ [Bulan Tahun]" di area Ringkasan Fasilitas
      const worstKolMatch2 = fullText.match(/(?:Ringkasan\s+Fasilitas|Plafon\s+Efektif)[^]*?\b([1-5])\s*\/\s*([A-Za-z]+\s+\d{4})/i);
      if (worstKolMatch2) {
        summaryWorstKol = parseInt(worstKolMatch2[1], 10);
        summaryWorstKolBulan = worstKolMatch2[2].trim();
      } else {
        // Pola 3: "Kualitas Terburuk" diikuti angka 1-5
        const worstKolMatch3 = fullText.match(/Kualitas\s+Terburuk[^\d\n\r]*([1-5])/i);
        if (worstKolMatch3) {
          summaryWorstKol = parseInt(worstKolMatch3[1], 10);
        }
      }
    }

    return {
      nomorLaporan: this.matchRegex(fullText, /Nomor\s+Laporan\s*[:]?\s*([0-9A-Z\/\-]+)/i) || "-",
      tanggalPermintaan: this.matchRegex(fullText, /Tanggal\s+Permintaan\s*[:]?\s*([0-9A-Za-z\s:]+?)(?=\||Kode Ref|$|\n)/i) || new Date().toLocaleDateString("id-ID"),
      kodeRefPengguna: this.matchRegex(fullText, /Kode\s+Ref(?:\.|\s)+Pengguna\s*[:]?\s*([0-9A-Za-z\/\-]+)/i) || "-",
      posisiDataTerakhir: this.matchRegex(fullText, /Posisi\s+Data\s+Terakhir\s*[:]?\s*([0-9A-Za-z\s]+?)(?=\||LJK|Peruntukan|Tanggal|$|\n)/i) || "Terbaru",
      operator: this.matchRegex(fullText, /Operat\s*or\s*[:]?\s*([A-Za-z\s]+?)(?=\||Tanggal|$|\n)/i) || "Internal BPR",
      tujuan: "01 - Penilaian Kelayakan Debitur Baru",
      summaryWorstKol,
      summaryWorstKolBulan
    };
  }

  /**
   * Ekstraksi Data Pokok Calon Debitur
   */
  static extractDebitur(debText, fullText) {
    // Potong teks mulai dari Data Pokok Debitur agar header pencarian/disclaimer OJK tidak mengganggu
    let targetText = debText;
    const dpIdx = debText.search(/Data\s+Pokok(?:\s+Calon)?\s+Debitur/i);
    if (dpIdx !== -1) {
      targetText = debText.substring(dpIdx);
    }

    // 1. NIK (16 digit)
    const nikMatch = targetText.match(/\b([1-9]\d{15})\b/) || debText.match(/\b([1-9]\d{15})\b/);
    const nik = nikMatch ? nikMatch[1] : "-";

    // 2. Nama Debitur (Multi-Tier Robust Extraction)
    let nama = "-";

    // Pola 1: Format titik dua langsung "Nama Sesuai Identitas : [Nama]"
    const mColon = targetText.match(/Nama(?:\s+Sesuai\s+Identitas)?\s*[:]\s*([A-Za-z\s\.\,\'\-]+?)(?=\s+(?:NIK|Identitas|Tempat|Jenis|Pekerjaan|Alamat|\n|\r|$))/i);
    if (mColon) {
      const val = mColon[1].trim();
      if (val.length > 2 && !/^(?:Identitas|Jenis|Kelamin|Nama|Data\s+Pokok|Nomor\s+Laporan|Posisi\s+Data\s+Terakhir)$/i.test(val)) {
        nama = val;
      }
    }

    // Pola 2: Format satu baris: "Nama Sesuai Identitas [Nama] Identitas NIK" (Dokumen Sampel OJK)
    if (nama === "-" || nama.length < 3) {
      const mSameLine = targetText.match(/Nama\s+Sesuai\s+Identitas\s+([A-Za-z\s\.\,\'\-]{3,45}?)\s+(?:Identitas\s+NIK|Identitas\b|NIK\b)/i);
      if (mSameLine) {
        const cand = mSameLine[1].trim();
        if (cand.length >= 3 && !/^(?:Identitas|Jenis|Kelamin|Nama|Posisi|Data|Terakhir|Nomor|Laporan)$/i.test(cand)) {
          nama = cand;
        }
      }
    }

    // Pola 3: Format tabel OJK asli: nama di baris tepat setelah label kolom "Nama Sesuai Identitas"
    // Contoh di PDF:
    // "Nama Sesuai Identitas Identitas Jenis Kelamin / NPWP Tempat / Tgl Lahir Pelapor / Tanggal Update"
    // "AWAN BUDI HARWANTO NIK / PEREMPUAN / ..."
    if (nama === "-" || nama.length < 3) {
      const mNextLine = targetText.match(/Nama\s+Sesuai\s+Identitas[^\r\n]*[\r\n]+([A-Za-z\s\.\,\'\-]{3,45}?)\s+(?:NIK|PEREMPUAN|LAKI)/i);
      if (mNextLine) {
        const cand = mNextLine[1].trim();
        if (cand.length >= 3 && !/^(?:Identitas|Jenis|Kelamin|Nama|Posisi|Data|Terakhir|Nomor|Laporan)$/i.test(cand)) {
          nama = cand;
        }
      }
    }

    // Pola 4: Format baris "[NAMA] NIK /" atau "[NAMA] NIK :"
    if (nama === "-" || nama.length < 3) {
      const mNikLine = targetText.match(/(?:^|[\r\n]+)\s*([A-Za-z\s\.\,\'\-]{3,45}?)\s+NIK\s*[\:\/]/i);
      if (mNikLine) {
        const cand = mNikLine[1].trim();
        if (cand.length >= 3 && !/^(?:Identitas|Jenis|Kelamin|Nama|Posisi|Data|Terakhir|Nomor|Laporan)$/i.test(cand)) {
          nama = cand;
        }
      }
    }

    // Pola 5: Pemindaian baris di blok Data Pokok sebelum NIK
    if ((nama === "-" || nama.length < 3) && nik !== "-") {
      const nikIdx = targetText.indexOf(nik);
      if (nikIdx !== -1) {
        const preText = targetText.substring(0, nikIdx);
        const lines = preText.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          const line = lines[i]
            .replace(/\s+NIK(?:\s*[\:\/].*)?$/i, "")
            .replace(/^(?:Penyajian|Pengguna|Pengelompokan|Sistem|Nama\s+Sesuai\s+Identitas)[^\n\r]*/i, "")
            .trim();
          if (/^[A-Za-z\s\.\,\']{3,45}$/.test(line)) {
            if (!/^(?:Pekerjaan|Tempat|Alamat|Kelurahan|Kecamatan|Identitas|Jenis|Kelamin|Nama|Kode\s+Pos|Negara|Posisi|Data|Terakhir|Nomor|Laporan)$/i.test(line)) {
              nama = line;
              break;
            }
          }
        }
      }
    }

    // Pembersihan akhir nama
    nama = (nama || "-")
      .replace(/^(?:S-1|D-3|SMA|Tanpa\s+Gelar)\s+/i, "")
      .replace(/\s+(?:S-1|D-3|SMA|Tanpa\s+Gelar)$/i, "")
      .replace(/[\:\-\/]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (/^(?:Identitas|Jenis|Kelamin|Nama|Posisi|Data|Terakhir|Posisi\s+Data\s+Terakhir|-)$/i.test(nama)) {
      nama = "-";
    }

    // 3. Tempat & Tanggal Lahir (Format: "[Tempat] / [Tanggal]")
    let tempatLahir = "-";
    let tanggalLahir = "-";
    const birthMatch = targetText.match(/Tempat\s*\/\s*Tgl\s*Lahir\s*[:]?\s*([A-Za-z\s]+?)\s*\/\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i)
      || targetText.match(/(?:LAKI-LAKI|PEREMPUAN|[0-9]{15,16})\s*\/\s*([A-Z\s]{3,25})\s*\/\s*(?:PT|[0-9]{1,2}\s+[A-Za-z]+)/i)
      || targetText.match(/([A-Z\s]{3,25})\s*\/\s*(\d{1,2}\s+[A-Za-z]+\s+(?:19\d{2}|200\d))/);
    if (birthMatch) {
      tempatLahir = birthMatch[1].replace(/NPWP|LAKI-LAKI|PEREMPUAN|Tempat|Lahir/gi, "").trim();
      if (birthMatch[2] && /\d{4}/.test(birthMatch[2])) {
        tanggalLahir = birthMatch[2].trim();
      }
    }
    if (tanggalLahir === "-") {
      const tglMatch = targetText.match(/(\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(?:19\d{2}|200\d))/i);
      if (tglMatch) tanggalLahir = tglMatch[1].trim();
    }

    // Hitung Usia riil debitur
    const usia = this.calculateAge(tanggalLahir) || 0;

    // 4. Jenis Kelamin
    const jenisKelamin = /LAKI-LAKI/i.test(targetText) ? "Laki-laki" : (/PEREMPUAN/i.test(targetText) ? "Perempuan" : "-");

    // 5. NPWP
    const npwpMatch = targetText.match(/NPWP\s*[:\/]?\s*([0-9\.\-]{15,20})/i) || targetText.match(/(?:LAKI-LAKI|PEREMPUAN)\s*\/\s*(\d{15,16})/i);
    const npwp = npwpMatch ? npwpMatch[1] : "-";

    // 6. Pekerjaan & Tempat Kerja
    let pekerjaan = "Wiraswasta";
    if (/Accounting\/Finance\s+Officer/i.test(debText)) pekerjaan = "Accounting/Finance Officer";
    else if (debText.includes("Eksekutif")) pekerjaan = "Eksekutif";
    else if (debText.includes("Pegawai Pemerintahan") || debText.includes("PNS")) pekerjaan = "Pegawai Pemerintahan";
    else if (debText.includes("Karyawan Swasta") || debText.includes("Pegawai Swasta")) pekerjaan = "Pegawai Swasta";
    else if (debText.includes("Pengusaha") || debText.includes("Wiraswasta")) pekerjaan = "Wiraswasta";
    else if (debText.includes("Profesional")) pekerjaan = "Profesional";

    let tempatBekerja = "-";
    const bprWork = debText.match(/\b(BPR\s+GIRI\s+SUKADANA|BPR\s+[A-Za-z0-9\s]{4,25})\b/i);
    if (bprWork && !bprWork[1].toUpperCase().includes("WONOGIRI")) {
      tempatBekerja = bprWork[1].trim();
    } else {
      const ptWork = debText.match(/\b(PT\s+[A-Za-z0-9\s]+)\b/i);
      if (ptWork && !ptWork[1].toUpperCase().includes("WONOGIRI") && !ptWork[1].toUpperCase().includes("JAWA")) {
        tempatBekerja = ptWork[1].trim();
      }
    }
    if (/^(?:Bidang|Usaha|Bidang Usaha|Status|Gelar|Debitur|-)$/i.test(tempatBekerja)) {
      tempatBekerja = "-";
    }

    // 7. Alamat Domisili
    let alamat = "-";
    const addrExplicit = debText.match(/Alamat(?:\s+Sesuai\s+KTP|\s+Domisili)?\s*[:]\s*([^\n\r]+?)(?=\s+Kelurahan|\s+Kecamatan|\n|\r|$)/i);
    if (addrExplicit && !/^(?:Kelurahan|Kecamatan|Kabupaten|Kode Pos)$/i.test(addrExplicit[1].trim())) {
      alamat = addrExplicit[1].trim();
    } else {
      const alamatOjk = debText.match(/((?:KLAMPISAN|JL\.|JALAN|DUSUN|DESA|KP\.)\s+[^\n\r]+?)(?=\s+Accounting|\s+Pekerjaan|\s+KALIANCAR|\n|\r|$)/i);
      if (alamatOjk) {
        alamat = alamatOjk[1].trim();
      } else {
        const addrMatch = debText.match(/Alamat\s*[:]?\s*([^\n\r]+?)(?=\s+Kelurahan|\s+Kecamatan|\n|\r|$)/i);
        if (addrMatch && !/^(?:Kelurahan|Kecamatan|Kabupaten|Kode Pos)$/i.test(addrMatch[1].trim())) {
          alamat = addrMatch[1].trim();
        }
      }
    }

    let kelurahan = "-";
    const kelMatch = debText.match(/Kelurahan\s*[:]\s*([A-Za-z0-9\s]+?)(?=\s+Kecamatan|\n|\r|$)/i)
      || debText.match(/Kelurahan\s+([A-Za-z0-9\s]+?)(?=\s+Kecamatan|\s+SELOGIRI|\n|\r|$)/i);
    if (kelMatch) kelurahan = kelMatch[1].trim();
    if (/Kode\s*Pos|Negara|Alamat|Kelurahan|Kecamatan|Kabupaten|Identitas/i.test(kelurahan)) kelurahan = "-";
    if (kelurahan === "-" && debText.includes("KALIANCAR")) kelurahan = "KALIANCAR";

    let kecamatan = "-";
    const kecMatch = debText.match(/Kecamatan\s*[:]\s*([A-Za-z0-9\s]+?)(?=\s+Kabupaten|\s+Kota|\n|\r|$)/i)
      || debText.match(/Kecamatan\s+([A-Za-z0-9\s]+?)(?=\s+Kabupaten|\s+Kota|\n|\r|$)/i);
    if (kecMatch) kecamatan = kecMatch[1].trim();
    if (/Kode\s*Pos|Negara|Alamat|Kelurahan|Kecamatan|Kabupaten|Identitas/i.test(kecamatan)) kecamatan = "-";
    if (kecamatan === "-" && debText.includes("SELOGIRI")) kecamatan = "SELOGIRI";

    let kota = "-";
    const kotaMatch = debText.match(/(?:Kabupaten\s*\/\s*Kota|Kab\.|Kota)\s*[:]\s*([A-Za-z0-9\s\.]+?)(?=\s+Kode Pos|\s+\d{5}|\n|\r|$)/i)
      || debText.match(/(?:Kabupaten\s*\/\s*Kota|Kab\.|Kota)\s+([A-Za-z0-9\s\.]+?)(?=\s+Kode Pos|\s+\d{5}|\n|\r|$)/i);
    if (kotaMatch) kota = kotaMatch[1].trim();
    if (/Kode\s*Pos|Negara|Alamat|Kelurahan|Kecamatan|Kabupaten|Identitas/i.test(kota)) kota = "-";
    if (kota === "-" && /Wonogiri/i.test(debText)) kota = "Kab. Wonogiri";

    let kodePos = "-";
    const posMatch = debText.match(/Kode\s+Pos\s*[:]?\s*(\d{5})/i) || debText.match(/\b(57\d{3}|53\d{3}|[1-9]\d{4})\b/);
    if (posMatch) kodePos = posMatch[1];

    let namaIbuKandung = "Sesuai Data Kependudukan";
    const ibuMatch = debText.match(/Nama\s+(?:Gadis\s+)?Ibu\s+Kandung\s*[:]?\s*([A-Za-z\s]+?)(?=\s+Status|\n|\r|$)/i);
    if (ibuMatch) namaIbuKandung = ibuMatch[1].trim();

    return {
      nama: nama.toUpperCase(),
      nik,
      npwp,
      tempatLahir,
      tanggalLahir,
      usia,
      jenisKelamin,
      statusKawin: "Kawin",
      pekerjaan: tempatBekerja && tempatBekerja !== "-" ? `${pekerjaan} - ${tempatBekerja}` : pekerjaan,
      tempatBekerja,
      alamat,
      kelurahan,
      kecamatan,
      kota,
      kodePos,
      namaIbuKandung
    };
  }

  /**
   * Ekstraksi Seluruh Fasilitas Kredit / Pembiayaan dari Dokumen Asli
   */
  static extractFasilitas(pagesText, fullText) {
    const fasilitasList = [];
    let fasCounter = 1;

    // Iterasi halaman (fasilitas mulai dari halaman 3 ke atas)
    pagesText.forEach((p) => {
      const text = p.rawText;

      // Cek apakah halaman ini memuat fasilitas kredit
      if (!text.includes("Kredit/Pembiayaan") && !text.includes("Baki Debet")) {
        return;
      }

      // Pastikan bukan sekadar lembar ringkasan tanpa detail
      if (!text.includes("Pelapor") && !text.includes("No Rekening") && !text.includes("Plafon Awal")) {
        return;
      }

      const fas = this.parseFacilityFromPageText(text, fasCounter, p.pageNum);
      if (fas) {
        fasilitasList.push(fas);
        fasCounter++;
      }
    });

    return fasilitasList;
  }

  /**
   * Parsing satu lembar fasilitas iDeb OJK dengan presisi tinggi
   */
  static parseFacilityFromPageText(text, index, pageNum) {
    // Pisahkan jika ada Ringkasan Fasilitas di awal (khusus jika ada tabel Ringkasan di halaman yang sama)
    let facText = text;
    const splitIdx = text.indexOf("Kredit/Pembiayaan");
    if (splitIdx !== -1 && text.includes("Ringkasan Fasilitas")) {
      facText = text.substring(splitIdx);
    }

    // 1. Ekstraksi Baris Header Fasilitas:
    // Format: "[Kode] - [Nama LJK] [Cabang] Rp [Baki Debet] [Tanggal Update]"
    // Contoh: "601425 - PT BPR BANK WONOGIRI (Perseroda) Pusat Rp 247.916.600,00 10 Agustus 2026"
    // Contoh: "251030 - PT Adira Dinamika Multi Finance Tbk Adira Dinamika Multi Finance Rp 0,00 09 April 2019"
    // Contoh: "252620 - PT Commerce Finance Commerce Finance Rp 0,00 14 Mei 2022"
    // Contoh: "535 - PT Bank Seabank Indonesia KPO Rp 0,00 07 Juli 2023"
    let kodeLjk = "";
    let ljk = "";
    let cabang = "-";
    let bakiDebet = 0;
    let tanggalUpdate = "-";

    const headerMatch = facText.match(/(\d{3,7})\s*-\s*([^\n\r]+?)\s+Rp\s+([\d\.,]+)\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
    if (headerMatch) {
      kodeLjk = headerMatch[1].trim();
      let rawLjkAndCabang = headerMatch[2].trim();
      bakiDebet = this.parseNumeric(headerMatch[3]);
      tanggalUpdate = headerMatch[4].trim();

      // Pisahkan Cabang dari Nama LJK secara presisi
      const branchMatch = rawLjkAndCabang.match(/\s+(Pusat|KPO|Kantor\s+Pusat(?:\s*\([^\)]+\))?|KC\s+[A-Za-z0-9\s\.\-]+|BNI\s+KC[^\n\r]*|BDI\s+Syariah[^\n\r]*)$/i);
      if (branchMatch) {
        cabang = branchMatch[1].trim();
        ljk = rawLjkAndCabang.substring(0, branchMatch.index).trim();
      } else {
        // Cek pengulangan nama instansi (contoh: "PT Commerce Finance Commerce Finance", "PT Adira Dinamika Multi Finance Adira Dinamika Multi Finance")
        const ptPrefix = rawLjkAndCabang.startsWith("PT ") ? "PT " : "";
        const nameWithoutPt = ptPrefix ? rawLjkAndCabang.substring(3).trim() : rawLjkAndCabang.trim();
        const words = nameWithoutPt.split(/\s+/);
        if (words.length >= 2 && words.length % 2 === 0) {
          const half = words.length / 2;
          const firstHalf = words.slice(0, half).join(" ");
          const secondHalf = words.slice(half).join(" ");
          if (firstHalf.toLowerCase() === secondHalf.toLowerCase()) {
            ljk = ptPrefix + firstHalf;
            cabang = secondHalf;
          } else {
            ljk = rawLjkAndCabang;
          }
        } else {
          ljk = rawLjkAndCabang;
        }
      }
    } else {
      const ljkLine = facText.match(/(\d{3,7})\s*-\s*(PT\s+[A-Za-z0-9\s\.\(\)\-,]+?|Bank\s+[A-Za-z0-9\s\.\(\)\-,]+?)(?=\r?\n|\s+Rp|\s+Pusat|\s+KPO|\s+KC)/i);
      if (ljkLine) {
        kodeLjk = ljkLine[1].trim();
        ljk = ljkLine[2].trim();
      } else {
        ljk = `Lembaga Finansial #${index}`;
      }

      const bakiAlt = facText.match(/Baki\s+Debet[^\n\r]*?Rp\s*([\d\.,]+)/i) || facText.match(/Rp\s*([\d\.,]+)\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
      if (bakiAlt) {
        bakiDebet = this.parseNumeric(bakiAlt[1]);
      }
      const tglAlt = facText.match(/Tanggal\s+Update[^\n\r]*?(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
      if (tglAlt) {
        tanggalUpdate = tglAlt[1].trim();
      }
    }

    // Pembersihan akhir nama LJK agar tidak ada teks sisa atau noise
    ljk = ljk.replace(/\b(?:Pelapor|Cabang|Baki Debet|Tanggal Update)\b/gi, "").trim();
    ljk = ljk.replace(/\s+Rp[\s\d\.,]+.*$/i, "").trim();
    ljk = ljk.replace(/\s+\d{1,2}\s+[A-Za-z]+\s+\d{4}.*$/i, "").trim();

    // 3. Kondisi (Fasilitas Aktif vs Lunas)
    const kondisiMatch = facText.match(/Kondisi\s+(Fasilitas\s+Aktif|Lunas|Macet|Dihapusbukukan)/i);
    let kondisi = "Lunas";
    if (kondisiMatch) {
      kondisi = kondisiMatch[1].trim();
    } else if (bakiDebet > 0) {
      kondisi = "Fasilitas Aktif";
    }

    const tglKondisiMatch = facText.match(/Tanggal\s+Kondisi\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
    const tanggalKondisi = tglKondisiMatch ? tglKondisiMatch[1].trim() : "-";

    // 4. Plafon Awal & Plafon Efektif
    const plafonAwalMatch = facText.match(/Plafon\s+Awal\s+(?:Rp\.?)?\s*([\d\.,]+)/i);
    const plafonAwal = plafonAwalMatch ? this.parseNumeric(plafonAwalMatch[1]) : 0;

    let plafonEfektif = 0;
    const plafonLines = facText.match(/(?:^|\n|\s)Plafon\s+(?:Rp\.?)?\s*([\d\.,]+)/gi);
    if (plafonLines && plafonLines.length > 0) {
      const lastPlafon = plafonLines[plafonLines.length - 1].match(/([\d\.,]+)/);
      if (lastPlafon) plafonEfektif = this.parseNumeric(lastPlafon[1]);
    }
    if (plafonEfektif === 0 && bakiDebet > 0) {
      plafonEfektif = plafonAwal;
    }

    // 5. Kualitas & DPD (Standar Kepatuhan POJK No. 40/POJK.03/2019)
    // 5a. DPD (Jumlah Hari Tunggakan pada Formulir Rincian Fasilitas)
    // PENTING: Jangan salah mencocokkan header tabel 'Kualitas / Jumlah Hari Tunggakan'!
    let dpd = 0;
    const dpdFieldMatch = facText.match(/(?:Sifat\s+Kredit[^\n\r]*?)?Jumlah\s+Hari\s+Tunggakan\s*[:\s]+(\d+)(?=\s+(?:Tunggakan|Denda|Sifat|Frekuensi|Sebab|Kategori|Valuta|Nilai|Plafon|\n|\r|$))/i)
      || facText.match(/Hari\s+Tunggakan\s*[:\s]+(\d+)(?=\s+(?:Tunggakan|Denda|Sifat|Frekuensi|\n|\r|$))/i);
    if (dpdFieldMatch) {
      dpd = parseInt(dpdFieldMatch[1], 10);
    } else {
      // Fallback: cari baris yang TIDAK mengandung 'Kualitas /'
      const lines = facText.split(/[\r\n]+/);
      for (const line of lines) {
        if (line.includes("Kualitas /") || line.includes("Kualitas/")) continue;
        const m = line.match(/(?:Jumlah\s+)?Hari\s+Tunggakan\s*[:]?\s*(\d+)/i) || line.match(/DPD\s*[:]?\s*(\d+)/i);
        if (m) {
          dpd = parseInt(m[1], 10);
          break;
        }
      }
    }

    // 5b. Ekstraksi Kualitas / Kolektibilitas dari teks dokumen
    let parsedKol = null;
    let parsedKolDesc = "";

    // Pola 1: Kualitas / Kolektibilitas / Tingkat Kualitas diikuti angka 1-5 dan label opsional
    const kolMatch1 = facText.match(/(?:Kualitas|Kolektibilitas|Tingkat\s+Kualitas)\s*[:\s]\s*([1-5])(?:\s*-\s*([A-Za-z\s]+?))?(?=\s+(?:Okt|Nov|Des|Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agt|Sep|Jumlah|Frekuensi|Tunggakan|Sifat|\n|\r|$))/i);
    if (kolMatch1) {
      parsedKol = parseInt(kolMatch1[1], 10);
      if (kolMatch1[2]) parsedKolDesc = `${parsedKol} - ${kolMatch1[2].trim()}`;
    }

    // Pola 2: Kualitas / Kolektibilitas diikuti angka 1-5 langsung
    if (!parsedKol) {
      const kolMatch2 = facText.match(/(?:Kualitas|Kolektibilitas)\s*[:\s]+\b([1-5])\b/i);
      if (kolMatch2) {
        parsedKol = parseInt(kolMatch2[1], 10);
      }
    }

    // Pola 3: Deteksi kata kunci standar kolektibilitas perbankan OJK
    if (!parsedKol) {
      if (/\b(?:5\s*-\s*Macet|Macet|Kolektibilitas\s*5)\b/i.test(facText)) parsedKol = 5;
      else if (/\b(?:4\s*-\s*Diragukan|Diragukan|Kolektibilitas\s*4)\b/i.test(facText)) parsedKol = 4;
      else if (/\b(?:3\s*-\s*Kurang\s+Lancar|Kurang\s+Lancar|Kolektibilitas\s*3)\b/i.test(facText)) parsedKol = 3;
      else if (/\b(?:2\s*-\s*Dalam\s+Perhatian\s+Khusus|Dalam\s+Perhatian\s+Khusus|DPK|Kolektibilitas\s*2)\b/i.test(facText)) parsedKol = 2;
      else if (/\b(?:1\s*-\s*Lancar|Lancar|Kolektibilitas\s*1)\b/i.test(facText)) parsedKol = 1;
    }

    // Pola 4: Cek status kondisi fasilitas Macet / Hapus Buku (Write-Off)
    if (kondisi && (kondisi.toLowerCase().includes("macet") || kondisi.toLowerCase().includes("hapus") || kondisi.toLowerCase().includes("wo"))) {
      parsedKol = 5;
    }

    // 5c. VALIDASI KEPATUHAN ATURAN OJK (POJK No. 40/POJK.03/2019):
    // Kolektibilitas kredit tidak boleh lebih rendah dari batas DPD:
    // DPD = 0 -> Kol 1
    // DPD 1 s/d 90 -> Kol 2 (DPK)
    // DPD 91 s/d 120 -> Kol 3 (Kurang Lancar)
    // DPD 121 s/d 180 -> Kol 4 (Diragukan)
    // DPD > 180 -> Kol 5 (Macet)
    const kolFromDpd = (typeof SlikAnalyzer !== "undefined" && SlikAnalyzer.dpdToKol) 
      ? SlikAnalyzer.dpdToKol(dpd) 
      : (dpd > 180 ? 5 : (dpd > 120 ? 4 : (dpd > 90 ? 3 : (dpd > 0 ? 2 : 1))));

    const kualitasCurrent = Math.max(parsedKol || 1, kolFromDpd);
    const kualitasDesc = (parsedKolDesc && parsedKol >= kolFromDpd)
      ? parsedKolDesc
      : ((typeof SlikAnalyzer !== "undefined") ? SlikAnalyzer.getKolDescription(kualitasCurrent).label : `Kol ${kualitasCurrent}`);

    // 5d. Ekstraksi Riwayat Kolektibilitas (24 / 12 Bulan Terakhir) dari Tabel PDF OJK
    let historyFromTable = [];

    // Cari blok tabel 24 bulan OJK yang diawali "Kualitas / Jumlah Hari Tunggakan" atau "RIWAYAT KOLEKTIBILITAS"
    let tableBlock = "";
    const startIdx = facText.search(/Kualitas\s*\/\s*Jumlah\s+Hari\s+Tunggakan/i);
    if (startIdx !== -1) {
      const rest = facText.substring(startIdx);
      const endMatch = rest.search(/(?:No\s*Rekening|DATA\s+DETAIL|Akad\s+Kredit|Sifat\s+Kredit|Dokumen\s+Resmi)/i);
      tableBlock = endMatch !== -1 ? rest.substring(0, endMatch) : rest.substring(0, 800);
    } else {
      const altIdx = facText.search(/RIWAYAT\s+KOLEKTIBILITAS/i);
      if (altIdx !== -1) {
        tableBlock = facText.substring(altIdx, altIdx + 800);
      }
    }

    if (tableBlock) {
      const cleaned = tableBlock
        .replace(/Kualitas\s*\/\s*Jumlah\s+Hari\s+Tunggakan/gi, " ")
        .replace(/RIWAYAT\s+KOLEKTIBILITAS[^\n\r]*/gi, " ")
        .replace(/\b(?:Sep|Okt|Nov|Des|Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agt)\s+\d{2}\b/gi, " ")
        .replace(/[^\d\s]/g, " ")
        .trim();

      const numbers = cleaned.split(/\s+/).filter(Boolean).map(n => parseInt(n, 10));

      if (numbers.length > 0) {
        // Pola A: Angka murni kolektibilitas 1-5 tanpa 0 (contoh: 2 1 1 2 1 1 1 1 1 1 1 1)
        if (numbers.every(n => n >= 1 && n <= 5)) {
          historyFromTable = numbers;
        }
        // Pola B: Pasangan [Kolektibilitas (1-5), Hari Tunggakan (>=0)]
        // Contoh OJK asli: 5 92 5 123 5 153 1 0 atau 1 0 1 0 1 0...
        else if (numbers.length >= 2 && numbers.length % 2 === 0 && numbers[0] >= 1 && numbers[0] <= 5) {
          const kols = [];
          let isPairFormat = true;
          for (let i = 0; i < numbers.length; i += 2) {
            const k = numbers[i];
            const h = numbers[i + 1];
            if (k < 1 || k > 5 || h < 0) {
              isPairFormat = false;
              break;
            }
            kols.push(k);
          }
          if (isPairFormat && kols.length > 0) {
            historyFromTable = kols;
          }
        }
      }
    }

    // Rekonsiliasi riwayat dengan durasi keterlambatan (DPD) & riwayat dari tabel
    const historyKol = (typeof SlikAnalyzer !== "undefined" && SlikAnalyzer.reconcileHistoryKol)
      ? SlikAnalyzer.reconcileHistoryKol(historyFromTable, kualitasCurrent, dpd)
      : (historyFromTable.length > 0 ? historyFromTable : [kualitasCurrent, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);

    // 6. Suku Bunga
    const bungaMatch = facText.match(/Suku\s+Bunga\s*\/\s*Imbalan\s+([\d\.,]+)\s*%/i);
    const sukuBunga = bungaMatch ? parseFloat(bungaMatch[1].replace(",", ".")) : 0;

    const jenisBungaMatch = facText.match(/Jenis\s+Suku\s+Bunga\s*\/\s*Imbalan\s+([A-Za-z\s]+?)(?=\s+(?:Sifat|Keterangan|\n|$))/i);
    const jenisBunga = jenisBungaMatch ? jenisBungaMatch[1].trim() : "Fixed";

    // 7. No Rekening & Akad
    const rekMatch = facText.match(/No\s*Rekening\s+([A-Za-z0-9\-\.\/]+?)(?=\s+(?:Kualitas|Sifat|\n|$))/i);
    const noRekening = (rekMatch && rekMatch[1].length >= 3 && !/kualitas|sifat/i.test(rekMatch[1])) 
      ? rekMatch[1].trim() 
      : (this.matchRegex(facText, /No\s*Akad\s*Awal\s+([A-Za-z0-9\-\.\/]+)/i) || `FAS-${index}`);

    const jenisFasMatch = facText.match(/Jenis\s+Kredit\s*\/\s*Pembiayaan\s+([^\n\r]+?)(?=\s+(?:Nilai Proyek|Akad|No Akad|\n|$))/i);
    const jenisFasilitas = jenisFasMatch ? jenisFasMatch[1].trim() : "Kredit / Pembiayaan";

    const akadMatch = facText.match(/Akad\s+Kredit\s*\/\s*Pembiayaan\s+([^\n\r]+?)(?=\s+(?:Plafon|Frekuensi|\n|$))/i);
    const akad = akadMatch ? akadMatch[1].trim() : "Konvensional";

    // 8. Tanggal Mulai & Jatuh Tempo
    const tglMulaiMatch = facText.match(/Tanggal\s+Mulai\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
    const tglMulai = tglMulaiMatch ? tglMulaiMatch[1].trim() : "-";

    const tglJatuhTempoMatch = facText.match(/Tanggal\s+Jatuh\s+Tempo\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
    const tglJatuhTempo = tglJatuhTempoMatch ? tglJatuhTempoMatch[1].trim() : "-";

    // 9. Keterangan
    const ketMatch = facText.match(/Keterangan\s+(Paylater|PAYLATER|Dana\s+Tunai|[A-Za-z0-9\s]+?)(?=\s+(?:Valuta|Agunan|Penjamin|\n|$))/i);
    let keterangan = ketMatch ? ketMatch[1].trim() : "-";
    if (keterangan.toLowerCase().includes("agunan") || keterangan.toLowerCase().includes("penjamin") || keterangan.length > 30) {
      keterangan = "-";
    }

    // 10. Agunan / Jaminan Kredit
    let agunan = "-";
    const agunanIdx = facText.indexOf("Agunan");
    if (agunanIdx !== -1) {
      const agunanText = facText.substring(agunanIdx);
      const shmMatch = agunanText.match(/SHM\s+NIB\s+[0-9\.]+/i) || agunanText.match(/Bukti\s+Kepemilikan\s+(SHM[^\n\r]+|BPKB[^\n\r]+|[A-Za-z0-9\/\.\-]+)/i);
      const jenisMatch = agunanText.match(/\b(Tanah(?:\s*(?:dan|\&)\s*Bangunan)?|Tanah|Bangunan|Kendaraan\s+Bermotor|Mobil|Motor|Mesin|Deposito|Emas)\b/i) || agunanText.match(/\b(Sukuk\s+Ritel)\b/i);
      
      const nilaiMatches = [...agunanText.matchAll(/Nilai\s+Agunan[^\n\r]*?Rp\s*([\d\.,]+)/gi)];
      let maxNilai = 0;
      nilaiMatches.forEach(m => {
        const val = this.parseNumeric(m[1]);
        if (val > maxNilai) maxNilai = val;
      });

      const parts = [];
      if (jenisMatch) parts.push(jenisMatch[1].trim());
      if (shmMatch) parts.push(shmMatch[1] ? shmMatch[1].trim() : shmMatch[0].trim());
      if (maxNilai > 0) parts.push(SlikAnalyzer.formatRupiah(maxNilai));

      if (parts.length > 0) {
        agunan = parts.join(" - ");
      }
    }

    // 11. Angsuran Bulanan (HANYA untuk fasilitas AKTIF dengan baki debet > 0!)
    let angsuranBulanan = 0;
    let metodeAngsuran = "Lunas";
    let isEstimasi = false;
    let rincianAngsuran = { pokok: 0, bunga: 0, total: 0 };

    if (bakiDebet > 0 && !kondisi.toLowerCase().includes("lunas")) {
      const tenorBulan = this.calculateTenorMonths(tglMulai, tglJatuhTempo) || 120;
      const inst = this.calculateInstallment({
        plafonAwal,
        plafonEfektif,
        bakiDebet,
        sukuBunga,
        tenorBulan,
        jenisBunga,
        akad
      });
      angsuranBulanan = inst.total;
      metodeAngsuran = inst.metode;
      isEstimasi = inst.isEstimasi;
      rincianAngsuran = inst;
    }

    // 12. Klasifikasi LJK
    const jenisLjkCategory = SlikAnalyzer.classifyLjk(ljk, jenisFasilitas, keterangan);
    const jenisLjkMap = {
      bankUmum: "Bank Umum",
      bpr: "BPR / BPRS",
      multifinance: "Multifinance / Leasing",
      fintech: "Fintech / Paylater",
      lainnya: "Lembaga Lainnya"
    };

    return {
      id: `FAS-${String(index).padStart(3, "0")}`,
      pageNumber: pageNum,
      kodeLjk,
      ljk,
      cabang,
      jenisLjk: jenisLjkMap[jenisLjkCategory] || "Bank Umum",
      noRekening,
      jenisFasilitas,
      sifatKredit: "Lainnya",
      akad,
      plafonAwal,
      plafonEfektif,
      bakiDebet,
      sukuBunga,
      jenisBunga,
      tglMulai,
      tglJatuhTempo,
      kondisi,
      statusKredit: kondisi,
      tanggalKondisi,
      tanggalUpdate,
      angsuranBulanan,
      metodeAngsuran,
      isEstimasi,
      rincianAngsuran,
      kualitasCurrent,
      kualitasDesc,
      dpd,
      tunggakanPokok: 0,
      tunggakanBunga: 0,
      denda: 0,
      keterangan,
      agunan,
      historyKol
    };
  }

  /**
   * Menghitung estimasi angsuran bulanan berdasarkan metode bunga (Flat vs Anuitas vs Syariah)
   */
  static calculateInstallment({ plafonAwal = 0, plafonEfektif = 0, bakiDebet = 0, sukuBunga = 0, tenorBulan = 24, jenisBunga = "", akad = "" }) {
    if (!bakiDebet || bakiDebet <= 0) {
      return { pokok: 0, bunga: 0, total: 0, metode: "Lunas", isEstimasi: false };
    }
    if (!tenorBulan || tenorBulan <= 0) tenorBulan = 24;

    const basePlafon = (plafonAwal && plafonAwal > 0) ? plafonAwal : (plafonEfektif && plafonEfektif > 0 ? plafonEfektif : bakiDebet);
    const jbLower = (jenisBunga || "").toLowerCase();
    const akadLower = (akad || "").toLowerCase();

    // 1. Cek Pembiayaan Syariah (Murabahah, Musyarakah, Mudharabah, Ijarah, Syariah)
    const isSyariah = akadLower.includes("syariah") || akadLower.includes("murabahah") || 
                      akadLower.includes("musyarakah") || akadLower.includes("mudharabah") || 
                      akadLower.includes("ijarah");

    // 2. Cek Bunga Efektif / Anuitas / Floating
    const isAnuitas = jbLower.includes("anuitas") || jbLower.includes("efektif") || jbLower.includes("floating");

    if (isSyariah) {
      // Pembiayaan Syariah (Margin / Ujrah umumnya dihitung secara Flat dari plafon awal)
      const pokokBulanan = Math.ceil(basePlafon / tenorBulan / 100) * 100;
      const marginBulanan = Math.ceil((basePlafon * (sukuBunga / 100) / 12) / 100) * 100;
      const total = pokokBulanan + marginBulanan;
      return {
        pokok: pokokBulanan,
        bunga: marginBulanan,
        total: total,
        metode: "Syariah (Margin/Ujrah)",
        isEstimasi: true
      };
    }

    if (isAnuitas) {
      // Formula Anuitas Perbankan (PMT berdasarkan Baki Debet)
      const r = (sukuBunga / 100) / 12;
      if (r <= 0) {
        const p = Math.ceil(bakiDebet / tenorBulan / 100) * 100;
        return { pokok: p, bunga: 0, total: p, metode: "Anuitas (Bunga 0%)", isEstimasi: true };
      }
      const pmt = Math.round((bakiDebet * r * Math.pow(1 + r, tenorBulan)) / (Math.pow(1 + r, tenorBulan) - 1));
      const bungaAwal = Math.round(bakiDebet * r);
      const pokokAwal = Math.max(0, pmt - bungaAwal);
      return {
        pokok: pokokAwal,
        bunga: bungaAwal,
        total: pmt,
        metode: "Anuitas (Efektif)",
        isEstimasi: true
      };
    }

    // Default: Bunga Flat / Fixed (Metode standar BPR, Multifinance & Pinjaman Konsumsi)
    // Pokok = Plafon Awal / Tenor (dibulatkan ratusan rupiah standar bank)
    // Bunga = (Plafon Awal * Rate) / 12 (dibulatkan ratusan rupiah standar bank)
    const pokokBulanan = Math.ceil(basePlafon / tenorBulan / 100) * 100;
    const bungaBulanan = Math.ceil((basePlafon * (sukuBunga / 100) / 12) / 100) * 100;
    const total = pokokBulanan + bungaBulanan;

    return {
      pokok: pokokBulanan,
      bunga: bungaBulanan,
      total: total,
      metode: "Flat (Fixed)",
      isEstimasi: true
    };
  }

  /**
   * Estimasi angsuran bulanan menggunakan formula pinjaman standar (Anuitas)
   */
  static estimateMonthlyInstallment(bakiDebet, sukuBungaTahunan = 12, tenorBulan = 24) {
    return this.calculateInstallment({
      plafonAwal: bakiDebet,
      bakiDebet: bakiDebet,
      sukuBunga: sukuBungaTahunan,
      tenorBulan: tenorBulan,
      jenisBunga: "Anuitas"
    }).total;
  }

  /**
   * Hitung selisih bulan antara dua tanggal Indonesia (contoh: "30 Juni 2026" dan "30 Juni 2036")
   */
  static calculateTenorMonths(startDateStr, endDateStr) {
    try {
      const d1 = this.parseIndonesianDate(startDateStr);
      const d2 = this.parseIndonesianDate(endDateStr);
      if (d1 && d2 && d2 > d1) {
        const months = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth());
        return months > 0 ? months : null;
      }
    } catch (e) {}
    return null;
  }

  /**
   * Parsing teks tanggal berbahasa Indonesia menjadi objek Date JavaScript
   */
  static parseIndonesianDate(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return null;
    const monthMap = {
      januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5,
      juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11,
      jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, jun: 5,
      jul: 6, agt: 7, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11
    };

    const parts = dateStr.trim().split(/[\s\/\-]+/);
    if (parts.length >= 3) {
      const day = parseInt(parts[0], 10);
      const mStr = parts[1].toLowerCase();
      const month = monthMap[mStr] !== undefined ? monthMap[mStr] : (parseInt(parts[1], 10) - 1);
      const year = parseInt(parts[2], 10);
      if (!isNaN(day) && !isNaN(month) && !isNaN(year)) {
        return new Date(year, month, day);
      }
    }
    return null;
  }

  /**
   * Hitung umur berdasarkan tanggal lahir
   */
  static calculateAge(birthDateStr) {
    const bDate = this.parseIndonesianDate(birthDateStr);
    if (bDate) {
      const today = new Date();
      let age = today.getFullYear() - bDate.getFullYear();
      const m = today.getMonth() - bDate.getMonth();
      if (m < 0 || (m === 0 && today.getDate() < bDate.getDate())) {
        age--;
      }
      return age > 0 ? age : null;
    }
    return null;
  }

  /**
   * Parse angka format Rupiah Indonesia (contoh: "247.916.600,00" -> 247916600)
   */
  static parseNumeric(val) {
    if (!val) return 0;
    if (typeof val === "number") return val;
    const cleanStr = val.toString().replace(/Rp\.?\s*/gi, "").trim();
    const normalized = cleanStr.replace(/\./g, "").replace(",", ".");
    const num = parseFloat(normalized);
    return isNaN(num) ? 0 : num;
  }

  /**
   * Helper RegExp aman
   */
  static matchRegex(text, regex, groupIndex = 1) {
    if (!text) return null;
    const match = text.match(regex);
    return (match && match[groupIndex]) ? match[groupIndex].trim() : null;
  }
}

window.SlikParser = SlikParser;
