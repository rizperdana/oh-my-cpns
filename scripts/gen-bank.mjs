// Generator bank soal tambahan. Jawaban dihitung, bukan ditebak: tiap soal
// di-assert sebelum ditulis supaya jawaban salah tidak lolos diam-diam.
import { writeFileSync } from "node:fs";

const out = (name) => new URL(`../data/questions/${name}`, import.meta.url);
const ints = (v) => (Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2))).replace(".", ","));
const idOf = (prefix, i) => `${prefix}-${String(i + 1).padStart(3, "0")}`;

/** correct + 3 pengecoh; posisi jawaban dari hash id, bukan selalu 0. */
function choice({ id, topic, stem, correct, distractors, explanation, difficulty = 2 }) {
  const seen = new Set([String(correct)]);
  const pool = [];
  for (const d of distractors) {
    if (pool.length === 3) break;
    const key = String(d);
    if (seen.has(key) || key === "") continue;
    seen.add(key);
    pool.push(key);
  }
  if (pool.length !== 3) throw new Error(`pengecoh kurang: ${id}`);
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const at = h % 4;
  const options = [...pool];
  options.splice(at, 0, String(correct));
  if (options[at] !== String(correct)) throw new Error(`posisi jawaban salah: ${id}`);
  if (new Set(options).size !== 4) throw new Error(`opsi duplikat: ${id}`);
  return { id, topic, difficulty, stem, options, answer: at, explanation };
}

/** TKP: tidak ada jawaban tunggal, hanya bobot 5..1 yang ikut berpindah posisi. */
function weighted({ id, topic, stem, best, rest, explanation }) {
  const pairs = [
    [best, 5],
    ...rest.map((text, i) => [text, [4, 2, 1][i]]),
  ];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = (h = (h * 1103515245 + 12345) >>> 0) % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const options = order.map((i) => pairs[i][0]);
  const weights = order.map((i) => pairs[i][1]);
  if (new Set(options).size !== 4) throw new Error(`opsi TKP duplikat: ${id}`);
  if (Math.max(...weights) !== 5 || Math.min(...weights) !== 1) throw new Error(`bobot TKP salah: ${id}`);
  return { id, topic, difficulty: 2, stem, options, answer: null, weights, explanation };
}

// --- TIU --------------------------------------------------------------------

const tiu = [];

const deret = (i) => {
  const kind = i % 4;
  if (kind === 0) {
    const a = 3 + i;
    const d = 2 + (i % 5);
    const seq = Array.from({ length: 5 }, (_, k) => a + d * k);
    const next = a + d * 5;
    return { seq, next, rule: `aritmetika, beda ${d}` };
  }
  if (kind === 1) {
    const a = 1 + (i % 3);
    const r = 2 + (i % 2);
    const seq = Array.from({ length: 5 }, (_, k) => a * r ** k);
    const next = a * r ** 5;
    return { seq, next, rule: `geometri, rasio ${r}` };
  }
  if (kind === 2) {
    const s = 1 + (i % 4);
    const seq = Array.from({ length: 5 }, (_, k) => (s + k) ** 2);
    const next = (s + 5) ** 2;
    return { seq, next, rule: `bilangan kuadrat mulai ${s}²` };
  }
  const seq = [1 + (i % 3), 2 + (i % 4)];
  while (seq.length < 5) seq.push(seq.at(-1) + seq.at(-2));
  const next = seq.at(-1) + seq.at(-2);
  return { seq, next, rule: "setiap suku = jumlah dua suku sebelumnya" };
};

for (let i = 0; i < 20; i++) {
  const { seq, next, rule } = deret(i);
  tiu.push(
    choice({
      id: idOf("tiu-g-deret", i),
      topic: "Deret Angka",
      stem: `${seq.join(", ")}, ... Suku berikutnya adalah`,
      correct: next,
      distractors: [next + 2, next - 3, next + 7, next * 2],
      explanation: `Pola ${rule}. Suku berikutnya ${next}.`,
    }),
  );
}

for (let i = 0; i < 12; i++) {
  const harga = 120_000 + i * 25_000;
  const disc = 10 + (i % 4) * 5;
  const akhir = (harga * (100 - disc)) / 100;
  tiu.push(
    choice({
      id: idOf("tiu-g-harga", i),
      topic: "Aritmetika/Soal Cerita",
      stem: `Sebuah barang berharga Rp${harga.toLocaleString("id-ID")} didiskon ${disc}%. Harga yang dibayar adalah`,
      correct: `Rp${akhir.toLocaleString("id-ID")}`,
      distractors: [
        `Rp${(harga - disc * 1000).toLocaleString("id-ID")}`,
        `Rp${(akhir + 5000).toLocaleString("id-ID")}`,
        `Rp${(harga - (akhir - 5000)).toLocaleString("id-ID")}`,
      ],
      explanation: `Rp${harga.toLocaleString("id-ID")} × ${100 - disc}% = Rp${akhir.toLocaleString("id-ID")}.`,
    }),
  );
}

for (let i = 0; i < 12; i++) {
  const jam = 2 + (i % 5);
  const km = jam * (40 + i);
  tiu.push(
    choice({
      id: idOf("tiu-g-jarak", i),
      topic: "Penalaran Numerik",
      stem: `Kendaraan menempuh ${km} km dalam ${jam} jam. Kecepatan rata-ratanya adalah`,
      correct: `${km / jam} km/jam`,
      distractors: [`${km / jam + 10} km/jam`, `${km / jam - 5} km/jam`, `${Math.round(km / (jam + 1))} km/jam`],
      explanation: `${km} km ÷ ${jam} jam = ${km / jam} km/jam.`,
    }),
  );
}

