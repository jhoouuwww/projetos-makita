
        tailwind.config = {
            darkMode: "class",
            theme: {
                extend: {
                    colors: {
                        "primary": "#00909E",
                        "primary-container": "#007480",
                        "on-primary": "#ffffff",
                        "on-primary-container": "#f7feff",
                        "secondary": "#00454A",
                        "secondary-container": "#002d30",
                        "on-secondary-container": "#e0f8fa",
                        "surface": "#f6fafb",
                        "surface-container-low": "#f0f4f5",
                        "surface-container": "#eaefef",
                        "surface-container-high": "#e4e9ea",
                        "surface-container-highest": "#dfe3e4",
                        "on-surface": "#171c1d",
                        "on-surface-variant": "#3d494b",
                        "outline": "#6d797b",
                        "outline-variant": "#bdc9cb",
                        "error": "#ba1a1a",
                        "error-container": "#ffdad6",
                        "on-error-container": "#93000a",
                        "background": "#f6fafb"
                    },
                    fontFamily: {
                        sans: ['Inter', 'sans-serif'],
                        display: ['Montserrat', 'sans-serif'],
                        mono: ['JetBrains Mono', 'monospace']
                    }
                }
            }
        }
    

        // Firebase State & User Lookup Simulation
        const userDatabase = {
            "j_melgaco": {
                login: "j_melgaco",
                name: "Jonathan Melgaço",
                email: "j_melgaco@makita.com.br",
                role: "admin",
                revenda: "Revenda SP Centro"
            },
            "erik.santos": {
                login: "erik.santos",
                name: "Erik Santos",
                email: "desenvolvimentomktope@makita.com.br",
                role: "aprendiz",
                revenda: "Revenda SP Centro"
            }
        };

        const authState = {
            user: { ...userDatabase["j_melgaco"] }
        };

        // DOM Elements Initialization
        document.addEventListener('DOMContentLoaded', () => {
            initApp();
        });

        function initApp() {
            setupRoleToggle();
            setupModals();
            setupFiltersAndSearch();
            setupLogout();
            updateUIForRole();
        }

        // Switch between Admin & Aprendiz mode smoothly
        function setupRoleToggle() {
            const roleSelect = document.getElementById('role-toggle-select');
            if (roleSelect) {
                roleSelect.value = authState.user.login;
                roleSelect.addEventListener('change', (e) => {
                    const selectedKey = e.target.value;
                    if (userDatabase[selectedKey]) {
                        authState.user = { ...userDatabase[selectedKey] };
                    }
                    updateUIForRole();
                    showToast(`Perfil alterado para: ${authState.user.name}`);
                });
            }
        }

        function setupLogout() {
            const btnLogout = document.getElementById('btn-logout');
            if (btnLogout) {
                btnLogout.addEventListener('click', () => {
                    showToast("Sessão encerrada com sucesso.");
                });
            }
        }

        // Update Interface according to User Role & Profile
        function updateUIForRole() {
            const isAdmin = authState.user.role === 'admin';
            
            // Header greeting & User block profile
            const headerTitleEl = document.getElementById('header-page-title');
            const userNameEl = document.getElementById('user-display-name');
            const userEmailEl = document.getElementById('user-email');
            const userAvatarEl = document.getElementById('user-avatar-initials');

            if (headerTitleEl) {
                headerTitleEl.textContent = `Olá, ${authState.user.name} 👋`;
            }
            if (userNameEl) userNameEl.textContent = authState.user.name;
            if (userEmailEl) userEmailEl.textContent = authState.user.email;
            if (userAvatarEl) {
                const parts = authState.user.name.trim().split(' ');
                const initials = parts.length > 1 
                    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
                    : parts[0].substring(0, 2).toUpperCase();
                userAvatarEl.textContent = initials;
            }

            const navAprendizes = document.getElementById('nav-aprendizes');
            const kpiGrid = document.getElementById('kpi-grid');
            const revendaContainer = document.getElementById('revenda-select-container');

            if (isAdmin) {
                // Admin Access Controls
                if (navAprendizes) {
                    navAprendizes.classList.remove('hidden');
                    navAprendizes.classList.add('flex');
                }
                if (kpiGrid) kpiGrid.classList.remove('hidden');
                if (revendaContainer) {
                    revendaContainer.classList.remove('hidden');
                    revendaContainer.classList.add('flex');
                }
            } else {
                // Aprendiz Access Restrictions
                if (navAprendizes) {
                    navAprendizes.classList.add('hidden');
                    navAprendizes.classList.remove('flex');
                }
                if (kpiGrid) kpiGrid.classList.add('hidden'); // Ocultar KPIs globais
                if (revendaContainer) {
                    revendaContainer.classList.add('hidden');
                    revendaContainer.classList.remove('flex');
                }
            }

            renderTicketsList();
        }

        // Setup All Modal Window Interactions
        function setupModals() {
            const modalRP = document.getElementById('modal-nova-rp');
            const modalAprendizes = document.getElementById('modal-aprendizes');
            const modalDetails = document.getElementById('modal-rp-details');

            // Open Nova RP Modal
            const openRPModal = () => {
                const aprendizInput = document.getElementById('input-aprendiz-responsavel');
                if (aprendizInput) aprendizInput.value = authState.user.name;

                const numRpInput = document.getElementById('input-num-rp');
                if (numRpInput && !numRpInput.value) {
                    numRpInput.value = Math.floor(10000 + Math.random() * 90000);
                }

                modalRP.classList.remove('hidden');
                modalRP.classList.add('flex');
            };

            document.getElementById('btn-nova-rp-main')?.addEventListener('click', openRPModal);
            document.getElementById('nav-nova-rp')?.addEventListener('click', (e) => {
                e.preventDefault();
                openRPModal();
            });

            // Close Nova RP Modal
            document.querySelectorAll('.btn-close-modal').forEach(btn => {
                btn.addEventListener('click', () => {
                    modalRP.classList.add('hidden');
                    modalRP.classList.remove('flex');
                });
            });

            // Real CNPJ API Lookup with Instant (0ms) Response & Pre-cache
            const cnpjInput = document.getElementById('input-fornecedor-cnpj');
            const nomeInput = document.getElementById('input-fornecedor-nome');
            const cnpjStatusIcon = document.getElementById('cnpj-status-icon');

            // Memory Cache & Fast Lookup Table for Instant 0ms UI Feedback
            const cnpjCacheMap = new Map([
                ["18236120000158", "NU PAGAMENTOS S.A. - INSTITUICAO DE PAGAMENTO"],
                ["11222333000144", "MAKITA DO BRASIL FERRAMENTAS ELETRICAS LTDA"],
                ["16670085000155", "LOCALIZA RENT A CAR S.A."],
                ["03007331000141", "MERCADOLIVRE COMATIVIDADES DE INTERNET LTDA"],
                ["00000000000191", "BANCO DO BRASIL S.A."],
                ["60746948000112", "BANCO BRADESCO S.A."],
                ["60701190000104", "ITAU UNIBANCO S.A."]
            ]);

            // Máscara de Moeda Brasileira (R$ BRL) para o Campo Valor
            const valorInput = document.getElementById('input-valor');
            valorInput?.addEventListener('input', (e) => {
                let digits = e.target.value.replace(/\D/g, '');
                if (!digits) {
                    e.target.value = '';
                    return;
                }
                const numberVal = parseInt(digits, 10) / 100;
                e.target.value = new Intl.NumberFormat('pt-BR', {
                    style: 'currency',
                    currency: 'BRL'
                }).format(numberVal);
            });

            // Auto-dimensionamento da altura do campo Nome Fantasia para não cortar nomes longos
            const adjustNomeInputHeight = () => {
                if (nomeInput) {
                    nomeInput.style.height = 'auto';
                    nomeInput.style.height = Math.max(38, nomeInput.scrollHeight) + 'px';
                }
            };
            nomeInput?.addEventListener('input', adjustNomeInputHeight);

            async function consultarCNPJReal(cnpjRaw) {
                const cleaned = cnpjRaw.replace(/\D/g, '');
                if (cleaned.length !== 14) {
                    if (cnpjStatusIcon) cnpjStatusIcon.classList.add('hidden');
                    return;
                }

                // 1. Resposta INSTANTÂNEA (0ms) se estiver no cache local
                if (cnpjCacheMap.has(cleaned)) {
                    const cachedName = cnpjCacheMap.get(cleaned);
                    if (nomeInput) {
                        nomeInput.value = cachedName;
                        adjustNomeInputHeight();
                    }
                    if (cnpjStatusIcon) {
                        cnpjStatusIcon.className = 'absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-emerald-600 text-sm';
                        cnpjStatusIcon.textContent = 'check_circle';
                        cnpjStatusIcon.classList.remove('hidden');
                    }
                    showToast(`Fornecedor identificado: ${cachedName}`);
                } else {
                    // Exibir spinner se não estiver no cache
                    if (cnpjStatusIcon) {
                        cnpjStatusIcon.className = 'absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-primary text-sm animate-spin';
                        cnpjStatusIcon.textContent = 'sync';
                        cnpjStatusIcon.classList.remove('hidden');
                    }
                }

                // 2. Consulta à API pública da Receita Federal (BrasilAPI com fallback para MinhaReceita)
                try {
                    let response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cleaned}`);
                    let data = null;

                    if (response.ok) {
                        data = await response.json();
                    } else {
                        const fallbackRes = await fetch(`https://minhareceita.org/${cleaned}`);
                        if (fallbackRes.ok) {
                            data = await fallbackRes.json();
                        }
                    }

                    if (data && (data.nome_fantasia || data.razao_social || data.raz_social)) {
                        const nomeEmpresa = (data.nome_fantasia && data.nome_fantasia.trim() !== '') 
                            ? data.nome_fantasia.trim() 
                            : (data.razao_social || data.raz_social || '').trim();

                        // Atualizar cache e interface instantaneamente com redimensionamento
                        cnpjCacheMap.set(cleaned, nomeEmpresa);
                        if (nomeInput) {
                            nomeInput.value = nomeEmpresa;
                            adjustNomeInputHeight();
                        }

                        if (cnpjStatusIcon) {
                            cnpjStatusIcon.className = 'absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-emerald-600 text-sm';
                            cnpjStatusIcon.textContent = 'check_circle';
                            cnpjStatusIcon.classList.remove('hidden');
                        }
                    } else if (!cnpjCacheMap.has(cleaned)) {
                        throw new Error("CNPJ não localizado na base da Receita Federal");
                    }
                } catch (error) {
                    console.error("Erro ao consultar CNPJ:", error);
                    if (!cnpjCacheMap.has(cleaned)) {
                        if (nomeInput) {
                            nomeInput.value = '';
                            adjustNomeInputHeight();
                        }
                        if (cnpjStatusIcon) {
                            cnpjStatusIcon.className = 'absolute right-3 top-1/2 -translate-y-1/2 material-symbols-outlined text-error text-sm';
                            cnpjStatusIcon.textContent = 'error';
                            cnpjStatusIcon.classList.remove('hidden');
                        }
                        showToast("CNPJ não encontrado na Receita Federal.");
                    }
                }
            }

            cnpjInput?.addEventListener('input', (e) => {
                let value = e.target.value.replace(/\D/g, '');
                if (value.length > 14) value = value.slice(0, 14);

                let masked = value;
                if (value.length > 2) masked = value.replace(/^(\d{2})(\d)/, '$1.$2');
                if (value.length > 5) masked = masked.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
                if (value.length > 8) masked = masked.replace(/\.(\d{3})(\d)/, '.$1/$2');
                if (value.length > 12) masked = masked.replace(/(\d{4})(\d)/, '$1-$2');
                e.target.value = masked;

                // Chamada imediata (0ms) ao atingir 14 dígitos; limpa o nome se o CNPJ for removido ou incompleto
                if (value.length === 14) {
                    consultarCNPJReal(value);
                } else {
                    if (nomeInput) {
                        nomeInput.value = '';
                        adjustNomeInputHeight();
                    }
                    if (cnpjStatusIcon) cnpjStatusIcon.classList.add('hidden');
                }
            });

            // Handle Attachments & OCR trigger
            document.querySelectorAll('.file-attachment-input').forEach(input => {
                input.addEventListener('change', (e) => {
                    if (e.target.files && e.target.files[0]) {
                        const fileName = e.target.files[0].name;
                        const docType = e.target.dataset.docType || 'Documento';
                        const labelEl = document.getElementById(`label-${e.target.id}`);
                        if (labelEl) {
                            labelEl.textContent = `✓ ${fileName}`;
                            labelEl.classList.remove('text-outline');
                            labelEl.classList.add('text-emerald-600', 'font-bold');
                        }
                        showToast(`Anexo (${docType}) carregado: ${fileName}`);

                        // Extração automática via OCR / Parsing do PDF (Simulação com CNPJ real do Nubank)
                        if (cnpjInput && !cnpjInput.value) {
                            cnpjInput.value = "18.236.120/0001-58";
                            consultarCNPJReal("18236120000158");
                            showToast("OCR/Parsing: CNPJ extraído do anexo automaticamente!");
                        }
                    }
                });
            });

            // Firebase Aprendizes State Management & CRUD
            let aprendizesFirebaseData = [
                { id: '1', nome: 'João Silva', email: 'joao.silva@makita.com.br', diaCurso: 'Segunda-feira' },
                { id: '2', nome: 'Mariana Oliveira', email: 'mariana.oliveira@makita.com.br', diaCurso: 'Quarta-feira' },
                { id: '3', nome: 'Erik Santos', email: 'desenvolvimentomktope@makita.com.br', diaCurso: 'Sexta-feira' }
            ];

            function renderAprendizesList() {
                const listEl = document.getElementById('aprendizes-list');
                const countBadge = document.getElementById('aprendizes-count-badge');
                if (!listEl) return;

                if (countBadge) {
                    countBadge.textContent = `${aprendizesFirebaseData.length} ${aprendizesFirebaseData.length === 1 ? 'Aprendiz' : 'Aprendizes'}`;
                }

                listEl.innerHTML = '';
                aprendizesFirebaseData.forEach((item) => {
                    const el = document.createElement('div');
                    el.className = 'flex items-center justify-between p-3 bg-surface border border-outline-variant/30 rounded-lg text-xs animate-fade-in hover:border-primary/40 transition-colors';
                    el.innerHTML = `
                        <div class="flex items-center gap-3">
                            <div class="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container font-bold text-xs flex items-center justify-center">
                                ${item.nome.charAt(0).toUpperCase()}
                            </div>
                            <div>
                                <p class="font-semibold text-on-surface">${item.nome}</p>
                                <p class="text-[11px] text-outline flex items-center gap-1.5 flex-wrap">
                                    <span>${item.email}</span>
                                    <span class="text-outline/40">•</span>
                                    <span class="font-medium text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">Curso: ${item.diaCurso || 'Não informado'}</span>
                                </p>
                            </div>
                        </div>
                        <div class="flex items-center gap-1">
                            <button class="btn-edit-aprendiz text-primary hover:bg-primary/10 p-1.5 rounded-lg transition-colors" title="Editar Aprendiz">
                                <span class="material-symbols-outlined text-base">edit</span>
                            </button>
                            <button class="btn-remove-aprendiz text-error hover:bg-error-container p-1.5 rounded-lg transition-colors" title="Remover Aprendiz">
                                <span class="material-symbols-outlined text-base">delete</span>
                            </button>
                        </div>
                    `;

                    el.querySelector('.btn-edit-aprendiz')?.addEventListener('click', () => {
                        startEditingAprendiz(item);
                    });

                    el.querySelector('.btn-remove-aprendiz')?.addEventListener('click', () => {
                        removeAprendiz(item.id);
                    });

                    listEl.appendChild(el);
                });
            }

            function startEditingAprendiz(item) {
                document.getElementById('edit-aprendiz-id').value = item.id;
                document.getElementById('new-aprendiz-nome').value = item.nome;
                document.getElementById('new-aprendiz-email').value = item.email;
                document.getElementById('new-aprendiz-dia-curso').value = item.diaCurso || 'Segunda-feira';

                document.getElementById('form-aprendiz-title').textContent = "Editar Aprendiz no Firebase";
                document.getElementById('btn-submit-aprendiz-label').textContent = "Salvar";
                document.getElementById('btn-cancel-edit-aprendiz').classList.remove('hidden');
            }

            function cancelEditingAprendiz() {
                document.getElementById('edit-aprendiz-id').value = '';
                document.getElementById('form-add-aprendiz').reset();

                document.getElementById('form-aprendiz-title').textContent = "Cadastrar Novo Aprendiz no Firebase";
                document.getElementById('btn-submit-aprendiz-label').textContent = "Salvar";
                document.getElementById('btn-cancel-edit-aprendiz').classList.add('hidden');
            }

            function removeAprendiz(id) {
                const target = aprendizesFirebaseData.find(a => a.id === id);
                aprendizesFirebaseData = aprendizesFirebaseData.filter(a => a.id !== id);
                renderAprendizesList();
                showToast(`Aprendiz ${target ? target.nome : ''} removido do Firebase.`);
            }

            // Open & Close Aprendizes Modal (Admin Only)
            document.getElementById('nav-aprendizes')?.addEventListener('click', (e) => {
                e.preventDefault();
                renderAprendizesList();
                modalAprendizes.classList.remove('hidden');
                modalAprendizes.classList.add('flex');
            });

            document.querySelectorAll('.btn-close-modal-aprendizes').forEach(btn => {
                btn.addEventListener('click', () => {
                    modalAprendizes.classList.add('hidden');
                    modalAprendizes.classList.remove('flex');
                });
            });

            document.getElementById('btn-cancel-edit-aprendiz')?.addEventListener('click', () => {
                cancelEditingAprendiz();
            });

            // Form Submit Add / Edit Aprendiz
            document.getElementById('form-add-aprendiz')?.addEventListener('submit', (e) => {
                e.preventDefault();
                const id = document.getElementById('edit-aprendiz-id').value;
                const nome = document.getElementById('new-aprendiz-nome').value.trim();
                const email = document.getElementById('new-aprendiz-email').value.trim();
                const diaCurso = document.getElementById('new-aprendiz-dia-curso').value;

                if (id) {
                    const idx = aprendizesFirebaseData.findIndex(a => a.id === id);
                    if (idx !== -1) {
                        aprendizesFirebaseData[idx] = { id, nome, email, diaCurso };
                        showToast(`Aprendiz ${nome} atualizado no Firebase!`);
                    }
                } else {
                    const newId = String(Date.now());
                    aprendizesFirebaseData.unshift({ id: newId, nome, email, diaCurso });
                    showToast(`Aprendiz ${nome} cadastrado no Firebase!`);
                }

                cancelEditingAprendiz();
                renderAprendizesList();
            });

            // View Details Listener
            document.addEventListener('click', (e) => {
                const btnView = e.target.closest('.btn-view-rp');
                if (btnView) {
                    document.getElementById('detail-rp-num').textContent = btnView.dataset.rp;
                    document.getElementById('detail-rp-title').textContent = btnView.dataset.title;
                    document.getElementById('detail-rp-nfe').textContent = btnView.dataset.nfe;
                    document.getElementById('detail-rp-valor').textContent = btnView.dataset.valor;
                    document.getElementById('detail-rp-venc').textContent = btnView.dataset.venc;
                    document.getElementById('detail-rp-status-badge').textContent = btnView.dataset.status;

                    modalDetails.classList.remove('hidden');
                    modalDetails.classList.add('flex');
                }
            });

            document.getElementById('btn-close-details')?.addEventListener('click', () => {
                modalDetails.classList.add('hidden');
                modalDetails.classList.remove('flex');
            });
        }

        // Tickets Data & Controladoria State
        let activeTicketDetails = null;
        let ticketsData = [
            { 
                id: '1', 
                rp: 'RP-2023-9842', 
                nfe: '#0091244-X', 
                aprendiz: 'João Silva', 
                referente: 'Hospedagem', 
                pagto: 'Boleto', 
                valor: 'R$ 450,00', 
                venc: '12/10/2023', 
                status: 'Vencida', 
                cnpj: '18.236.120/0001-58', 
                fornecedor: 'NU PAGAMENTOS S.A. - INSTITUICAO DE PAGAMENTO',
                anexos: [
                    { id: 'a1', docType: 'Nota Fiscal', fileName: 'NotaFiscal_9842_Nubank.pdf', size: '1.4 MB' },
                    { id: 'a2', docType: 'Boleto', fileName: 'Boleto_Banestes_9842.pdf', size: '620 KB' },
                    { id: 'a3', docType: 'Extrato', fileName: 'Comprovante_Reserva_Hospedagem.pdf', size: '890 KB' }
                ]
            },
            { 
                id: '2', 
                rp: 'RP-2023-9845', 
                nfe: '#0091256-A', 
                aprendiz: 'Mariana Oliveira', 
                referente: 'Carro Locado', 
                pagto: 'Depósito', 
                valor: 'R$ 1.200,00', 
                venc: '25/11/2023', 
                status: 'Aprovada', 
                cnpj: '16.670.085/0001-55', 
                fornecedor: 'LOCALIZA RENT A CAR S.A.',
                anexos: [
                    { id: 'a1', docType: 'Nota Fiscal', fileName: 'NFe_Localiza_RentACar.pdf', size: '2.1 MB' },
                    { id: 'a2', docType: 'Extrato', fileName: 'Extrato_Locacao_Veiculo.pdf', size: '750 KB' }
                ]
            },
            { 
                id: '3', 
                rp: 'RP-2023-9848', 
                nfe: '#0091268-B', 
                aprendiz: 'Erik Santos', 
                referente: 'Hospedagem', 
                pagto: 'Boleto', 
                valor: 'R$ 890,00', 
                venc: '30/11/2023', 
                status: 'Lançada', 
                cnpj: '11.222.333/0001-44', 
                fornecedor: 'MAKITA DO BRASIL FERRAMENTAS ELETRICAS LTDA',
                anexos: [
                    { id: 'a1', docType: 'Nota Fiscal', fileName: 'NFe_Hospedagem_Erik.pdf', size: '1.1 MB' },
                    { id: 'a2', docType: 'Boleto', fileName: 'Boleto_Hotel_Lote02.pdf', size: '510 KB' }
                ]
            },
            { 
                id: '4', 
                rp: 'RP-2023-9801', 
                nfe: '#0091100-F', 
                aprendiz: 'Erik Santos', 
                referente: 'Carro Locado', 
                pagto: 'Depósito', 
                valor: 'R$ 3.450,00', 
                venc: '05/11/2023', 
                status: 'Descida', 
                cnpj: '03.007.331/0001-41', 
                fornecedor: 'MERCADOLIVRE COMATIVIDADES DE INTERNET LTDA',
                anexos: [
                    { id: 'a1', docType: 'Nota Fiscal', fileName: 'NFe_Locacao_Veiculo_MercadoLivre.pdf', size: '1.8 MB' },
                    { id: 'a2', docType: 'Extrato', fileName: 'Comprovante_Deposito_Confirmado.pdf', size: '430 KB' }
                ]
            }
        ];

        function renderTableHeader() {
            const headRow = document.getElementById('tickets-table-head-row');
            if (!headRow) return;

            const isControladoria = authState.user.role === 'admin' || authState.user.role === 'controladoria';

            if (isControladoria) {
                headRow.innerHTML = `
                    <th class="py-3 px-2.5">Nº RP</th>
                    <th class="py-3 px-2.5">NFe</th>
                    <th class="py-3 px-2.5">Aprendiz</th>
                    <th class="py-3 px-2.5">Fornecedor</th>
                    <th class="py-3 px-2.5">Referente a</th>
                    <th class="py-3 px-2.5">Forma Pagto</th>
                    <th class="py-3 px-2.5">Vencimento</th>
                    <th class="py-3 px-2.5">Status</th>
                    <th class="py-3 px-2.5 text-center">Ações</th>
                `;
            } else {
                headRow.innerHTML = `
                    <th class="py-3 px-2.5">Nº RP</th>
                    <th class="py-3 px-2.5">NFe</th>
                    <th class="py-3 px-2.5">Fornecedor</th>
                    <th class="py-3 px-2.5">Referente a</th>
                    <th class="py-3 px-2.5">Forma Pagto</th>
                    <th class="py-3 px-2.5">Vencimento</th>
                    <th class="py-3 px-2.5">Status</th>
                    <th class="py-3 px-2.5 text-center">Ações</th>
                `;
            }
        }

        function renderTicketsList() {
            const tableBody = document.getElementById('tickets-table-body');
            const statusFilter = document.getElementById('status-filter-select')?.value || 'todos';
            const searchQuery = document.getElementById('search-input')?.value?.toLowerCase().trim() || '';

            if (!tableBody) return;
            renderTableHeader();
            tableBody.innerHTML = '';

            const isControladoria = authState.user.role === 'admin' || authState.user.role === 'controladoria';

            let filtered = ticketsData.filter(ticket => {
                // If Jovem Aprendiz, only show their own RPs
                if (!isControladoria && ticket.aprendiz !== authState.user.name) {
                    return false;
                }
                if (statusFilter !== 'todos' && ticket.status !== statusFilter) {
                    return false;
                }
                if (searchQuery) {
                    const searchStr = `${ticket.rp} ${ticket.nfe} ${ticket.aprendiz} ${ticket.referente} ${ticket.pagto} ${ticket.status} ${ticket.fornecedor}`.toLowerCase();
                    if (!searchStr.includes(searchQuery)) return false;
                }
                return true;
            });

            if (filtered.length === 0) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="${isControladoria ? 9 : 8}" class="text-center py-8 text-outline">
                            <span class="material-symbols-outlined text-3xl mb-1 block">search_off</span>
                            Nenhuma requisição encontrada.
                        </td>
                    </tr>
                `;
                return;
            }

            filtered.forEach(ticket => {
                const tr = document.createElement('tr');
                tr.className = 'hover:bg-surface-container-low/60 transition-colors group';

                let statusBadge = '';
                if (ticket.status === 'Vencida') {
                    statusBadge = '<span class="px-2 py-0.5 rounded-full bg-error-container text-on-error-container text-[10px] font-bold uppercase">Vencida</span>';
                } else if (ticket.status === 'Aprovada') {
                    statusBadge = '<span class="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container text-[10px] font-bold uppercase">Aprovada</span>';
                } else if (ticket.status === 'Descida') {
                    statusBadge = '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase">Descida</span>';
                } else {
                    statusBadge = '<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold uppercase">Lançada</span>';
                }

                if (isControladoria) {
                    tr.innerHTML = `
                        <td class="py-3 px-2.5 font-mono font-semibold text-on-surface whitespace-nowrap">${ticket.rp}</td>
                        <td class="py-3 px-2.5 font-mono text-on-surface-variant whitespace-nowrap">${ticket.nfe}</td>
                        <td class="py-3 px-2.5 font-medium text-on-surface whitespace-nowrap">
                            <div class="flex items-center gap-1">
                                <span class="material-symbols-outlined text-sm text-outline">account_circle</span>
                                <span>${ticket.aprendiz}</span>
                            </div>
                        </td>
                        <td class="py-3 px-2.5 font-medium text-on-surface leading-tight min-w-[140px] max-w-[220px] break-words">
                            ${ticket.fornecedor || 'Não informado'}
                        </td>
                        <td class="py-3 px-2.5 font-medium text-on-surface whitespace-nowrap">${ticket.referente}</td>
                        <td class="py-3 px-2.5 text-on-surface whitespace-nowrap">
                            <span class="flex items-center gap-1 text-xs">
                                <span class="material-symbols-outlined text-sm text-outline">${ticket.pagto === 'Boleto' ? 'receipt_long' : 'payments'}</span>
                                ${ticket.pagto}
                            </span>
                        </td>
                        <td class="py-3 px-2.5 font-mono font-medium ${ticket.status === 'Vencida' ? 'text-error font-semibold' : 'text-on-surface'} whitespace-nowrap">${ticket.venc}</td>
                        <td class="py-3 px-2.5 whitespace-nowrap">${statusBadge}</td>
                        <td class="py-3 px-2.5 text-center whitespace-nowrap">
                            <div class="flex items-center justify-center gap-0.5">
                                <button class="btn-view-rp p-1 text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Visualizar Detalhes" data-id="${ticket.id}">
                                    <span class="material-symbols-outlined text-base">visibility</span>
                                </button>
                                <button class="btn-edit-rp p-1 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors" title="Editar RP" data-id="${ticket.id}">
                                    <span class="material-symbols-outlined text-base">edit</span>
                                </button>
                                <button class="btn-delete-rp p-1 text-error hover:bg-error-container/40 rounded-lg transition-colors" title="Excluir RP" data-id="${ticket.id}">
                                    <span class="material-symbols-outlined text-base">delete</span>
                                </button>
                            </div>
                        </td>
                    `;
                } else {
                    tr.innerHTML = `
                        <td class="py-3 px-2.5 font-mono font-semibold text-on-surface whitespace-nowrap">${ticket.rp}</td>
                        <td class="py-3 px-2.5 font-mono text-on-surface-variant whitespace-nowrap">${ticket.nfe}</td>
                        <td class="py-3 px-2.5 font-medium text-on-surface leading-tight min-w-[140px] max-w-[220px] break-words">
                            ${ticket.fornecedor || 'Não informado'}
                        </td>
                        <td class="py-3 px-2.5 font-medium text-on-surface whitespace-nowrap">${ticket.referente}</td>
                        <td class="py-3 px-2.5 text-on-surface whitespace-nowrap">
                            <span class="flex items-center gap-1 text-xs">
                                <span class="material-symbols-outlined text-sm text-outline">${ticket.pagto === 'Boleto' ? 'receipt_long' : 'payments'}</span>
                                ${ticket.pagto}
                            </span>
                        </td>
                        <td class="py-3 px-2.5 font-mono font-medium ${ticket.status === 'Vencida' ? 'text-error font-semibold' : 'text-on-surface'} whitespace-nowrap">${ticket.venc}</td>
                        <td class="py-3 px-2.5 whitespace-nowrap">${statusBadge}</td>
                        <td class="py-3 px-2.5 text-center whitespace-nowrap">
                            <div class="flex items-center justify-center gap-0.5">
                                <button class="btn-view-rp p-1 text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Visualizar Detalhes" data-id="${ticket.id}">
                                    <span class="material-symbols-outlined text-base">visibility</span>
                                </button>
                            </div>
                        </td>
                    `;
                }

                // Event Listeners
                tr.querySelector('.btn-view-rp')?.addEventListener('click', () => {
                    openRPDetailsModal(ticket);
                });

                if (isControladoria) {
                    tr.querySelector('.btn-edit-rp')?.addEventListener('click', () => {
                        openRPEditModal(ticket);
                    });
                    tr.querySelector('.btn-delete-rp')?.addEventListener('click', () => {
                        deleteRPTicket(ticket.id);
                    });
                }

                tableBody.appendChild(tr);
            });
        }

        function renderDetailAttachmentsList(ticket) {
            const listEl = document.getElementById('detail-attachments-list');
            const countBadge = document.getElementById('detail-attachments-count');
            if (!listEl) return;

            const anexos = ticket.anexos || [];
            if (countBadge) {
                countBadge.textContent = `${anexos.length} ${anexos.length === 1 ? 'Documento' : 'Documentos'}`;
            }

            listEl.innerHTML = '';

            if (anexos.length === 0) {
                listEl.innerHTML = `
                    <div class="p-4 bg-surface-container-low text-center text-outline rounded-lg text-xs">
                        Nenhum anexo encontrado para esta RP.
                    </div>
                `;
                return;
            }

            anexos.forEach(att => {
                const el = document.createElement('div');
                el.className = 'flex items-center justify-between p-3 bg-surface border border-outline-variant/30 rounded-xl text-xs hover:border-primary/40 transition-colors';
                
                let iconName = 'description';
                if (att.docType === 'Nota Fiscal') iconName = 'receipt';
                else if (att.docType === 'Boleto') iconName = 'receipt_long';

                el.innerHTML = `
                    <div class="flex items-center gap-3 overflow-hidden pr-2">
                        <div class="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <span class="material-symbols-outlined text-base">${iconName}</span>
                        </div>
                        <div class="truncate">
                            <div class="flex items-center gap-1.5">
                                <span class="font-bold text-[10px] uppercase text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">${att.docType}</span>
                                <span class="text-[10px] text-outline">${att.size || 'PDF'}</span>
                            </div>
                            <p class="font-semibold text-on-surface truncate text-xs mt-0.5" title="${att.fileName}">${att.fileName}</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button class="btn-download-att p-1.5 text-primary hover:bg-primary/10 rounded-lg transition-colors flex items-center gap-1 font-semibold text-[11px]" title="Baixar Documento" data-filename="${att.fileName}">
                            <span class="material-symbols-outlined text-base">download</span>
                            <span class="hidden sm:inline">Baixar</span>
                        </button>
                        <button class="btn-preview-att p-1.5 text-secondary hover:bg-secondary/10 rounded-lg transition-colors" title="Visualizar Documento" data-filename="${att.fileName}">
                            <span class="material-symbols-outlined text-base">visibility</span>
                        </button>
                    </div>
                `;

                el.querySelector('.btn-download-att')?.addEventListener('click', () => {
                    downloadDummyFile(att.fileName);
                });

                el.querySelector('.btn-preview-att')?.addEventListener('click', () => {
                    showToast(`Visualizando documento: ${att.fileName}`);
                });

                listEl.appendChild(el);
            });
        }

        function downloadDummyFile(fileName) {
            const blob = new Blob([`Conteudo demonstrativo da Requisição de Pagamento (${fileName})`], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            showToast(`Download iniciado: ${fileName}`);
        }

        function openRPDetailsModal(ticket) {
            activeTicketDetails = ticket;
            const modalDetails = document.getElementById('modal-rp-details');
            if (!modalDetails) return;

            document.getElementById('detail-rp-num').textContent = ticket.rp;
            document.getElementById('detail-rp-aprendiz').textContent = ticket.aprendiz;
            document.getElementById('detail-rp-title').textContent = ticket.referente;
            document.getElementById('detail-rp-nfe').textContent = ticket.nfe;
            document.getElementById('detail-rp-valor').textContent = ticket.valor;
            document.getElementById('detail-rp-pagto').textContent = ticket.pagto;
            document.getElementById('detail-rp-venc').textContent = ticket.venc;
            document.getElementById('detail-rp-status-badge').textContent = ticket.status;

            renderDetailAttachmentsList(ticket);

            modalDetails.classList.remove('hidden');
            modalDetails.classList.add('flex');
        }

        // Handler for attaching additional files inside details modal
        document.getElementById('detail-add-attachment-input')?.addEventListener('change', (e) => {
            if (e.target.files && e.target.files[0] && activeTicketDetails) {
                const file = e.target.files[0];
                const newAtt = {
                    id: 'att_' + Date.now(),
                    docType: 'Outro Documento',
                    fileName: file.name,
                    size: (file.size / 1024).toFixed(0) + ' KB'
                };

                if (!activeTicketDetails.anexos) activeTicketDetails.anexos = [];
                activeTicketDetails.anexos.push(newAtt);

                renderDetailAttachmentsList(activeTicketDetails);
                showToast(`Novo anexo (${file.name}) adicionado a esta RP com sucesso!`);
                e.target.value = '';
            }
        });

        function openRPEditModal(ticket) {
            const modalRP = document.getElementById('modal-nova-rp');
            const formRP = document.getElementById('form-nova-rp');
            if (!modalRP || !formRP) return;

            formRP.dataset.editingId = ticket.id;

            const numVal = ticket.rp.replace(/\D/g, '');
            document.getElementById('input-num-rp').value = numVal;
            document.getElementById('input-referente').value = ticket.referente;
            document.getElementById('input-valor').value = ticket.valor;
            document.getElementById('input-nfe').value = ticket.nfe;
            document.getElementById('input-pagto').value = ticket.pagto;
            document.getElementById('input-vencimento').value = ticket.venc;
            document.getElementById('input-aprendiz-responsavel').value = ticket.aprendiz;
            if (ticket.cnpj) document.getElementById('input-fornecedor-cnpj').value = ticket.cnpj;
            if (ticket.fornecedor) document.getElementById('input-fornecedor-nome').value = ticket.fornecedor;

            modalRP.classList.remove('hidden');
            modalRP.classList.add('flex');
            showToast(`Editando ${ticket.rp}...`);
        }

        function deleteRPTicket(id) {
            const target = ticketsData.find(t => t.id === id);
            ticketsData = ticketsData.filter(t => t.id !== id);
            renderTicketsList();
            showToast(`Requisição ${target ? target.rp : ''} excluída pela Controladoria.`);
        }

        // Live Search and Status Filter
        function setupFiltersAndSearch() {
            const searchInput = document.getElementById('search-input');
            const statusFilter = document.getElementById('status-filter-select');

            searchInput?.addEventListener('input', renderTicketsList);
            statusFilter?.addEventListener('change', renderTicketsList);
        }

        // Helper Toast Notification
        function showToast(message) {
            const container = document.getElementById('toast-container');
            if (!container) return;

            const toast = document.createElement('div');
            toast.className = 'bg-secondary text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-lg flex items-center gap-2 pointer-events-auto animate-fade-in border border-teal-400/30';
            toast.innerHTML = `
                <span class="material-symbols-outlined text-teal-300 text-base">check_circle</span>
                <span>${message}</span>
            `;

            container.appendChild(toast);
            setTimeout(() => {
                toast.style.opacity = '0';
                toast.style.transition = 'opacity 0.3s ease';
                setTimeout(() => toast.remove(), 300);
            }, 3000);
        }
    
