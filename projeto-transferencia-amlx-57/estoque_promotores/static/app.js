document.addEventListener('DOMContentLoaded', () => {
    checarStatusBases();
    carregarHistorico();

    document.addEventListener('click', (e) => {
        const dropdown = document.getElementById('prefixDropdown');
        const input = document.getElementById('prefixSearchInput');
        if (dropdown && !dropdown.contains(e.target) && e.target !== input) {
            dropdown.style.display = 'none';
        }
    });
});

window.CACHE_ESTOQUE_SALDO = [];

function normalizarCodigo(valor) {
    return String(valor || '').trim().toUpperCase();
}

function extrairPrefixo(codigo) {
    return normalizarCodigo(codigo).substring(0, 6);
}

function buscarItensPorPrefixo(termoBusca, estoque) {
    const termoNormalizado = normalizarCodigo(termoBusca);
    if (!termoNormalizado) return [];

    const prefixoBusca = termoNormalizado.substring(0, 6);
    const buscaCompleta = termoNormalizado.length >= 6;

    return (estoque || []).filter(function(item) {
        let codigoItem = "";
        if (Array.isArray(item)) {
            codigoItem = normalizarCodigo(item[0]);
        } else if (typeof item === 'object' && item !== null) {
            codigoItem = normalizarCodigo(item.PRODUTO || item.produto || item.sku);
        } else {
            codigoItem = normalizarCodigo(item);
        }

        if (buscaCompleta) {
            return codigoItem.substring(0, 6) === prefixoBusca;
        } else {
            return codigoItem.startsWith(prefixoBusca);
        }
    });
}

let prefixSearchTimeout = null;

async function livePrefixSearch(val) {
    const dropdown = document.getElementById('prefixDropdown');
    const termoNormalizado = normalizarCodigo(val);

    if (!termoNormalizado) {
        dropdown.style.display = 'none';
        return;
    }

    clearTimeout(prefixSearchTimeout);
    prefixSearchTimeout = setTimeout(async () => {
        let resultados = [];

        // 1. Tenta primeiro buscar na memória JS local se já foi carregado no navegador
        if (window.CACHE_ESTOQUE_SALDO && window.CACHE_ESTOQUE_SALDO.length > 0) {
            const matches = buscarItensPorPrefixo(termoNormalizado, window.CACHE_ESTOQUE_SALDO);
            const mapaUnicos = {};
            
            matches.forEach(m => {
                const prod = Array.isArray(m) ? m[0] : (m.PRODUTO || m.produto);
                const desc = Array.isArray(m) ? m[1] : (m.DESCRIÇÃO || m.descricao);
                const qtde = Array.isArray(m) ? m[2] : (m.QTDE || m.qtde);
                if (prod && !mapaUnicos[prod]) {
                    mapaUnicos[prod] = { PRODUTO: prod, DESCRIÇÃO: desc, QTDE: qtde };
                }
            });

            resultados = Object.values(mapaUnicos).slice(0, 25);
        }

        // 2. Se não encontrou na memória do navegador, busca no banco SQLite via API
        if (resultados.length === 0) {
            try {
                const response = await fetch(`/api/buscar-prefixo?q=${encodeURIComponent(termoNormalizado)}&limit=25`);
                const data = await response.json();
                if (data.success && data.resultados) {
                    resultados = data.resultados;
                }
            } catch (err) {
                console.error("Erro na busca de API por prefixo:", err);
            }
        }

        if (!resultados || resultados.length === 0) {
            dropdown.innerHTML = '<div style="padding:10px; color: var(--text-muted); font-size: 0.85rem; font-style: italic;">Nenhum produto encontrado com este prefixo. Anexe as planilhas primeiro.</div>';
            dropdown.style.display = 'block';
            return;
        }

        dropdown.innerHTML = resultados.map(p => `
            <div style="padding: 10px 12px; cursor: pointer; border-bottom: 1px solid var(--card-border); transition: background 0.15s;"
                 onmouseenter="this.style.background='rgba(0,102,112,0.2)'" onmouseleave="this.style.background=''"
                 onclick="selecionarProdutoPrefixo('${escapeHtml(p.PRODUTO)}')">
                <div style="font-weight: 600; color: #38bdf8; font-family: monospace;">${escapeHtml(p.PRODUTO)} <span style="font-size: 0.8rem; color: var(--text-muted); font-weight: normal;">(Estoque Local 57 / MBR: ${p.QTDE || 0})</span></div>
                <div style="font-size: 0.8rem; color: var(--text-main); margin-top: 2px;">${escapeHtml(p.DESCRIÇÃO || 'Sem descrição')}</div>
            </div>
        `).join('');
        dropdown.style.display = 'block';

    }, 150);
}