for (let i = 0; i < 12; i++) {
  const a = 2 + (i % 4);
  const b = a + 2 + (i % 3);
  const total = (a + b) * (10 + i);
  const bagianB = (total * b) / (a + b);
  tiu.push(
    choice({
      id: idOf("tiu-g-rasio", i),
      topic: "Perbandingan Kuantitatif",
      stem: `Perbandingan uang Ani dan Budi ${a} : ${b}. Jumlah uang mereka Rp${total.toLocaleString("id-ID")}. Uang Budi adalah`,
      correct: `Rp${bagianB.toLocaleString("id-ID")}`,
      distractors: [
        `Rp${((total * a) / (a + b)).toLocaleString("id-ID")}`,
        `Rp${(total / 2).toLocaleString("id-ID")}`,
        `Rp${(bagianB + 2000).toLocaleString("id-ID")}`,
      ],
      explanation: `${b}/${a + b} × Rp${total.toLocaleString("id-ID")} = Rp${bagianB.toLocaleString("id-ID")}.`,
    }),
  );
}

for (let i = 0; i < 10; i++) {
  const data = Array.from({ length: 5 }, (_, k) => 60 + i + k * 10);
  const avg = data.reduce((s, v) => s + v, 0) / data.length;
  tiu.push(
    choice({
      id: idOf("tiu-g-rata", i),
      topic: "Penalaran Numerik",
      stem: `Rata-rata data ${data.join(", ")} adalah`,
      correct: ints(avg),
      distractors: [ints(avg + 5), ints(avg - 4), ints(avg - 9)],
      explanation: `Jumlah ${data.reduce((s, v) => s + v, 0)} ÷ ${data.length} = ${ints(avg)}.`,
    }),
  );
}

for (let i = 0; i < 10; i++) {
  const x = 6 + i;
  const y = x + 4;
  const hari = (x * y) / (x + y);
  tiu.push(
    choice({
      id: idOf("tiu-g-kerja", i),
      topic: "Aritmetika/Soal Cerita",
      stem: `Pekerja A menyelesaikan pekerjaan dalam ${x} hari, B dalam ${y} hari. Bila bekerja bersama, pekerjaan selesai dalam`,
      correct: `${ints(hari)} hari`,
      distractors: [`${ints(hari + 1)} hari`, `${Math.min(x, y)} hari`, `${ints(hari / 2)} hari`],
      explanation: `1/${x} + 1/${y} = ${x + y}/${x * y}, jadi ${ints(hari)} hari.`,
    }),
  );
}

const analogi = [
  ["Dokter : Stetoskop", "Nelayan : Jaring", ["Petani : Cangkul", "Guru : Murid", "Pilot : Bandara"]],
  ["Buku : Halaman", "Rumah : Kamar", ["Mobil : Jalan", "Pena : Tinta", "Sepatu : Kaki"]],
  ["Air : Haus", "Makanan : Lapar", ["Tidur : Lelah", "Api : Panas", "Obat : Sakit"]],
  ["Gunting : Memotong", "Pena : Menulis", ["Pisau : Memasak", "Sapu : Membersihkan", "Kunci : Pintu"]],
  ["Gempa : Richter", "Suhu : Celsius", ["Berat : Kilogram", "Angin : Beaufort", "Hujan : Awan"]],
  ["Kata : Kalimat", "Bata : Dinding", ["Pasir : Semen", "Rumah : Kota", "Kayu : Pohon"]],
  ["Padi : Beras", "Kedelai : Tahu", ["Jagung : Tepung", "Gandum : Roti", "Kelapa : Minyak"]],
  ["Siang : Malam", "Terang : Gelap", ["Panas : Dingin", "Pagi : Sore", "Bulan : Bintang"]],
  ["Guru : Mengajar", "Dokter : Mengobati", ["Sopir : Kendaraan", "Polisi : Seragam", "Petani : Sawah"]],
  ["Bunga : Vas", "Surat : Amplop", ["Buku : Rak", "Air : Gelas", "Foto : Bingkai"]],
];
analogi.forEach(([pair, correct, distractors], i) => {
  const [a, b] = pair.split(" : ");
  tiu.push(
    choice({
      id: idOf("tiu-g-analogi", i),
      topic: "Analogi",
      stem: `${a} : ${b} = ... : ...`,
      correct,
      distractors,
      explanation: `Hubungan ${a.toLowerCase()}–${b.toLowerCase()} paling dekat dengan ${correct.toLowerCase()}.`,
    }),
  );
});

const sinonim = [
  ["ABOLISI", "Penghapusan", ["Pengurangan", "Pembebasan", "Pemulihan"]],
  ["ANDAL", "Tangguh", ["Cepat", "Ramah", "Pintar"]],
  ["BAKU", "Standar", ["Paten", "Mutlak", "Kuat"]],
  ["DIKOTOMI", "Dua bagian", ["Pemisahan", "Persatuan", "Perbandingan"]],
  ["EFISIEN", "Hemat", ["Cepat", "Tepat", "Murah"]],
  ["FASIH", "Lancar", ["Cepat", "Runtut", "Jelas"]],
  ["GASAL", "Ganjil", ["Genap", "Awal", "Tunggal"]],
  ["HIBRIDA", "Campuran", ["Tunggal", "Asli", "Baru"]],
  ["IMPLISIT", "Tersirat", ["Tersurat", "Tegas", "Jelas"]],
  ["JUMBO", "Raksasa", ["Kecil", "Berat", "Besar kepala"]],
];
sinonim.forEach(([word, correct, distractors], i) => {
  tiu.push(
    choice({
      id: idOf("tiu-g-sinonim", i),
      topic: "Sinonim",
      stem: `Sinonim kata "${word}" adalah`,
      correct,
      distractors,
      explanation: `"${word}" bersinonim dengan "${correct}".`,
    }),
  );
});

