const API_URL = window.location.origin;

// Carregar dados ao iniciar
document.addEventListener('DOMContentLoaded', () => {
    carregarDados();
    iniciarTabs();
});

// Event Listeners
document.getElementById('extractBtn').addEventListener('click', extrairDados);
document.getElementById('clearBtn').addEventListener('click', limparDados);
document.getElementById('refreshBtn').addEventListener('click', carregarDados);

// Função para abas
function iniciarTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    const panes = document.querySelectorAll('.tab-pane');
    
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            // Remove active de todas
            tabs.forEach(t => t.classList.remove('active'));
            panes.forEach(p => p.classList.remove('active'));
            
            // Adiciona active na selecionada
            tab.classList.add('active');
            const target = document.getElementById(`tab-${tab.dataset.tab}`);
            if (target) target.classList.add('active');
        });
    });
}

// Extrair dados
async function extrairDados() {
    // Mostrar loading
    document.getElementById('loading').style.display = 'block';
    document.getElementById('extractBtn').disabled = true;
    document.getElementById('extractBtn').textContent = '⏳ Extraindo...';
    
    try {
        const response = await fetch(`${API_URL}/api/extract-gravadora`, {
            method: 'POST'
        });
        
        const data = await response.json();
        
        if (data.success) {
            atualizarDashboard(data.dados);
            atualizarStatus('✅ Dados extraídos com sucesso!', 'success');
        } else {
            throw new Error(data.error || 'Erro ao extrair dados');
        }
        
    } catch (error) {
        console.error('Erro:', error);
        atualizarStatus('❌ Erro na extração: ' + error.message, 'error');
    } finally {
        document.getElementById('loading').style.display = 'none';
        document.getElementById('extractBtn').disabled = false;
        document.getElementById('extractBtn').textContent = '🔍 Extrair Dados Agora';
    }
}

// Carregar dados existentes
async function carregarDados() {
    try {
        const response = await fetch(`${API_URL}/api/dados-gravadora`);
        const data = await response.json();
        
        if (data.success && data.dados) {
            atualizarDashboard(data.dados);
            atualizarStatus('📊 Dados carregados', 'info');
        }
    } catch (error) {
        console.error('Erro ao carregar dados:', error);
    }
}

// Limpar dados
async function limparDados() {
    if (!confirm('Tem certeza que deseja limpar todos os dados?')) return;
    
    try {
        const response = await fetch(`${API_URL}/api/dados-gravadora`, {
            method: 'DELETE'
        });
        
        const data = await response.json();
        
        if (data.success) {
            // Resetar dashboard
            document.querySelectorAll('.card-valor').forEach(el => el.textContent = '0');
            document.querySelectorAll('tbody').forEach(body => {
                const colCount = body.closest('table').querySelector('thead tr').children.length;
                body.innerHTML = `<tr><td colspan="${colCount}" class="empty-message">Nenhum dado disponível</td></tr>`;
            });
            atualizarStatus('🗑️ Dados limpos', 'info');
        }
        
    } catch (error) {
        console.error('Erro ao limpar dados:', error);
        alert('Erro ao limpar dados');
    }
}

// Atualizar dashboard com dados
function atualizarDashboard(dados) {
    // Atualizar resumo
    if (dados.resumo) {
        document.getElementById('trabalhosLancados').textContent = formatarNumero(dados.resumo.trabalhosLancados || 0);
        document.getElementById('vendasTotais').textContent = formatarNumero(dados.resumo.vendasTotais || 0);
        document.getElementById('streamsTotais').textContent = formatarNumero(dados.resumo.streamsTotais || 0);
        document.getElementById('totalArtistas').textContent = dados.resumo.totalArtistas || 0;
    }
    
    // Atualizar tabelas
    atualizarTabela('catalogoBody', dados.catalogo || [], ['id', 'artista', 'titulo', 'vendas']);
    atualizarTabela('vendasBody', dados.vendas || [], ['artista', 'vendas']);
    atualizarTabela('streamsBody', dados.streams || [], ['artista', 'streams']);
    atualizarTabela('lucrosTrabalhosBody', dados.lucrosTrabalhos || [], ['artista', 'dolares', 'fcoins']);
    atualizarTabela('lucrosShowsBody', dados.lucrosShows || [], ['artista', 'data', 'show', 'lucros']);
    
    // Atualizar status
    if (dados.ultimaAtualizacao) {
        const data = new Date(dados.ultimaAtualizacao);
        document.getElementById('ultimaAtualizacao').textContent = `📅 Última atualização: ${data.toLocaleString('pt-BR')}`;
    }
    
    if (dados.proximoPagamento) {
        const data = new Date(dados.proximoPagamento);
        document.getElementById('proximoPagamento').textContent = `💰 Próximo pagamento: ${data.toLocaleString('pt-BR')}`;
    }
}

// Atualizar uma tabela específica
function atualizarTabela(bodyId, dados, colunas) {
    const tbody = document.getElementById(bodyId);
    if (!tbody) return;
    
    if (!dados || dados.length === 0) {
        const colCount = colunas.length;
        tbody.innerHTML = `<tr><td colspan="${colCount}" class="empty-message">Nenhum dado disponível</td></tr>`;
        return;
    }
    
    let html = '';
    dados.forEach(item => {
        html += '<tr>';
        colunas.forEach(col => {
            html += `<td>${item[col] || '-'}</td>`;
        });
        html += '</tr>';
    });
    
    tbody.innerHTML = html;
}

// Formatar números
function formatarNumero(num) {
    if (!num) return '0';
    return Number(num).toLocaleString('pt-BR');
}

// Atualizar status
function atualizarStatus(mensagem, tipo = 'info') {
    const statusEl = document.getElementById('status');
    const emojis = {
        success: '✅',
        error: '❌',
        info: 'ℹ️'
    };
    
    statusEl.textContent = `${emojis[tipo] || '🟢'} ${mensagem}`;
}