function selecionarProdutoPrefixo(codigo) {
    const dropdown = document.getElementById('prefixDropdown');
    const inputSearch = document.getElementById('prefixSearchInput');
    const textarea = document.getElementById('codigosInput');

    if (dropdown) dropdown.style.display = 'none';
    if (inputSearch) inputSearch.value = codigo;

    const codigosExistentes = textarea.value.split('\n').map(c => c.trim()).filter(Boolean);
    if (!codigosExistentes.includes(codigo)) {
        if (textarea.value.trim().length > 0) {
            textarea.value += '\n' + codigo;
        } else {
            textarea.value = codigo;
        }
    }

    executarConsulta();
}

async function checarStatusBases() {
    try {
        const response = await fetch('/api/status-bases');
        const data = await response.json();

        const tag = document.getElementById('statusBasesTag');
        const saldoInfo = document.getElementById('saldoInfo');
        const pedidosInfo = document.getElementById('pedidosInfo');

        if (data.saldo_disponivel || (window.CACHE_ESTOQUE_SALDO && window.CACHE_ESTOQUE_SALDO.length > 0)) {
            const cnt = data.saldo_count || (window.CACHE_ESTOQUE_SALDO ? window.CACHE_ESTOQUE_SALDO.length : 0);
            saldoInfo.textContent = `✓ Indexado (${cnt} itens)`;
            saldoInfo.style.color = '#34d399';
        } else {
            saldoInfo.textContent = '✕ Não indexado';
            saldoInfo.style.color = '#f87171';
        }

        if (data.pedidos_disponivel) {
            pedidosInfo.textContent = `✓ Indexado (${data.pedidos_count} pedidos)`;
            pedidosInfo.style.color = '#34d399';
        } else {
            pedidosInfo.textContent = '✕ Não indexado';
            pedidosInfo.style.color = '#f87171';
        }

        if (data.pronto || (window.CACHE_ESTOQUE_SALDO && window.CACHE_ESTOQUE_SALDO.length > 0)) {
            tag.textContent = 'Bases Prontas';
            tag.style.background = 'rgba(16, 185, 129, 0.2)';
            tag.style.color = '#34d399';
            tag.style.borderColor = 'rgba(16, 185, 129, 0.4)';
        } else {
            tag.textContent = 'Aguardando Planilhas';
            tag.style.background = 'rgba(239, 68, 68, 0.2)';
            tag.style.color = '#f87171';
            tag.style.borderColor = 'rgba(239, 68, 68, 0.4)';
        }

    } catch (err) {
        console.error("Erro ao verificar status das bases:", err);
    }
}