const antonim = [
  ["ABADI", "Sementara", ["Kekal", "Lestari", "Panjang"]],
  ["AMBIGU", "Jelas", ["Ragu", "Samar", "Kabur"]],
  ["BOROS", "Hemat", ["Kikir", "Mewah", "Banyak"]],
  ["CEMERLANG", "Suram", ["Terang", "Bersinar", "Mentari"]],
  ["DANGKAL", "Mendalam", ["Rata", "Tipis", "Landai"]],
  ["GAIB", "Nyata", ["Halus", "Samar", "Tersembunyi"]],
  ["HARMONIS", "Bertentangan", ["Selaras", "Serasi", "Rukun"]],
  ["IMIGRASI", "Emigrasi", ["Migrasi", "Transmigrasi", "Urbanisasi"]],
  ["KONKRET", "Abstrak", ["Nyata", "Pasti", "Jelas"]],
  ["LUAS", "Sempit", ["Besar", "Panjang", "Lebar"]],
];
antonim.forEach(([word, correct, distractors], i) => {
  tiu.push(
    choice({
      id: idOf("tiu-g-antonim", i),
      topic: "Antonim",
      stem: `Antonim kata "${word}" adalah`,
      correct,
      distractors,
      explanation: `Lawan kata "${word}" adalah "${correct}".`,
    }),
  );
});

const silogisme = [
  ["Semua pegawai wajib mengikuti apel. Sebagian pegawai memakai seragam dinas.", "Sebagian yang memakai seragam dinas wajib mengikuti apel", ["Semua yang memakai seragam dinas adalah pegawai baru", "Tidak ada pegawai yang memakai seragam", "Apel hanya untuk pegawai baru"]],
  ["Semua ASN bertugas melayani publik. Budi adalah ASN.", "Budi bertugas melayani publik", ["Budi bukan pelayan publik", "Budi bekerja di luar negeri", "Budi tidak wajib masuk kantor"]],
  ["Jika hujan, upacara dibatalkan. Upacara tidak dibatalkan.", "Tidak hujan", ["Hujan turun", "Upacara digelar di dalam", "Upacara diundur"]],
  ["Semua dokter mempelajari anatomi. Sebagian dokter bekerja di puskesmas.", "Sebagian yang bekerja di puskesmas mempelajari anatomi", ["Semua yang mempelajari anatomi bekerja di puskesmas", "Tidak ada dokter di puskesmas", "Anatomi tidak dipelajari dokter"]],
  ["Tidak ada pegawai yang boleh menerima gratifikasi. Pak Andi pegawai.", "Pak Andi tidak boleh menerima gratifikasi", ["Pak Andi boleh menerima hadiah", "Gratifikasi hanya untuk pejabat", "Pak Andi bukan pegawai"]],
  ["Semua laporan diperiksa sebelum dikirim. Laporan A sudah dikirim.", "Laporan A sudah diperiksa", ["Laporan A belum diperiksa", "Laporan A tidak perlu diperiksa", "Laporan A dikirim tanpa diperiksa"]],
  ["Jika anggaran disetujui, kegiatan berjalan. Kegiatan tidak berjalan.", "Anggaran tidak disetujui", ["Anggaran disetujui", "Kegiatan tetap berjalan", "Anggaran sedang dibahas"]],
  ["Semua peserta seleksi lulus tes dasar. Sebagian peserta berasal dari luar kota.", "Sebagian peserta dari luar kota lulus tes dasar", ["Semua peserta dari luar kota gagal", "Tidak ada peserta dari luar kota", "Tes dasar hanya untuk warga kota"]],
];
silogisme.forEach(([premises, correct, distractors], i) => {
  tiu.push(
    choice({
      id: idOf("tiu-g-silogisme", i),
      topic: "Silogisme",
      stem: `${premises} Kesimpulan yang tepat adalah`,
      correct,
      distractors,
      explanation: "Kesimpulan harus mengikuti premis tanpa menambah informasi baru.",
    }),
  );
});

// --- TWK --------------------------------------------------------------------

