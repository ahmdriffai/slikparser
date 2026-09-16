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
   * Ekstraksi Informasi Metadata Dokumen SLIK
   */
  static extractMetadata(fullText, firstPageText) {
    return {
      nomorLaporan: this.matchRegex(fullText, /Nomor\s+Laporan\s*[:]?\s*([0-9A-Z\/\-]+)/i) || "-",
      tanggalPermintaan: this.matchRegex(fullText, /Tanggal\s+Permintaan\s*[:]?\s*([0-9A-Za-z\s:]+?)(?=\||Kode Ref|$|\n)/i) || new Date().toLocaleDateString("id-ID"),
      kodeRefPengguna: this.matchRegex(fullText, /Kode\s+Ref(?:\.|\s)+Pengguna\s*[:]?\s*([0-9A-Za-z\/\-]+)/i) || "-",
      posisiDataTerakhir: this.matchRegex(fullText, /Posisi\s+Data\s+Terakhir\s*[:]?\s*([0-9A-Za-z\s]+?)(?=\||LJK|Peruntukan|Tanggal|$|\n)/i) || "Terbaru",
      operator: this.matchRegex(fullText, /Operat\s*or\s*[:]?\s*([A-Za-z\s]+?)(?=\||Tanggal|$|\n)/i) || "Internal BPR",
      tujuan: "01 - Penilaian Kelayakan Debitur Baru"
    };
  }

  /**
   * Ekstraksi Data Pokok Calon Debitur
   */
  static extractDebitur(debText, fullText) {
    // 1. NIK
    const nikMatch = debText.match(/\b([1-9]\d{15})\b/);
    const nik = nikMatch ? nikMatch[1] : "-";

    // 2. Nama Debitur: cari teks nama sebelum NIK atau setelah 'Nama Sesuai Identitas'
    let nama = "-";
    const blockMatch = debText.match(/Nama\s+Sesuai\s+Identitas([\s\S]+?)(?:Jenis\s+Kelamin|Tempat\s*\/\s*Tgl|Pekerjaan)/i);
    if (blockMatch) {
      const cleaned = blockMatch[1]
        .replace(/Identitas/gi, "")
        .replace(/NIK\s*[:\/]?\s*\d{16}/gi, "")
        .replace(/\b[1-9]\d{15}\b/g, "")
        .replace(/[\:\-\/]/g, " ")
        .replace(/[\r\n]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (cleaned.length > 2) {
        nama = cleaned;
      }
    }

    if (nama === "-" || nama.length < 3) {
      const explicitName = debText.match(/Nama\s+Sesuai\s+Identitas\s*[:]?\s+([A-Za-z\.\,\'\-]+(?:\s+(?!Identitas\b|NIK\b|LAKI-LAKI\b|PEREMPUAN\b)[A-Za-z\.\,\'\-]+)*)/i);
      if (explicitName && explicitName[1].trim().length > 2) {
        nama = explicitName[1].trim();
      } else {
        const nameMatch = debText.match(/([A-Z\s]{3,40}?)\s+NIK\s*\/\s*\d{16}/);
        if (nameMatch) {
          nama = nameMatch[1].replace(/Nama Sesuai Identitas|Identitas|Pekerjaan|Alamat/gi, "").trim();
        } else {
          const altName = debText.match(/Nama\s+Sesuai\s+Identitas\s*[:]?\s*([A-Za-z\s]+?)(?=\s+NIK|\s+Identitas|\n|\r|$)/i);
          if (altName) nama = altName[1].trim();
        }
      }
    }

    // 3. Tempat & Tanggal Lahir (Format: "[Tempat] / [Tanggal]")
    let tempatLahir = "-";
    let tanggalLahir = "-";
    const birthMatch = debText.match(/Tempat\s*\/\s*Tgl\s*Lahir\s*[:]?\s*([A-Za-z\s]+?)\s*\/\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i)
      || debText.match(/([A-Z\s]{3,25})\s*\/\s*(\d{1,2}\s+[A-Za-z]+\s+(?:19\d{2}|200\d))/);
    if (birthMatch) {
      tempatLahir = birthMatch[1].replace(/NPWP|LAKI-LAKI|PEREMPUAN|Tempat|Lahir/gi, "").trim();
      tanggalLahir = birthMatch[2].trim();
    } else {
      const tglMatch = debText.match(/(\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+(?:19\d{2}|200\d))/i);
      if (tglMatch) tanggalLahir = tglMatch[1].trim();
    }

    // Hitung Usia riil debitur
    const usia = this.calculateAge(tanggalLahir) || 0;

    // 4. Jenis Kelamin
    const jenisKelamin = /LAKI-LAKI/i.test(debText) ? "Laki-laki" : (/PEREMPUAN/i.test(debText) ? "Perempuan" : "-");

    // 5. NPWP
    const npwpMatch = debText.match(/NPWP\s*[:\/]?\s*([0-9\.\-]{15,20})/i) || debText.match(/(?:LAKI-LAKI|PEREMPUAN)\s*\/\s*(\d{15,16})/i);
    const npwp = npwpMatch ? npwpMatch[1] : "-";

    // 6. Pekerjaan & Tempat Kerja
    let pekerjaan = "Wiraswasta";
    if (debText.includes("Eksekutif")) pekerjaan = "Eksekutif";
    else if (debText.includes("Pegawai Pemerintahan") || debText.includes("PNS")) pekerjaan = "Pegawai Pemerintahan";
    else if (debText.includes("Karyawan Swasta") || debText.includes("Pegawai Swasta")) pekerjaan = "Pegawai Swasta";
    else if (debText.includes("Wiraswasta") || debText.includes("Pengusaha")) pekerjaan = "Wiraswasta";
    else if (debText.includes("Profesional")) pekerjaan = "Profesional";

    let tempatBekerja = "-";
    const tempatMatch = debText.match(/Tempat\s+Bekerja\s*[:]?\s*([^\n\r]+?)(?=\s+Bidang Usaha|\s+Status|\n|\r|$)/i);
    if (tempatMatch) {
      tempatBekerja = tempatMatch[1].replace(/\b(?:Perantara|Moneter|Tanpa\s+Gelar|Nama|Sesuai|Identitas|Jenis\s+Kelamin).*$/gi, "").trim();
    }

    // 7. Alamat Domisili
    let alamat = "-";
    let kelurahan = "-";
    let kecamatan = "-";
    let kota = "-";
    let kodePos = "-";

    const addrMatch = debText.match(/Alamat(?:\s+Sesuai\s+KTP|\s+Domisili)?\s*[:]?\s*([^\n\r]+?)(?=\s+Kelurahan|\s+Kecamatan|\n|\r|$)/i);
    if (addrMatch) alamat = addrMatch[1].trim();

    const kelMatch = debText.match(/Kelurahan\s*[:]?\s*([A-Za-z0-9\s]+?)(?=\s+Kecamatan|\n|\r|$)/i);
    if (kelMatch) kelurahan = kelMatch[1].trim();

    const kecMatch = debText.match(/Kecamatan\s*[:]?\s*([A-Za-z0-9\s]+?)(?=\s+Kabupaten|\s+Kota|\n|\r|$)/i);
    if (kecMatch) kecamatan = kecMatch[1].trim();

    const kotaMatch = debText.match(/(?:Kabupaten\s*\/\s*Kota|Kab\.|Kota)\s*[:]?\s*([A-Za-z0-9\s\.]+?)(?=\s+Kode Pos|\s+\d{5}|\n|\r|$)/i);
    if (kotaMatch) kota = kotaMatch[1].trim();

    const posMatch = debText.match(/Kode\s+Pos\s*[:]?\s*(\d{5})/i) || debText.match(/(?:Kabupaten|Kota|Kab\.)[^\n\r]*?\b(\d{5})\b/i);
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

    // 5. Kualitas & DPD
    const kolMatch = facText.match(/Kualitas\s+([1-5])\s*-\s*([A-Za-z\s]+?)(?=\s+(?:Okt|Nov|Des|Jan|Feb|Mar|Apr|Mei|Jun|Jul|Agt|Jumlah|Frekuensi|\n|$))/i);
    const kualitasCurrent = kolMatch ? parseInt(kolMatch[1], 10) : 1;
    const kualitasDesc = kolMatch ? `${kolMatch[1]} - ${kolMatch[2].trim()}` : SlikAnalyzer.getKolDescription(kualitasCurrent).label;

    const dpdMatch = facText.match(/Jumlah\s+Hari\s+Tunggakan\s+(\d+)/i);
    const dpd = dpdMatch ? parseInt(dpdMatch[1], 10) : 0;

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
      historyKol: [kualitasCurrent, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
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