async function processarPlanilhasNavegador() {
    const fileSaldo = document.getElementById('fileSaldo').files[0];
    const filePedidos = document.getElementById('filePedidos').files[0];
    const btn = document.getElementById('btnUpload');

    if (!fileSaldo && !filePedidos) {
        alert('Selecione pelo menos uma planilha para carregar.');
        return;
    }

    btn.disabled = true;

    try {
        const MAX_JS_SIZE = 15 * 1024 * 1024; // 15MB threshold para evitar estouro de memória no navegador

        // Se algum arquivo for maior que 15MB (ex: o .xls de 85MB), envia diretamente via upload do servidor
        if ((fileSaldo && fileSaldo.size > MAX_JS_SIZE) || (filePedidos && filePedidos.size > MAX_JS_SIZE)) {
            btn.textContent = 'Enviando arquivo grande para processamento no servidor...';
            const formData = new FormData();
            if (fileSaldo) formData.append('arquivo_saldo', fileSaldo);
            if (filePedidos) formData.append('arquivo_pedidos', filePedidos);

            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });
            const data = await response.json();
            if (!data.success) {
                throw new Error(data.error || 'Erro no upload do servidor.');
            }
            alert('Planilhas enviadas e indexadas no servidor COM SUCESSO!');
            checarStatusBases();
            return;
        }

        // Tenta processamento client-side via SheetJS para arquivos menores
        if (fileSaldo) {
            try {
                btn.textContent = 'Extraindo Saldo no navegador...';
                const registrosSaldo = await lerExcelSaldoOtimizado(fileSaldo);
                window.CACHE_ESTOQUE_SALDO = registrosSaldo;
                btn.textContent = `Enviando Saldo (${registrosSaldo.length} linhas)...`;
                await enviarFastLoad('saldo', registrosSaldo);
            } catch (errSaldo) {
                console.warn("Falha no parse no navegador do Saldo, alternando para upload no servidor:", errSaldo);
                btn.textContent = 'Enviando Saldo via servidor...';
                const formData = new FormData();
                formData.append('arquivo_saldo', fileSaldo);
                const resp = await fetch('/api/upload', { method: 'POST', body: formData });
                const d = await resp.json();
                if (!d.success) throw d;
            }
        }

        if (filePedidos) {
            try {
                btn.textContent = 'Extraindo Pedidos no navegador...';
                const registrosPedidos = await lerExcelPedidosOtimizado(filePedidos);
                btn.textContent = `Enviando Pedidos (${registrosPedidos.length} linhas)...`;
                await enviarFastLoad('pedidos', registrosPedidos);
            } catch (errPed) {
                console.warn("Falha no parse no navegador de Pedidos, alternando para upload no servidor:", errPed);
                btn.textContent = 'Enviando Pedidos via servidor...';
                const formData = new FormData();
                formData.append('arquivo_pedidos', filePedidos);
                const resp = await fetch('/api/upload', { method: 'POST', body: formData });
                const d = await resp.json();
                if (!d.success) throw d;
            }
        }

        alert('Bases carregadas e indexadas COM SUCESSO!');
        checarStatusBases();

    } catch (err) {
        console.error("Erro no processamento de planilhas:", err);
        alert('Erro ao processar planilha: ' + (err.message || err.error || err));
    } finally {
        btn.disabled = false;
        btn.textContent = 'Carregar Instantaneamente';
    }
}

function lerExcelSaldoOtimizado(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, {
                    type: 'array',
                    dense: true,
                    cellStyles: false,
                    cellFormulas: false,
                    cellHTML: false,
                    cellText: false
                });

                const sheetName = workbook.SheetNames.find(n => n.toLowerCase().includes('base')) || workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const denseData = worksheet['!data'];

                if (!denseData || denseData.length < 2) {
                    return resolve([]);
                }

                let headerIdx = 0;
                for (let i = 0; i < Math.min(10, denseData.length); i++) {
                    const row = denseData[i] || [];
                    const rowText = row.map(c => c ? String(c.v || '') : '').join(' ').toUpperCase();
                    if (rowText.includes("PRODUTO") && rowText.includes("LOCAL")) {
                        headerIdx = i;
                        break;
                    }
                }

                const headerRow = denseData[headerIdx] || [];
                const headers = headerRow.map(c => c ? String(c.v || '').trim().toUpperCase() : '');
                
                const idxProd = headers.indexOf("PRODUTO");
                const idxLoc = headers.indexOf("LOCAL");
                const idxQtde = headers.indexOf("QTDE");
                const idxFilial = headers.indexOf("FILIAL");
                let idxDesc = headers.indexOf("DESCRIÇÃO");
                if (idxDesc === -1) idxDesc = headers.indexOf("DESCRICAO");

                const registros = [];

                for (let i = headerIdx + 1; i < denseData.length; i++) {
                    const r = denseData[i];
                    if (!r) continue;

                    const cellProd = r[idxProd];
                    const prod = cellProd && cellProd.v !== undefined ? String(cellProd.v).trim().toUpperCase() : "";
                    if (!prod) continue;

                    const cellLoc = r[idxLoc];
                    const loc = cellLoc && cellLoc.v !== undefined ? String(cellLoc.v).trim() : "";

                    const cellQtde = r[idxQtde];
                    const qtde = cellQtde && cellQtde.v !== undefined ? parseFloat(cellQtde.v) || 0.0 : 0.0;

                    const cellFilial = r[idxFilial];
                    const filial = cellFilial && cellFilial.v !== undefined ? String(cellFilial.v).trim().toUpperCase() : "";

                    const cellDesc = r[idxDesc];
                    const desc = cellDesc && cellDesc.v !== undefined ? String(cellDesc.v).trim() : "Sem descrição";

                    registros.push([prod, desc, qtde, loc, filial]);
                }

                resolve(registros);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
    });
}