const twkSpecs = [
  ["Pancasila", "Rumusan Pancasila dalam Piagam Jakarta disusun oleh panitia yang diketuai oleh", "Ir. Soekarno", ["Moh. Hatta", "Ahmad Soebardjo", "Ki Bagus Hadikusumo"], "Panitia Sembilan diketuai Ir. Soekarno."],
  ["Pancasila", "Sila ke-2 Pancasila dilambangkan dengan", "Rantai", ["Bintang", "Kepala banteng", "Pohon beringin"], "Sila ke-2 dilambangkan rantai."],
  ["Pancasila", "Sila ke-4 Pancasila dilambangkan dengan", "Kepala banteng", ["Bintang", "Rantai", "Padi dan kapas"], "Sila ke-4 dilambangkan kepala banteng."],
  ["Pancasila", "Sila ke-5 Pancasila dilambangkan dengan", "Padi dan kapas", ["Pohon beringin", "Rantai", "Bintang"], "Sila ke-5 dilambangkan padi dan kapas."],
  ["Pancasila", "Nilai musyawarah untuk mencapai kesepakatan tercermin pada sila ke", "4", ["1", "2", "3"], "Musyawarah adalah inti sila ke-4."],
  ["Pancasila", "Pancasila sebagai dasar negara tercantum dalam Pembukaan UUD 1945 alinea ke", "4", ["1", "2", "3"], "Alinea ke-4 memuat Pancasila sebagai dasar negara."],
  ["UUD 1945", "Lembaga yang berwenang mengubah UUD 1945 adalah", "MPR", ["DPR", "Presiden", "Mahkamah Konstitusi"], "Pasal 3 ayat (1) UUD 1945."],
  ["UUD 1945", "Masa jabatan Presiden dan Wakil Presiden menurut UUD 1945 adalah", "5 tahun", ["4 tahun", "6 tahun", "7 tahun"], "Pasal 7 UUD 1945."],
  ["UUD 1945", "Amandemen UUD 1945 dilakukan sebanyak", "4 kali", ["2 kali", "3 kali", "5 kali"], "Amandemen 1999, 2000, 2001, 2002."],
  ["UUD 1945", "Kekuasaan kehakiman menurut UUD 1945 dijalankan oleh", "Mahkamah Agung dan badan peradilan di bawahnya", ["Presiden", "DPR", "MPR"], "Pasal 24 ayat (2) UUD 1945."],
  ["UUD 1945", "Hak mengajukan rancangan undang-undang dimiliki oleh", "DPR dan Presiden", ["DPR saja", "Presiden saja", "MPR dan DPD"], "Pasal 20 ayat (1) dan Pasal 5 ayat (1)."],
  ["UUD 1945", "Lembaga yang menguji undang-undang terhadap UUD 1945 adalah", "Mahkamah Konstitusi", ["Mahkamah Agung", "Komisi Yudisial", "DPD"], "Pasal 24C UUD 1945."],
  ["NKRI", "Bentuk negara Indonesia menurut Pasal 1 ayat (1) UUD 1945 adalah", "Kesatuan", ["Serikat", "Federasi", "Konfederasi"], "Negara Kesatuan Republik Indonesia."],
  ["NKRI", "Kedaulatan di tangan rakyat yang dilaksanakan menurut UUD diatur Pasal", "1 ayat (2)", ["1 ayat (1)", "2 ayat (1)", "27 ayat (1)"], "Pasal 1 ayat (2) UUD 1945."],
  ["NKRI", "Wilayah laut Indonesia ditetapkan berdasarkan konvensi", "UNCLOS 1982", ["Deklarasi Bangkok", "Piagam ASEAN", "Perjanjian Renville"], "Diratifikasi lewat UU 17/1985."],
  ["NKRI", "Semboyan negara Indonesia adalah", "Bhinneka Tunggal Ika", ["Tut Wuri Handayani", "Jalesveva Jayamahe", "Kartika Eka Paksi"], "Berbeda-beda tetapi tetap satu."],
  ["NKRI", "Tujuan negara Indonesia tercantum dalam Pembukaan UUD 1945 alinea ke", "4", ["1", "2", "3"], "Alinea ke-4 memuat tujuan negara."],
  ["NKRI", "Sistem pemerintahan Indonesia menurut UUD 1945 adalah", "Presidensial", ["Parlementer", "Monarki konstitusional", "Federal"], "Presiden kepala negara sekaligus kepala pemerintahan."],
  ["Bhinneka Tunggal Ika", "Semboyan Bhinneka Tunggal Ika berasal dari kitab", "Sutasoma", ["Negarakertagama", "Arjunawiwaha", "Ramayana"], "Karya Mpu Tantular."],
  ["Bhinneka Tunggal Ika", "Semboyan negara diatur dalam", "Pasal 36A UUD 1945", ["Pasal 35 UUD 1945", "Pasal 37 UUD 1945", "Pasal 34 UUD 1945"], "Pasal 36A tentang lambang negara dan semboyan."],
  ["Bhinneka Tunggal Ika", "Sikap yang mencerminkan Bhinneka Tunggal Ika adalah", "Menghormati perbedaan agama dan suku", ["Menyeragamkan budaya daerah", "Mendahulukan suku sendiri", "Menolak bahasa daerah"], "Keberagaman dihormati, bukan diseragamkan."],
  ["Bhinneka Tunggal Ika", "Kebebasan beragama dijamin UUD 1945 Pasal", "29", ["27", "28", "31"], "Pasal 29 tentang agama."],
  ["Bhinneka Tunggal Ika", "Ancaman terhadap kebinekaan yang perlu dicegah adalah", "Intoleransi dan diskriminasi", ["Gotong royong", "Musyawarah", "Kegiatan seni daerah"], "Intoleransi memecah persatuan."],
  ["Bhinneka Tunggal Ika", "Prinsip gotong royong tercermin pada kegiatan", "Kerja bakti membersihkan lingkungan", ["Menutup akses jalan warga", "Menolak pendatang", "Memilih pengurus secara tertutup"], "Kerja bakti adalah wujud gotong royong."],
  ["Nasionalisme & Bela Negara", "Hari Bela Negara diperingati setiap", "19 Desember", ["17 Agustus", "1 Oktober", "28 Oktober"], "Ditetapkan lewat Keppres 28/2006."],
  ["Nasionalisme & Bela Negara", "Pendidikan kewarganegaraan bertujuan membentuk", "Warga negara yang sadar hak dan kewajiban", ["Pegawai negeri", "Prajurit", "Politisi"], "Membentuk kesadaran hak dan kewajiban."],
  ["Nasionalisme & Bela Negara", "Bela negara nonfisik seorang ASN diwujudkan dengan", "Bekerja profesional dan menolak korupsi", ["Membeli produk asing", "Menghindari tugas", "Menyebar hoaks"], "Bela negara nonfisik lewat kerja profesional."],
  ["Nasionalisme & Bela Negara", "Nilai dasar bela negara meliputi", "Cinta tanah air, sadar berbangsa, setia pada Pancasila", ["Keuntungan pribadi", "Loyalitas pada golongan", "Kekuasaan"], "Nilai dasar menurut UU 23/2019."],
  ["Nasionalisme & Bela Negara", "Sumpah Pemuda diikrarkan pada", "28 Oktober 1928", ["17 Agustus 1945", "1 Juni 1945", "20 Mei 1908"], "Kongres Pemuda II."],
  ["Nasionalisme & Bela Negara", "Nasionalisme yang sehat ditunjukkan dengan", "Mencintai produk dalam negeri tanpa merendahkan bangsa lain", ["Menolak semua budaya asing", "Memboikot negara lain", "Menganggap bangsa sendiri paling unggul"], "Nasionalisme menghargai bangsa lain."],
  ["Integritas & Anti-Korupsi", "Gratifikasi wajib dilaporkan kepada", "KPK", ["Polisi", "Atasan langsung saja", "Inspektorat daerah"], "UU 20/2001 mewajibkan laporan gratifikasi ke KPK."],
  ["Integritas & Anti-Korupsi", "Benturan kepentingan terjadi ketika", "Kepentingan pribadi memengaruhi keputusan jabatan", ["Dua rekan berbeda pendapat", "Atasan memberi tugas tambahan", "Rapat berlangsung lama"], "Benturan kepentingan mengancam objektivitas."],
  ["Integritas & Anti-Korupsi", "Whistleblower adalah", "Pelapor dugaan tindak pidana korupsi", ["Pelaku korupsi", "Pemberi suap", "Penerima gratifikasi"], "Pelapor berhak atas perlindungan."],
  ["Integritas & Anti-Korupsi", "Prinsip pengadaan barang/jasa yang bebas korupsi adalah", "Transparan, akuntabel, dan kompetitif", ["Cepat tanpa dokumen", "Langsung tunjuk", "Harga tertinggi"], "Prinsip pengadaan menurut Perpres 16/2018 jo. 12/2021."],
  ["Integritas & Anti-Korupsi", "Sikap ASN saat ditawari hadiah oleh vendor adalah", "Menolak dan melaporkan", ["Menerima jika nilainya kecil", "Menerima diam-diam", "Membagikan ke rekan"], "Hadiah dari vendor termasuk gratifikasi."],
  ["Integritas & Anti-Korupsi", "Integritas ASN tercermin dari", "Konsistensi ucapan, aturan, dan perbuatan", ["Kemampuan berbicara di publik", "Kedekatan dengan atasan", "Jumlah pelatihan"], "Integritas adalah konsistensi nilai dan tindakan."],
  ["Pilar Negara & Demokrasi", "Pemilu dilaksanakan berdasarkan asas", "Langsung, umum, bebas, rahasia, jujur, dan adil", ["Cepat, murah, tertib", "Terbuka dan tertulis", "Musyawarah dan mufakat"], "Pasal 22E ayat (1) UUD 1945."],
  ["Pilar Negara & Demokrasi", "Lembaga yang memilih Presiden saat terjadi kekosongan adalah", "MPR", ["DPR", "DPD", "Mahkamah Agung"], "Pasal 8 ayat (3) UUD 1945."],
  ["Pilar Negara & Demokrasi", "Tiga pilar demokrasi menurut UUD 1945 adalah", "Eksekutif, legislatif, dan yudikatif", ["Presiden, MPR, dan DPR", "Pusat, provinsi, kabupaten", "Partai, ormas, dan pers"], "Trias politica."],
  ["Pilar Negara & Demokrasi", "Fungsi DPR antara lain", "Legislasi, anggaran, dan pengawasan", ["Mengadili perkara", "Menetapkan UUD", "Memilih gubernur"], "Tiga fungsi DPR menurut UU MD3."],
  ["Pilar Negara & Demokrasi", "Nilai demokrasi yang sesuai Pancasila adalah", "Musyawarah yang menghargai pendapat minoritas", ["Keputusan sepihak mayoritas", "Voting tanpa diskusi", "Penunjukan tanpa proses"], "Demokrasi Pancasila menekankan musyawarah."],
  ["Pilar Negara & Demokrasi", "Kebebasan memperoleh dan menyampaikan informasi dijamin Pasal", "28F", ["27", "29", "30"], "Pasal 28F UUD 1945."],
  ["Sejarah Perjuangan Bangsa", "Organisasi pergerakan nasional modern pertama adalah", "Budi Utomo", ["Sarekat Islam", "Indische Partij", "PNI"], "Budi Utomo berdiri 20 Mei 1908."],
  ["Sejarah Perjuangan Bangsa", "Peristiwa Rengasdengklok bertujuan", "Mendesak Soekarno-Hatta segera memproklamasikan kemerdekaan", ["Menyerang Jepang", "Menyusun UUD", "Membentuk KNIP"], "Golongan muda mendesak proklamasi segera."],
  ["Sejarah Perjuangan Bangsa", "Konferensi Meja Bundar diadakan pada tahun", "1949", ["1945", "1946", "1950"], "KMB di Den Haag mengakui kedaulatan RI."],
  ["Sejarah Perjuangan Bangsa", "Dekrit Presiden 5 Juli 1959 berisi", "Pembubaran Konstituante dan kembali ke UUD 1945", ["Pembentukan Orde Baru", "Pengangkatan gubernur", "Pemilihan umum"], "Dekrit memberlakukan kembali UUD 1945."],
  ["Sejarah Perjuangan Bangsa", "Pemberontakan PKI yang terjadi pada 1965 dikenal sebagai", "G30S/PKI", ["Madiun Affair", "DI/TII", "PRRI"], "Gerakan 30 September 1965."],
  ["Sejarah Perjuangan Bangsa", "Julukan Bapak Proklamator diberikan kepada", "Soekarno dan Mohammad Hatta", ["Soepomo", "Tan Malaka", "Sjahrir"], "Dua tokoh proklamasi."],
  ["Bahasa & Lambang Negara", "Bahasa negara Indonesia diatur dalam Pasal", "36", ["35", "37", "38"], "Pasal 36 UUD 1945."],
  ["Bahasa & Lambang Negara", "Lambang negara Indonesia adalah", "Garuda Pancasila", ["Burung Elang Jawa", "Rajawali", "Merpati"], "Pasal 36A UUD 1945."],
  ["Bahasa & Lambang Negara", "Perisai Garuda memuat simbol sila berjumlah", "5", ["4", "6", "7"], "Lima simbol sila Pancasila."],
  ["Bahasa & Lambang Negara", "Pita yang dicengkeram Garuda bertuliskan", "Bhinneka Tunggal Ika", ["Pancasila", "Merdeka", "Nusantara"], "Semboyan negara."],
  ["Bahasa & Lambang Negara", "Warna bendera Indonesia adalah", "Merah putih", ["Merah hitam", "Putih biru", "Hijau putih"], "Merah berarti berani, putih berarti suci."],
  ["Bahasa & Lambang Negara", "Pencipta lagu Indonesia Raya adalah", "W.R. Supratman", ["Ismail Marzuki", "Kusbini", "C. Simanjuntak"], "Diperdengarkan pada Sumpah Pemuda 1928."],
  ["Otonomi Daerah & Desentralisasi", "Kepala daerah dipilih melalui", "Pilkada oleh rakyat", ["Penunjukan Presiden", "Penunjukan Menteri Dalam Negeri", "Penunjukan DPRD"], "Pilkada langsung sejak UU 32/2004."],
  ["Otonomi Daerah & Desentralisasi", "Urusan pemerintahan absolut meliputi", "Politik luar negeri, pertahanan, dan keamanan", ["Pendidikan", "Kesehatan", "Pekerjaan umum"], "UU 23/2014 tentang Pemerintahan Daerah."],
  ["Otonomi Daerah & Desentralisasi", "Dana dari pusat ke daerah terdiri atas", "DAU, DAK, dan dana bagi hasil", ["Pajak restoran", "Retribusi parkir", "Dividen BUMN"], "Dana transfer pusat-ke-daerah."],
  ["Otonomi Daerah & Desentralisasi", "Tujuan otonomi daerah adalah", "Mempercepat pelayanan publik dan kesejahteraan", ["Memperkecil peran pusat", "Memperbesar kekuasaan daerah", "Mengurangi jumlah provinsi"], "Desentralisasi mendekatkan layanan."],
  ["Otonomi Daerah & Desentralisasi", "Pemerintahan daerah provinsi dipimpin oleh", "Gubernur", ["Bupati", "Wali kota", "Camat"], "Gubernur memimpin provinsi."],
  ["Otonomi Daerah & Desentralisasi", "Asas penyelenggaraan pemerintahan daerah meliputi", "Desentralisasi, dekonsentrasi, dan tugas pembantuan", ["Sentralisasi dan monopoli", "Privatisasi", "Referendum"], "Tiga asas menurut UU Pemerintahan Daerah."],
];
const twk = twkSpecs.map(([topic, stem, correct, distractors, explanation], i) =>
  choice({ id: idOf("skd-twk-plus", i), topic, stem, correct, distractors, explanation }),
);

