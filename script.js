tailwind.config = {
            theme: {
                extend: {
                    fontFamily: {
                        sans: ['"Plus Jakarta Sans"', 'sans-serif'],
                        mono: ['"JetBrains Mono"', 'monospace'],
                    },
                    colors: {
                        obsidian: '#09090B',
                        charcoal: '#121215',
                        surface: '#18181C',
                        gold: {
                            300: '#FCD34D',
                            400: '#FBBF24',
                            500: '#D4AF37',
                            600: '#B48E26',
                        }
                    }
                }
            }
        }

// Konfigurasi Default (PIN Admin default: 260604)
        const STORAGE_KEYS = {
            ADMIN_PIN: 'erix_admin_pin_v1',
            DRIVE_URL: 'erix_drive_url_v1',
            PUBLIC_PASS: 'erix_public_pass_v1',
            QRIS_DATA: 'erix_qris_image_v1',
            PHOTO_DATA: 'erix_profile_photo_v1'
        };

        const DEFAULT_ADMIN_PIN = '260604';
        let isQrisAuthorized = false;

        // Inisialisasi ikon & state saat halaman dimuat
        document.addEventListener('DOMContentLoaded', () => {
            lucide.createIcons();
            document.getElementById('yearText').textContent = new Date().getFullYear();

            // Pastikan PIN Admin default tersimpan jika belum ada
            if (!localStorage.getItem(STORAGE_KEYS.ADMIN_PIN)) {
                localStorage.setItem(STORAGE_KEYS.ADMIN_PIN, DEFAULT_ADMIN_PIN);
            }

            loadSavedMedia();
            updateDriveCardUI();
            initCard3DTilt();
        });

        // Toast Helper
        let toastTimer;
        function showToast(message) {
            const toast = document.getElementById('toastNotification');
            const msgEl = document.getElementById('toastMessage');
            msgEl.textContent = message;
            toast.classList.remove('opacity-0', 'translate-y-4', 'pointer-events-none');
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => {
                toast.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none');
            }, 2800);
        }

        // Ambil PIN Admin aktif
        function getAdminPin() {
            return localStorage.getItem(STORAGE_KEYS.ADMIN_PIN) || DEFAULT_ADMIN_PIN;
        }

        // ==========================================
        // 1. PROTEKSI PIN UNTUK GANTI QRIS
        // ==========================================
        function requestQrisPin() {
            const panel = document.getElementById('qrisPinPanel');
            const input = document.getElementById('qrisPinInput');
            const err = document.getElementById('qrisPinError');
            const resetBtn = document.getElementById('resetQrisBtn');

            err.classList.add('hidden');
            input.value = '';
            panel.classList.remove('hidden');

            // Tampilkan opsi hapus QRIS jika ada gambar QRIS tersimpan
            if (localStorage.getItem(STORAGE_KEYS.QRIS_DATA)) {
                resetBtn.classList.remove('hidden');
            } else {
                resetBtn.classList.add('hidden');
            }

            setTimeout(() => input.focus(), 50);
        }

        function closeQrisPinPanel() {
            document.getElementById('qrisPinPanel').classList.add('hidden');
            document.getElementById('qrisPinInput').value = '';
            document.getElementById('qrisPinError').classList.add('hidden');
            isQrisAuthorized = false;
        }

        function verifyQrisPin() {
            const entered = document.getElementById('qrisPinInput').value.trim();
            const err = document.getElementById('qrisPinError');

            if (entered === getAdminPin()) {
                isQrisAuthorized = true;
                err.classList.add('hidden');
                document.getElementById('qrisPinPanel').classList.add('hidden');
                document.getElementById('qrisPinInput').value = '';
                // Buka dialog pilih file QRIS
                document.getElementById('qrisUploadInput').click();
            } else {
                isQrisAuthorized = false;
                err.classList.remove('hidden');
                document.getElementById('qrisPinInput').focus();
            }
        }

        function handleQrisUpload(event) {
            // Validasi ganda agar input file tidak bisa dipicu paksa tanpa otorisasi PIN
            if (!isQrisAuthorized) {
                event.target.value = '';
                showToast('Akses ditolak. Verifikasi PIN pemilik terlebih dahulu.');
                return;
            }

            const file = event.target.files[0];
            if (!file) {
                isQrisAuthorized = false;
                return;
            }

            const reader = new FileReader();
            reader.onload = function(e) {
                const dataUrl = e.target.result;
                try {
                    localStorage.setItem(STORAGE_KEYS.QRIS_DATA, dataUrl);
                    renderQrisImage(dataUrl);
                    showToast('Gambar QRIS berhasil diperbarui!');
                } catch (err) {
                    renderQrisImage(dataUrl);
                    showToast('QRIS ditampilkan (ukuran file terlalu besar untuk penyimpanan lokal).');
                }
                isQrisAuthorized = false;
                event.target.value = '';
            };
            reader.readAsDataURL(file);
        }

        function resetQrisWithPin() {
            const entered = document.getElementById('qrisPinInput').value.trim();
            const err = document.getElementById('qrisPinError');

            if (entered === getAdminPin()) {
                localStorage.removeItem(STORAGE_KEYS.QRIS_DATA);
                const img = document.getElementById('uploadedQrisImage');
                const svg = document.getElementById('placeholderQrisSvg');
                img.src = '';
                img.classList.add('hidden');
                svg.classList.remove('hidden');
                closeQrisPinPanel();
                showToast('QRIS dikembalikan ke tampilan default.');
            } else {
                err.classList.remove('hidden');
                document.getElementById('qrisPinInput').focus();
            }
        }

        function renderQrisImage(dataUrl) {
            const img = document.getElementById('uploadedQrisImage');
            const svg = document.getElementById('placeholderQrisSvg');
            img.src = dataUrl;
            img.classList.remove('hidden');
            svg.classList.add('hidden');
        }

        function openQrisZoomModal() {
            const modal = document.getElementById('qrisZoomModal');
            const container = document.getElementById('qrisZoomContainer');
            const uploadedImg = document.getElementById('uploadedQrisImage');
            const placeholderSvg = document.getElementById('placeholderQrisSvg');

            container.innerHTML = '';
            if (!uploadedImg.classList.contains('hidden') && uploadedImg.src) {
                const cloneImg = document.createElement('img');
                cloneImg.src = uploadedImg.src;
                cloneImg.alt = 'QRIS Marcelinus Erix Nugroho';
                cloneImg.className = 'w-full h-full object-contain rounded-lg';
                container.appendChild(cloneImg);
            } else {
                const cloneSvg = placeholderSvg.cloneNode(true);
                cloneSvg.removeAttribute('id');
                container.appendChild(cloneSvg);
            }

            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }

        function closeQrisZoomModal() {
            const modal = document.getElementById('qrisZoomModal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        function downloadQrisImage() {
            const uploadedImg = document.getElementById('uploadedQrisImage');
            if (!uploadedImg.classList.contains('hidden') && uploadedImg.src) {
                const link = document.createElement('a');
                link.href = uploadedImg.src;
                link.download = 'QRIS-Marcelinus-Erix-Nugroho.png';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                showToast('Mengunduh gambar QRIS...');
                return;
            }

            // Konversi SVG placeholder ke PNG untuk diunduh
            const svg = document.getElementById('placeholderQrisSvg');
            const serializer = new XMLSerializer();
            const svgStr = serializer.serializeToString(svg);
            const canvas = document.createElement('canvas');
            canvas.width = 600;
            canvas.height = 600;
            const ctx = canvas.getContext('2d');
            const img = new Image();
            img.onload = function() {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const pngUrl = canvas.toDataURL('image/png');
                const link = document.createElement('a');
                link.href = pngUrl;
                link.download = 'QRIS-Marcelinus-Erix-Nugroho.png';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                showToast('Mengunduh QRIS...');
            };
            img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgStr)));
        }

        // ==========================================
        // 2. GOOGLE DRIVE ADMIN & AKSES PUBLIK
        // ==========================================
        function updateDriveCardUI() {
            const savedUrl = localStorage.getItem(STORAGE_KEYS.DRIVE_URL) || '';
            const badge = document.getElementById('driveStatusBadge');
            const subtitle = document.getElementById('driveUrlSubtitle');

            if (savedUrl) {
                badge.textContent = 'TERKUNCI';
                badge.className = 'px-1.5 py-0.5 rounded bg-gold-500/15 border border-gold-500/40 text-[10px] font-mono text-gold-300 shrink-0';
                subtitle.textContent = 'Klik untuk masukkan password akses';
            } else {
                badge.textContent = 'KOSONG';
                badge.className = 'px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-[10px] font-mono text-zinc-400 shrink-0';
                subtitle.textContent = 'Belum ada tautan ditambahkan';
            }
        }

        function requestAdminPin() {
            closeAdminPanels();
            const pinPanel = document.getElementById('adminPinPanel');
            pinPanel.classList.remove('hidden');
            setTimeout(() => document.getElementById('adminPinInput').focus(), 50);
        }

        function closeAdminPanels() {
            document.getElementById('adminPinPanel').classList.add('hidden');
            document.getElementById('driveEditorPanel').classList.add('hidden');
            document.getElementById('adminPinInput').value = '';
            document.getElementById('adminPinError').classList.add('hidden');
        }

        function verifyAdminPin() {
            const enteredPin = document.getElementById('adminPinInput').value.trim();
            const errEl = document.getElementById('adminPinError');

            if (enteredPin === getAdminPin()) {
                errEl.classList.add('hidden');
                document.getElementById('adminPinPanel').classList.add('hidden');
                document.getElementById('adminPinInput').value = '';

                // Isi form editor dengan nilai tersimpan
                document.getElementById('driveUrlInput').value = localStorage.getItem(STORAGE_KEYS.DRIVE_URL) || '';
                document.getElementById('setPublicPassInput').value = localStorage.getItem(STORAGE_KEYS.PUBLIC_PASS) || '';
                document.getElementById('setAdminPinInput').value = getAdminPin();

                document.getElementById('driveEditorPanel').classList.remove('hidden');
            } else {
                errEl.classList.remove('hidden');
                document.getElementById('adminPinInput').focus();
            }
        }

        function saveDriveSettings() {
            const url = document.getElementById('driveUrlInput').value.trim();
            const pubPass = document.getElementById('setPublicPassInput').value.trim();
            const newPin = document.getElementById('setAdminPinInput').value.trim();

            if (newPin.length >= 4) {
                localStorage.setItem(STORAGE_KEYS.ADMIN_PIN, newPin);
            } else {
                showToast('PIN Admin minimal 4 karakter/angka.');
                return;
            }

            if (url) {
                localStorage.setItem(STORAGE_KEYS.DRIVE_URL, url);
            } else {
                localStorage.removeItem(STORAGE_KEYS.DRIVE_URL);
            }

            if (pubPass) {
                localStorage.setItem(STORAGE_KEYS.PUBLIC_PASS, pubPass);
            } else {
                localStorage.removeItem(STORAGE_KEYS.PUBLIC_PASS);
            }

            updateDriveCardUI();
            closeAdminPanels();
            showToast('Pengaturan & PIN berhasil disimpan!');
        }

        function clearDriveUrl() {
            localStorage.removeItem(STORAGE_KEYS.DRIVE_URL);
            document.getElementById('driveUrlInput').value = '';
            updateDriveCardUI();
            closeAdminPanels();
            showToast('Tautan Google Drive dihapus.');
        }

        function handlePublicDriveClick() {
            const savedUrl = localStorage.getItem(STORAGE_KEYS.DRIVE_URL);
            if (!savedUrl) {
                showToast('Tautan portofolio belum ditambahkan oleh pemilik.');
                return;
            }

            const publicPass = localStorage.getItem(STORAGE_KEYS.PUBLIC_PASS);
            if (!publicPass) {
                window.open(savedUrl, '_blank', 'noopener,noreferrer');
                return;
            }

            const modal = document.getElementById('publicPasswordModal');
            document.getElementById('publicPasswordInput').value = '';
            document.getElementById('publicPasswordError').classList.add('hidden');
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            setTimeout(() => document.getElementById('publicPasswordInput').focus(), 50);
        }

        function closePublicPasswordModal() {
            const modal = document.getElementById('publicPasswordModal');
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }

        function verifyPublicPassword() {
            const entered = document.getElementById('publicPasswordInput').value;
            const correct = localStorage.getItem(STORAGE_KEYS.PUBLIC_PASS);
            const savedUrl = localStorage.getItem(STORAGE_KEYS.DRIVE_URL);

            if (entered === correct && savedUrl) {
                closePublicPasswordModal();
                window.open(savedUrl, '_blank', 'noopener,noreferrer');
            } else {
                document.getElementById('publicPasswordError').classList.remove('hidden');
            }
        }

        // ==========================================
        // 3. FOTO PROFIL, SALIN EMAIL & 3D CARD TILT
        // ==========================================
        function updateIdPhoto(event) {
            const file = event.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = function(e) {
                const dataUrl = e.target.result;
                document.getElementById('idPhotoImg').src = dataUrl;
                try {
                    localStorage.setItem(STORAGE_KEYS.PHOTO_DATA, dataUrl);
                } catch (err) {}
                showToast('Foto profil diperbarui!');
            };
            reader.readAsDataURL(file);
        }

        function loadSavedMedia() {
            const savedQris = localStorage.getItem(STORAGE_KEYS.QRIS_DATA);
            if (savedQris) {
                renderQrisImage(savedQris);
            }
            const savedPhoto = localStorage.getItem(STORAGE_KEYS.PHOTO_DATA);
            if (savedPhoto) {
                document.getElementById('idPhotoImg').src = savedPhoto;
            }
        }

        function copyEmailAddress() {
            navigator.clipboard.writeText('marcelinuserix@gmail.com').then(() => {
                showToast('Email marcelinuserix@gmail.com disalin!');
            }).catch(() => {
                showToast('Gagal menyalin email.');
            });
        }

        function initCard3DTilt() {
            const card = document.getElementById('creatorIdCard');
            if (!card) return;

            card.addEventListener('mousemove', (e) => {
                const rect = card.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const centerX = rect.width / 2;
                const centerY = rect.height / 2;

                const rotateX = ((y - centerY) / centerY) * -6;
                const rotateY = ((x - centerX) / centerX) * 6;

                card.style.setProperty('--mouse-x', `${(x / rect.width) * 100}%`);
                card.style.setProperty('--mouse-y', `${(y / rect.height) * 100}%`);
                card.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
            });

            card.addEventListener('mouseleave', () => {
                card.style.transform = 'rotateX(0deg) rotateY(0deg)';
            });
        }