function lerExcelPedidosOtimizado(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = function(e) {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, {
                    type: 'array',
                    dense: true,
                    cellStyles: false,
                    cellFormulas: false,
                    cellHTML: false,
                    cellText: false
                });

                const sheetName = workbook.SheetNames.find(n => n.toLowerCase().includes('pedidos')) || workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const denseData = worksheet['!data'];

                if (!denseData || denseData.length < 2) {
                    return resolve([]);
                }

                let headerIdx = 4;
                for (let i = 0; i < Math.min(10, denseData.length); i++) {
                    const row = denseData[i] || [];
                    const rowText = row.map(c => c ? String(c.v || '') : '').join(' ').toUpperCase();
                    if (rowText.includes("PRODUTO") && rowText.includes("BLOQUEIO")) {
                        headerIdx = i;
                        break;
                    }
                }

                const headerRow = denseData[headerIdx] || [];
                const headers = headerRow.map(c => c ? String(c.v || '').trim().toUpperCase() : '');

                const idxProd = headers.indexOf("PRODUTO");
                const idxLoc = headers.indexOf("LOCAL");
                const idxBloq = headers.indexOf("BLOQUEIO");
                const idxPed = headers.indexOf("PEDIDO");
                const idxCli = headers.indexOf("CLIENTE");

                const registros = [];

                for (let i = headerIdx + 1; i < denseData.length; i++) {
                    const r = denseData[i];
                    if (!r) continue;

                    const cellProd = r[idxProd];
                    const prod = cellProd && cellProd.v !== undefined ? String(cellProd.v).trim().toUpperCase() : "";
                    if (!prod) continue;

                    const cellLoc = r[idxLoc];
                    const loc = cellLoc && cellLoc.v !== undefined ? String(cellLoc.v).trim() : "";

                    const cellBloq = r[idxBloq];
                    const bloq = cellBloq && cellBloq.v !== undefined ? String(cellBloq.v).trim().toUpperCase() : "";

                    const cellPed = r[idxPed];
                    const ped = cellPed && cellPed.v !== undefined ? String(cellPed.v).trim() : "";

                    const cellCli = r[idxCli];
                    const cli = cellCli && cellCli.v !== undefined ? String(cellCli.v).trim() : "";

                    registros.push([prod, loc, bloq, ped, cli]);
                }

                resolve(registros);
            } catch (err) {
                reject(err);
            }
        };
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
    });
}

async function enviarFastLoad(tipo, registros) {
    const CHUNK_SIZE = 25000;
    const total = registros.length;
    const btn = document.getElementById('btnUpload');

    if (total === 0) return;

    for (let i = 0; i < total; i += CHUNK_SIZE) {
        const chunk = registros.slice(i, i + CHUNK_SIZE);
        const isFirst = (i === 0);
        const progress = Math.round(Math.min(100, ((i + chunk.length) / total) * 100));

        if (btn) {
            btn.textContent = `Enviando ${tipo.toUpperCase()} (${progress}% - Lote ${Math.floor(i / CHUNK_SIZE) + 1})...`;
        }

        const response = await fetch('/api/fast-load', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tipo: tipo,
                registros: chunk,
                is_first_chunk: isFirst
            })
        });

        const data = await response.json();
        if (!data.success) {
            throw new Error(data.error || 'Falha ao salvar cache no servidor.');
        }
    }
}