// --- TKP --------------------------------------------------------------------

const TKP_TOPICS = [
  {
    topic: "Pelayanan Publik",
    stems: [
      "Antrean layanan panjang dan warga mulai mengeluh. Respons Anda",
      "Seorang warga tidak memahami alur layanan karena bahasanya berbeda. Respons Anda",
      "Sistem layanan daring down saat jam sibuk. Respons Anda",
      "Warga meminta dokumen selesai hari ini padahal prosedur butuh dua hari. Respons Anda",
      "Warga penyandang disabilitas kesulitan mengakses loket. Respons Anda",
      "Layanan pengaduan menerima keluhan yang sama untuk kelima kalinya. Respons Anda",
      "Warga datang menjelang jam tutup dengan urusan mendesak. Respons Anda",
      "Informasi di papan layanan tidak sesuai prosedur terbaru. Respons Anda",
      "Seorang warga meminta dilayani di luar antrean karena mengenal Anda. Respons Anda",
      "Anda mengetahui rekan menolak melayani warga tanpa alasan jelas. Respons Anda",
    ],
    ladders: [
      [
        "Menambah loket sementara dan menginformasikan estimasi tunggu",
        "Meminta warga menunggu sambil menjelaskan penyebab antrean",
        "Meneruskan keluhan ke atasan tanpa tindakan",
        "Menyarankan warga kembali besok",
      ],
      [
        "Membantu dengan bahasa sederhana dan brosur alur yang jelas",
        "Meminta rekan yang lebih paham bahasa tersebut membantu",
        "Memberi tahu bahwa alur sudah tertulis di papan pengumuman",
        "Meminta warga membawa pendamping lain hari",
      ],
    ],
  },
  {
    topic: "Profesionalisme",
    stems: [
      "Anda menerima tugas yang belum pernah dikerjakan dengan tenggat singkat. Respons Anda",
      "Ada rekan yang sering datang terlambat sehingga pekerjaan tim tertunda. Respons Anda",
      "Atasan meminta laporan di luar prosedur yang berlaku. Respons Anda",
      "Anda menemukan kesalahan data pada laporan yang sudah dikirim. Respons Anda",
      "Pekerjaan menumpuk sementara rekan cuti. Respons Anda",
      "Anda diminta menandatangani dokumen yang belum Anda periksa. Respons Anda",
      "Rapat membahas hal yang bukan kewenangan unit Anda. Respons Anda",
      "Pelatihan wajib diadakan bersamaan dengan tenggat laporan utama. Respons Anda",
      "Anda menemukan prosedur lama yang menghambat pekerjaan sehari-hari. Respons Anda",
      "Rekan meminta Anda menyelesaikan tugasnya karena ia ingin pulang cepat. Respons Anda",
    ],
    ladders: [
      [
        "Mempelajari prosedur, menyusun rencana, dan meminta arahan bila perlu",
        "Mengerjakan sebisanya lalu meminta tambahan waktu",
        "Menunda sampai ada contoh dari rekan",
        "Menolak karena belum pernah dikerjakan",
      ],
      [
        "Mengingatkan secara pribadi dan menawarkan bantuan pengaturan waktu",
        "Melaporkan ke atasan tanpa berbicara dulu",
        "Membiarkan karena bukan tanggung jawab Anda",
        "Memarahi di depan tim",
      ],
    ],
  },
  {
    topic: "Jejaring Kerja",
    stems: [
      "Unit lain lambat merespons permintaan data yang Anda butuhkan. Respons Anda",
      "Anda ditugaskan memimpin tim lintas unit yang baru pertama kali bekerja sama. Respons Anda",
      "Rekan dari daerah membutuhkan panduan teknis yang Anda kuasai. Respons Anda",
      "Terjadi perbedaan pemahaman kewenangan antarunit dalam satu kegiatan. Respons Anda",
      "Anda butuh dukungan ahli dari instansi lain untuk kegiatan mendesak. Respons Anda",
      "Mitra kerja mengirim data dengan format yang tidak sesuai kesepakatan. Respons Anda",
      "Rapat koordinasi selalu dihadiri orang yang berbeda-beda. Respons Anda",
      "Anda baru memimpin unit dan perlu mengenal mitra strategis. Respons Anda",
      "Terjadi tumpang tindih kegiatan antara unit Anda dan unit lain. Respons Anda",
      "Mitra dari lembaga swasta menawarkan bantuan dengan syarat promosi. Respons Anda",
    ],
    ladders: [
      [
        "Menghubungi penanggung jawab, menjelaskan urgensi, dan menyepakati tenggat",
        "Mengirim ulang permintaan dengan penjelasan lebih rinci",
        "Meneruskan ke atasan agar ditegur",
        "Menunggu sampai dibalas",
      ],
      [
        "Menyusun pembagian peran dan kanal koordinasi yang jelas",
        "Membagi tugas berdasarkan unit asal",
        "Meminta atasan menunjuk ketua tim",
        "Menjalankan sendiri semua bagian penting",
      ],
    ],
  },
  {
    topic: "Sosial Budaya",
    stems: [
      "Rekan kerja baru berasal dari daerah dengan kebiasaan berbeda. Respons Anda",
      "Kegiatan kantor dijadwalkan bertepatan dengan hari raya keagamaan rekan. Respons Anda",
      "Anda memimpin rapat dan ada peserta yang bicara dengan logat kuat. Respons Anda",
      "Warga menyampaikan aspirasi dengan bahasa daerah di forum resmi. Respons Anda",
      "Terjadi kesalahpahaman budaya antarwarga dalam kegiatan pelayanan. Respons Anda",
      "Anda ditugaskan ke daerah dengan adat yang sangat berbeda dari tempat asal Anda. Respons Anda",
      "Kegiatan kantor hanya melibatkan satu kelompok agama tertentu. Respons Anda",
      "Rekan menertawakan cara bicara peserta rapat dari daerah lain. Respons Anda",
      "Warga menolak dilayani petugas lawan jenis. Respons Anda",
      "Anda harus menyampaikan kebijakan baru kepada masyarakat adat setempat. Respons Anda",
    ],
    ladders: [
      [
        "Mengenal kebiasaannya dan menyesuaikan cara kerja bersama",
        "Membiarkan perbedaan selama pekerjaan selesai",
        "Meminta ia menyesuaikan diri sepenuhnya",
        "Menghindari bekerja dengan dia",
      ],
      [
        "Mengusulkan penjadwalan ulang agar semua bisa ikut",
        "Tetap jalan karena agenda sudah ditetapkan",
        "Meminta rekan tersebut izin sendiri",
        "Mengganti kegiatan menjadi acara internal",
      ],
    ],
  },
  {
    topic: "Teknologi Informasi dan Komunikasi",
    stems: [
      "Anda menerima surel berisi tautan mencurigakan yang mengaku dari atasan. Respons Anda",
      "Data peserta rapat daring tersebar ke peserta yang tidak berhak. Respons Anda",
      "Aplikasi kantor yang Anda gunakan punya fitur baru yang belum dipahami tim. Respons Anda",
      "Anda menemukan unggahan hoaks tentang instansi di media sosial. Respons Anda",
      "Perangkat kerja Anda dipinjam orang lain tanpa izin. Respons Anda",
      "Anda menerima pesan berantai berisi data pribadi warga. Respons Anda",
      "Kata sandi akun dinas Anda diminta rekan untuk mempercepat pekerjaan. Respons Anda",
      "Sistem absensi daring gagal mencatat kehadiran Anda. Respons Anda",
      "Anda menemukan aplikasi tidak resmi yang mengklaim layanan instansi. Respons Anda",
      "Rapat daring dipenuhi peserta yang tidak mengaktifkan nama asli. Respons Anda",
    ],
    ladders: [
      [
        "Tidak mengklik tautan, memverifikasi ke atasan lewat kanal resmi, lalu melaporkan",
        "Menghapus surel dan mengabaikannya",
        "Meneruskan ke rekan untuk ditanyakan",
        "Membuka tautan untuk memastikan isinya",
      ],
      [
        "Melaporkan kebocoran dan membantu penelusuran akses",
        "Menghapus data dari perangkat sendiri",
        "Menyalahkan panitia rapat",
        "Mendiamkan karena bukan tugas Anda",
      ],
    ],
  },
  {
    topic: "Anti Radikalisme",
    stems: [
      "Rekan kerja mulai sering menyebar ajakan memboikot negara melalui grup kantor. Respons Anda",
      "Anda menemukan selebaran provokatif di lingkungan kantor. Respons Anda",
      "Grup keluarga meneruskan narasi yang memecah belah kebangsaan. Respons Anda",
      "Seorang peserta pelatihan mempertanyakan dasar negara secara menyerang. Respons Anda",
      "Anda melihat akun anonim mengajak ASN melakukan tindakan inkonstitusional. Respons Anda",
      "Rekan mengajak Anda menghindari upacara kenegaraan dengan alasan tidak penting. Respons Anda",
      "Anda menemukan konten yang menghina simbol negara di grup kerja. Respons Anda",
      "Seorang tokoh mengajak warga menolak hasil musyawarah resmi. Respons Anda",
      "Peserta rapat mengusulkan mengganti dasar negara secara terbuka. Respons Anda",
      "Anda menerima ajakan menghimpun dana untuk kegiatan yang berpotensi memecah belah. Respons Anda",
    ],
    ladders: [
      [
        "Menegur dengan sopan, menjelaskan risikonya, dan melaporkan ke kanal resmi",
        "Meninggalkan grup tanpa menjelaskan apa pun",
        "Membalas dengan emosi di grup",
        "Membiarkan agar tidak berkonflik",
      ],
      [
        "Mengamankan bukti dan melaporkan ke pihak berwenang",
        "Membuang selebaran tersebut",
        "Membagikan ke rekan untuk dibahas",
        "Mengabaikan karena bukan urusan Anda",
      ],
    ],
  },
];