async function executarConsulta() {
    const textarea = document.getElementById('codigosInput');
    const btn = document.getElementById('btnConsultar');
    const btnSpinner = document.getElementById('btnSpinner');
    const btnText = document.getElementById('btnText');
    const codigosText = textarea.value.trim();

    if (!codigosText) {
        alert('Por favor, insira pelo menos um código de produto.');
        return;
    }

    btn.disabled = true;
    btnSpinner.style.display = 'inline-block';
    btnText.textContent = 'Analisando estoque...';

    try {
        const response = await fetch('/api/consultar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ codigos: codigosText })
        });

        const data = await response.json();

        if (!data.success) {
            alert('Erro: ' + (data.error || 'Falha ao processar a consulta.'));
            return;
        }

        renderizarResultados(data.resultados);
        carregarHistorico();

    } catch (err) {
        console.error(err);
        alert('Erro de conexão com o servidor local.');
    } finally {
        btn.disabled = false;
        btnSpinner.style.display = 'none';
        btnText.textContent = 'Consultar Estoque';
    }
}

function renderizarResultados(resultados) {
    const tbody = document.getElementById('resultadoTbody');
    const summaryBar = document.getElementById('summaryBar');
    tbody.innerHTML = '';

    if (!resultados || resultados.length === 0) {
        summaryBar.style.display = 'none';
        tbody.innerHTML = `<tr><td colspan="4" class="empty-state">Nenhum resultado retornado.</td></tr>`;
        return;
    }

    let cTotal = resultados.length;
    let cDisp = 0, cBloq = 0, cSemEst = 0, cNaoEnc = 0;

    resultados.forEach(item => {
        const tr = document.createElement('tr');

        let statusLabel = item.status;
        let badgeClass = item.status;

        if (item.status === 'DISPONIVEL') {
            cDisp++;
            statusLabel = 'DISPONÍVEL';
        } else if (item.status === 'BLOQUEADO') {
            cBloq++;
            statusLabel = 'BLOQUEADO';
        } else if (item.status === 'SEM_ESTOQUE') {
            cSemEst++;
            statusLabel = 'SEM ESTOQUE';
        } else if (item.status === 'NAO_ENCONTRADO') {
            cNaoEnc++;
            statusLabel = 'NÃO ENCONTRADO';
        }

        tr.innerHTML = `
            <td class="code-cell">${escapeHtml(item.codigo_produto)}</td>
            <td>${escapeHtml(item.descricao || '—')}</td>
            <td>
                <span class="status-badge ${badgeClass}">
                    <span class="status-dot"></span>
                    ${statusLabel}
                </span>
            </td>
            <td>${escapeHtml(item.detalhe || '—')}</td>
        `;

        tbody.appendChild(tr);
    });

    document.getElementById('countTotal').textContent = cTotal;
    document.getElementById('countDisponivel').textContent = cDisp;
    document.getElementById('countBloqueado').textContent = cBloq;
    document.getElementById('countSemEstoque').textContent = cSemEst;
    document.getElementById('countNaoEncontrado').textContent = cNaoEnc;
    summaryBar.style.display = 'flex';
}

async function carregarHistorico() {
    const listContainer = document.getElementById('historyList');

    try {
        const response = await fetch('/api/historico');
        const data = await response.json();

        if (!data.success || !data.historico || data.historico.length === 0) {
            listContainer.innerHTML = `<div class="empty-state">Nenhuma consulta salva.</div>`;
            return;
        }

        listContainer.innerHTML = '';
        data.historico.forEach(h => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'history-item';
            itemDiv.onclick = () => carregarDetalhesConsulta(h.id);

            itemDiv.innerHTML = `
                <div>
                    <div class="history-time">Consulta #${h.id}</div>
                    <div style="font-size: 0.75rem; color: var(--text-muted);">${h.data_hora}</div>
                </div>
                <span class="history-count">${h.total_itens} ${h.total_itens === 1 ? 'item' : 'itens'}</span>
            `;

            listContainer.appendChild(itemDiv);
        });

    } catch (err) {
        console.error("Erro ao carregar histórico:", err);
        listContainer.innerHTML = `<div class="empty-state">Erro ao carregar histórico.</div>`;
    }
}

async function carregarDetalhesConsulta(consultaId) {
    try {
        const response = await fetch(`/api/historico/${consultaId}`);
        const data = await response.json();

        if (data.success && data.resultados) {
            renderizarResultados(data.resultados);
        } else {
            alert('Não foi possível carregar os detalhes desta consulta.');
        }
    } catch (err) {
        console.error(err);
        alert('Erro ao buscar consulta antiga.');
    }
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