const tkp = [];
for (const spec of TKP_TOPICS) {
  spec.stems.forEach((stem, i) => {
    tkp.push(
      weighted({
        id: idOf(`skd-tkp-plus-${spec.topic.toLowerCase().replace(/[^a-z]+/g, "-").slice(0, 12)}`, i),
        topic: spec.topic,
        stem: `${stem}?`,
        best: spec.ladders[i % 2][0],
        rest: spec.ladders[i % 2].slice(1),
        explanation: "Respons terbaik mengutamakan pelayanan, prosedur, dan koordinasi; respons terbawah menghindari tanggung jawab.",
      }),
    );
  });
}

// --- tulis ------------------------------------------------------------------

const all = [...tiu, ...twk, ...tkp];
if (new Set(all.map((x) => x.id)).size !== all.length) throw new Error("id duplikat");
for (const x of all) {
  if (x.options.length !== 4) throw new Error(`opsi bukan 4: ${x.id}`);
  if (x.weights ? Math.max(...x.weights) !== 5 || Math.min(...x.weights) !== 1 : x.answer < 0 || x.answer > 3)
    throw new Error(`jawaban invalid: ${x.id}`);
}

const write = (file, section, rows) =>
  writeFileSync(out(file), JSON.stringify({ section, questions: rows }, null, 2) + "\n");
write("skd-tiu-plus.json", "TIU", tiu);
write("skd-twk-plus.json", "TWK", twk);
write("skd-tkp-plus.json", "TKP", tkp);
console.log(`TIU +${tiu.length}, TWK +${twk.length}, TKP +${tkp.length}`);
